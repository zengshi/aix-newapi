package service

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestModelFallbackBreakerLifecycle(t *testing.T) {
	now := time.Date(2026, 12, 19, 1, 0, 0, 0, time.UTC)
	breaker := NewModelFallbackBreaker(func() time.Time { return now })

	allowed, state := breaker.AllowTarget("claude-opus-4-6", "default")
	require.True(t, allowed)
	assert.Equal(t, BreakerStateClosed, state)

	// 1st failure below threshold=2 keeps breaker closed.
	opened := breaker.RecordTargetFailure("claude-opus-4-6", "default", 2, 30*time.Second, "status_503")
	assert.False(t, opened)
	allowed, state = breaker.AllowTarget("claude-opus-4-6", "default")
	assert.True(t, allowed)
	assert.Equal(t, BreakerStateClosed, state)

	// 2nd failure reaches threshold -> Open for 30s.
	opened = breaker.RecordTargetFailure("claude-opus-4-6", "default", 2, 30*time.Second, "status_503")
	assert.True(t, opened)
	allowed, state = breaker.AllowTarget("claude-opus-4-6", "default")
	assert.False(t, allowed)
	assert.Equal(t, BreakerStateOpen, state)

	// Advance past cooldown -> first caller admitted as half-open probe, second blocked.
	now = now.Add(31 * time.Second)
	allowed, state = breaker.AllowTarget("claude-opus-4-6", "default")
	assert.True(t, allowed)
	assert.Equal(t, BreakerStateHalfOpen, state)

	allowed2, state2 := breaker.AllowTarget("claude-opus-4-6", "default")
	assert.False(t, allowed2)
	assert.Equal(t, BreakerStateOpen, state2)

	// Probe succeeds -> breaker resets to closed.
	breaker.RecordTargetSuccess("claude-opus-4-6", "default")
	allowed, state = breaker.AllowTarget("claude-opus-4-6", "default")
	assert.True(t, allowed)
	assert.Equal(t, BreakerStateClosed, state)

	// Channel-model cooldown tracking.
	breaker.RecordChannelModelFailure(7, "claude-opus-4-6", 1, 20*time.Second, "429")
	assert.Equal(t, []int{7}, breaker.OpenChannelIDsForModel("claude-opus-4-6"))
	breaker.RecordChannelModelSuccess(7, "claude-opus-4-6")
	assert.Empty(t, breaker.OpenChannelIDsForModel("claude-opus-4-6"))
}

func TestParseRetryAfterDuration(t *testing.T) {
	h1 := http.Header{}
	h1.Set("retry-after-ms", "2500")
	assert.Equal(t, 2500*time.Millisecond, ParseRetryAfterDuration(h1, 10*time.Second))

	h2 := http.Header{}
	h2.Set("Retry-After", "120")
	assert.Equal(t, 60*time.Second, ParseRetryAfterDuration(h2, 60*time.Second))
}

func TestBuildModelFallbackPlanFromSetting(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)

	zero := 0
	two := 2
	maskFalse := false

	setting := &operation_setting.ModelFallbackSetting{
		Enabled:                  true,
		DefaultMaskResponseModel: true,
		DefaultCooldownSeconds:   45,
		DefaultFailureThreshold:  2,
		Rules: []operation_setting.ModelFallbackRule{
			{
				Name:        "low-priority",
				Enabled:     true,
				Priority:    1,
				MatchModels: []string{"claude-opus-*"},
				Targets:     []operation_setting.ModelFallbackTarget{{Model: "gpt-4o"}},
			},
			{
				Name:              "high-priority",
				Enabled:           true,
				Priority:          10,
				MatchModels:       []string{"claude-opus-4-6"},
				MatchGroups:       []string{"default"},
				MaskResponseModel: &maskFalse,
				Trigger: operation_setting.ModelFallbackTrigger{
					NoChannel:             true,
					StatusCodes:           "429,500-504",
					Timeout:               true,
					ContextLengthExceeded: true,
				},
				Targets: []operation_setting.ModelFallbackTarget{
					{Model: "claude-opus-4-6", RetryBudget: &zero, TTFTTimeoutMs: 5000},
					{Model: "claude-opus-4-6", Group: "backup-pool", ChannelIDs: []int{9}, RetryBudget: &two, TTFTTimeoutMs: 10000},
					{Model: "claude-sonnet-4-6"},
					{Model: "gemini-2.5-pro", Condition: "context_length"},
				},
			},
		},
	}

	plan := BuildModelFallbackPlanFromSetting(c, setting, "claude-opus-4-6", "default")
	require.NotNil(t, plan)
	assert.Equal(t, "high-priority", plan.Rule.Name)
	assert.False(t, plan.MaskResponseModel)
	assert.Equal(t, 45*time.Second, plan.Cooldown)
	assert.Equal(t, 2, plan.FailureThreshold)
	require.Len(t, plan.Targets, 4)
	assert.True(t, plan.Targets[0].IsPrimary)
	assert.Equal(t, 0, plan.Targets[0].RetryBudget)
	assert.Equal(t, 5000, plan.Targets[0].TTFTTimeoutMs)
	assert.Equal(t, 10000, plan.Targets[1].TTFTTimeoutMs)
	assert.Zero(t, plan.Targets[2].TTFTTimeoutMs)
	assert.Equal(t, "backup-pool", plan.Targets[1].Group)
	assert.Equal(t, []int{9}, plan.Targets[1].ChannelIDs)
	assert.Equal(t, 2, plan.Targets[1].RetryBudget)
	assert.Equal(t, "claude-sonnet-4-6", plan.Targets[2].Model)
	assert.Equal(t, "context_length", plan.Targets[3].Condition)

	// Unmatched group falls through to low-priority rule which auto-prepends primary.
	planVip := BuildModelFallbackPlanFromSetting(c, setting, "claude-opus-4-6", "vip")
	require.NotNil(t, planVip)
	assert.Equal(t, "low-priority", planVip.Rule.Name)
	assert.True(t, planVip.MaskResponseModel)
	require.Len(t, planVip.Targets, 2)
	assert.True(t, planVip.Targets[0].IsPrimary)
	assert.Equal(t, "claude-opus-4-6", planVip.Targets[0].Model)
	assert.Equal(t, "gpt-4o", planVip.Targets[1].Model)
}

func TestShouldTriggerFallbackGuards(t *testing.T) {
	gin.SetMode(gin.TestMode)

	newPlan := func() *ModelFallbackPlan {
		ranges, err := operation_setting.ParseHTTPStatusCodeRanges("429,500-504")
		require.NoError(t, err)
		return &ModelFallbackPlan{
			RequestedModel: "claude-opus-4-6",
			StatusRanges:   ranges,
			Rule: operation_setting.ModelFallbackRule{
				Name: "test",
				Trigger: operation_setting.ModelFallbackTrigger{
					NoChannel:             true,
					StatusCodes:           "429,500-504",
					Timeout:               true,
					ContextLengthExceeded: true,
				},
			},
		}
	}

	t.Run("allows 429 rate limit", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil)
		err := types.NewErrorWithStatusCode(errors.New("rate limit"), types.ErrorCodeBadResponseStatusCode, http.StatusTooManyRequests)
		ok, kind, reason := ShouldTriggerFallback(c, newPlan(), err)
		assert.True(t, ok)
		assert.Equal(t, "rate_limit", kind)
		assert.Equal(t, "fallback_rate_limit", reason)
	})

	t.Run("allows context length exceeded when enabled", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil)
		err := types.NewErrorWithStatusCode(errors.New("maximum context length exceeded"), types.ErrorCodeBadResponseStatusCode, http.StatusBadRequest)
		ok, kind, _ := ShouldTriggerFallback(c, newPlan(), err)
		assert.True(t, ok)
		assert.Equal(t, "context_length", kind)
	})

	t.Run("blocks after response already written", func(t *testing.T) {
		w := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(w)
		c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil)
		_, _ = c.Writer.Write([]byte("data: partial\n\n"))
		err := types.NewErrorWithStatusCode(errors.New("upstream broke mid-stream"), types.ErrorCodeBadResponseStatusCode, http.StatusBadGateway)
		ok, _, reason := ShouldTriggerFallback(c, newPlan(), err)
		assert.False(t, ok)
		assert.Equal(t, "response_already_written", reason)
	})

	t.Run("blocks on client canceled context", func(t *testing.T) {
		ctx, cancel := context.WithCancel(context.Background())
		cancel()
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil).WithContext(ctx)
		err := types.NewErrorWithStatusCode(context.Canceled, types.ErrorCodeDoRequestFailed, http.StatusBadGateway)
		ok, _, reason := ShouldTriggerFallback(c, newPlan(), err)
		assert.False(t, ok)
		assert.Equal(t, "client_canceled", reason)
	})

	t.Run("blocks on plugin rejection or moderation", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil)
		err := types.NewErrorWithStatusCode(errors.New("blocked"), types.ErrorCodeRequestRejected, http.StatusForbidden)
		ok, _, reason := ShouldTriggerFallback(c, newPlan(), err)
		assert.False(t, ok)
		assert.Equal(t, "non_fallbackable_error", reason)
	})

	t.Run("blocks on pinned channel single attempt", func(t *testing.T) {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil)
		GetChannelConstraints(c).AddPin(dto.ChannelPin{ChannelId: 1, Source: dto.PinSourceToken, Rank: dto.PinRankToken, RetryMode: dto.PinRetrySingleAttempt})
		err := types.NewErrorWithStatusCode(errors.New("502"), types.ErrorCodeBadResponseStatusCode, http.StatusBadGateway)
		ok, _, reason := ShouldTriggerFallback(c, newPlan(), err)
		assert.False(t, ok)
		assert.Equal(t, "pinned_channel", reason)
	})
}

func TestHiddenFallbackLogIsolation(t *testing.T) {
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(httptest.NewRecorder())

	plan := &ModelFallbackPlan{
		Rule:           operation_setting.ModelFallbackRule{Name: "opus-backup"},
		RequestedModel: "claude-opus-4-6",
		ExecutedModel:  "claude-sonnet-4-6",
		ExecutedGroup:  "vip",
		FallbackUsed:   true,
		Records: []FallbackTargetRecord{
			{TargetIndex: 0, Model: "claude-opus-4-6", Outcome: "failed", Reason: "fallback_rate_limit", StatusCode: 429},
			{TargetIndex: 1, Model: "claude-sonnet-4-6", Group: "vip", Outcome: "success"},
		},
	}
	SetModelFallbackPlan(c, plan)

	relayInfo := &relaycommon.RelayInfo{
		OriginModelName:  "claude-opus-4-6",
		RoutingModelName: "claude-sonnet-4-6",
		FallbackUsed:     true,
		ChannelMeta: &relaycommon.ChannelMeta{
			UpstreamModelName: "claude-sonnet-4-6",
		},
	}
	relayInfo.ObserveResponseModel("claude-sonnet-4-6-20260101")

	other := model.NewLogOther()
	AppendRelayLogAdminInfo(c, relayInfo, other)
	AppendResponseModelLogInfo(relayInfo, other)

	snap := other.Snapshot()
	// End-user public top level MUST NOT contain response_model or model_fallback.
	assert.NotContains(t, snap, "response_model")
	assert.NotContains(t, snap, "model_fallback")

	adminInfo, ok := snap["admin_info"].(map[string]any)
	require.True(t, ok, "admin_info must exist")
	assert.Contains(t, adminInfo, "model_fallback")
	assert.Contains(t, adminInfo, "response_model")
}
