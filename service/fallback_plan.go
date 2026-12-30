package service

import (
	"cmp"
	"context"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/gin-gonic/gin"
)

type ResolvedFallbackTarget struct {
	Index         int
	Model         string
	Group         string
	ChannelIDs    []int
	RetryBudget   int
	TTFTTimeoutMs int
	Condition     string
	IsPrimary     bool
}

type FallbackTargetRecord struct {
	TargetIndex int    `json:"target_index"`
	Model       string `json:"model"`
	Group       string `json:"group,omitempty"`
	Outcome     string `json:"outcome"`
	Reason      string `json:"reason,omitempty"`
	StatusCode  int    `json:"status_code,omitempty"`
}

// ModelFallbackPlan holds the resolved hidden backend fallback chain for one
// request. It is stored on gin.Context and never leaked to end-user APIs.
type ModelFallbackPlan struct {
	Rule              operation_setting.ModelFallbackRule
	RequestedModel    string
	OriginalGroup     string
	MaskResponseModel bool
	Cooldown          time.Duration
	FailureThreshold  int
	StatusRanges      []operation_setting.StatusCodeRange
	Targets           []ResolvedFallbackTarget
	ActiveIndex       int
	ExecutedModel     string
	ExecutedGroup     string
	Running           bool
	FallbackUsed      bool
	PrimaryError      *types.NewAPIError
	Records           []FallbackTargetRecord
}

func GetModelFallbackPlan(c *gin.Context) *ModelFallbackPlan {
	if c == nil {
		return nil
	}
	plan, ok := common.GetContextKeyType[*ModelFallbackPlan](c, constant.ContextKeyModelFallbackPlan)
	if !ok {
		return nil
	}
	return plan
}

func SetModelFallbackPlan(c *gin.Context, plan *ModelFallbackPlan) {
	if c == nil || plan == nil {
		return
	}
	common.SetContextKey(c, constant.ContextKeyModelFallbackPlan, plan)
}

// BuildModelFallbackPlan matches the highest-priority enabled rule for
// requestedModel and constructs the ordered target chain starting with primary.
// Returns nil when hidden fallback is disabled or no rule matches.
func BuildModelFallbackPlan(c *gin.Context, requestedModel, usingGroup string) *ModelFallbackPlan {
	setting := model.CurrentRequestPolicy().ModelFallback
	return BuildModelFallbackPlanFromSetting(c, &setting, requestedModel, usingGroup)
}

func BuildModelFallbackPlanFromSetting(
	c *gin.Context,
	setting *operation_setting.ModelFallbackSetting,
	requestedModel, usingGroup string,
) *ModelFallbackPlan {
	if setting == nil || !setting.Enabled || len(setting.Rules) == 0 {
		return nil
	}
	requestedModel = strings.TrimSpace(requestedModel)
	if requestedModel == "" {
		return nil
	}
	if c != nil && GetChannelConstraints(c).SuppressesRetry() {
		return nil
	}

	userGroup := ""
	if c != nil {
		userGroup = common.GetContextKeyString(c, constant.ContextKeyUserGroup)
	}

	candidates := make([]operation_setting.ModelFallbackRule, 0, len(setting.Rules))
	for _, rule := range setting.Rules {
		if !rule.Enabled || len(rule.Targets) == 0 {
			continue
		}
		if !ruleMatchesGroup(rule.MatchGroups, usingGroup, userGroup) {
			continue
		}
		if slices.ContainsFunc(rule.MatchModels, func(pattern string) bool {
			return operation_setting.MatchModelFallbackPattern(pattern, requestedModel)
		}) {
			candidates = append(candidates, rule)
		}
	}
	if len(candidates) == 0 {
		return nil
	}

	slices.SortStableFunc(candidates, func(a, b operation_setting.ModelFallbackRule) int {
		return cmp.Compare(b.Priority, a.Priority)
	})
	matched := candidates[0]

	statusRanges, err := operation_setting.ParseHTTPStatusCodeRanges(matched.Trigger.EffectiveStatusCodes())
	if err != nil {
		statusRanges, _ = operation_setting.ParseHTTPStatusCodeRanges(operation_setting.DefaultModelFallbackStatusCodes)
	}

	targets := make([]ResolvedFallbackTarget, 0, len(matched.Targets)+1)
	first := matched.Targets[0]
	firstMatchesPrimary := strings.EqualFold(strings.TrimSpace(first.Model), requestedModel) &&
		strings.TrimSpace(first.Condition) == ""

	startIdx := 0
	if firstMatchesPrimary {
		targets = append(targets, ResolvedFallbackTarget{
			Index:         0,
			Model:         requestedModel,
			Group:         strings.TrimSpace(first.Group),
			ChannelIDs:    slices.Clone(first.ChannelIDs),
			RetryBudget:   resolveTargetRetryBudget(first.RetryBudget, common.RetryTimes),
			TTFTTimeoutMs: first.TTFTTimeoutMs,
			IsPrimary:     true,
		})
		startIdx = 1
	} else {
		targets = append(targets, ResolvedFallbackTarget{
			Index:       0,
			Model:       requestedModel,
			RetryBudget: max(common.RetryTimes, 0),
			IsPrimary:   true,
		})
	}

	defaultFallbackRetry := min(max(common.RetryTimes, 0), 1)
	for i := startIdx; i < len(matched.Targets); i++ {
		t := matched.Targets[i]
		targetModel := strings.TrimSpace(t.Model)
		if targetModel == "" {
			continue
		}
		targetGroup := strings.TrimSpace(t.Group)
		targetCond := strings.TrimSpace(t.Condition)
		// Skip an exact duplicate of primary (same model, no group/channel override).
		if strings.EqualFold(targetModel, requestedModel) && targetGroup == "" && len(t.ChannelIDs) == 0 && targetCond == "" {
			continue
		}
		targets = append(targets, ResolvedFallbackTarget{
			Index:         len(targets),
			Model:         targetModel,
			Group:         targetGroup,
			ChannelIDs:    slices.Clone(t.ChannelIDs),
			RetryBudget:   resolveTargetRetryBudget(t.RetryBudget, defaultFallbackRetry),
			TTFTTimeoutMs: t.TTFTTimeoutMs,
			Condition:     targetCond,
			IsPrimary:     false,
		})
	}

	// Only activate fallback machinery when there is at least one backup target.
	if len(targets) < 2 {
		return nil
	}

	cooldownSec := matched.EffectiveCooldownSeconds(setting.DefaultCooldownSeconds)
	threshold := matched.EffectiveFailureThreshold(setting.DefaultFailureThreshold)

	return &ModelFallbackPlan{
		Rule:              matched,
		RequestedModel:    requestedModel,
		OriginalGroup:     usingGroup,
		MaskResponseModel: matched.EffectiveMaskResponseModel(setting.DefaultMaskResponseModel),
		Cooldown:          time.Duration(cooldownSec) * time.Second,
		FailureThreshold:  threshold,
		StatusRanges:      statusRanges,
		Targets:           targets,
		ActiveIndex:       0,
	}
}

func resolveTargetRetryBudget(configured *int, fallback int) int {
	if configured != nil && *configured >= 0 {
		return *configured
	}
	return max(fallback, 0)
}

func ruleMatchesGroup(matchGroups []string, usingGroup, userGroup string) bool {
	if len(matchGroups) == 0 {
		return true
	}
	for _, g := range matchGroups {
		trimmed := strings.TrimSpace(g)
		if trimmed == "" || trimmed == "*" {
			return true
		}
		if trimmed == usingGroup || (usingGroup == "auto" && userGroup != "" && trimmed == userGroup) {
			return true
		}
	}
	return false
}

func (p *ModelFallbackPlan) EffectiveGroupFor(target ResolvedFallbackTarget) string {
	if target.Group != "" {
		return target.Group
	}
	return p.OriginalGroup
}

func (p *ModelFallbackPlan) ActiveTarget() ResolvedFallbackTarget {
	if p == nil || len(p.Targets) == 0 {
		return ResolvedFallbackTarget{}
	}
	idx := min(max(p.ActiveIndex, 0), len(p.Targets)-1)
	return p.Targets[idx]
}

func (p *ModelFallbackPlan) RecordPrimaryError(err *types.NewAPIError) {
	if p == nil || err == nil || p.PrimaryError != nil {
		return
	}
	if p.ActiveIndex == 0 {
		p.PrimaryError = err
	}
}

func (p *ModelFallbackPlan) AddRecord(rec FallbackTargetRecord) {
	if p == nil || len(p.Records) >= 64 {
		return
	}
	p.Records = append(p.Records, rec)
}

// ShouldTriggerFallback evaluates whether an error on the current target may
// activate hidden fallback to a subsequent target.
// Returns (allowed, triggerKind, decisionReason).
func ShouldTriggerFallback(c *gin.Context, plan *ModelFallbackPlan, err *types.NewAPIError) (bool, string, string) {
	if plan == nil || err == nil {
		return false, "", "no_fallback_plan"
	}
	if c != nil && c.Request != nil && c.Request.Context().Err() != nil {
		return false, "", "client_canceled"
	}
	if errors.Is(err, context.Canceled) {
		return false, "", "client_canceled"
	}
	if c != nil && c.Writer != nil && c.Writer.Written() {
		return false, "", "response_already_written"
	}
	if ShouldSkipRetryAfterChannelAffinityFailure(c) {
		return false, "", "strict_session"
	}
	if c != nil && GetChannelConstraints(c).SuppressesRetry() {
		return false, "", "pinned_channel"
	}

	switch err.GetErrorCode() {
	case types.ErrorCodeSensitiveWordsDetected,
		types.ErrorCodeRequestRejected,
		types.ErrorCodeRequestPluginFailed,
		types.ErrorCodeResponseRejected,
		types.ErrorCodeViolationFeeGrokCSAM,
		types.ErrorCodeInsufficientUserQuota,
		types.ErrorCodePreConsumeTokenQuotaFailed,
		types.ErrorCodeAccessDenied,
		types.ErrorCodeReadRequestBodyFailed:
		return false, "", "non_fallbackable_error"
	}

	trigger := plan.Rule.Trigger

	if isContextLengthExceededError(err) {
		if trigger.ContextLengthExceeded {
			return true, "context_length", "fallback_context_length"
		}
		return false, "", "fallback_trigger_unmatched"
	}

	if err.GetErrorCode() == types.ErrorCodeGetChannelFailed || err.GetErrorCode() == types.ErrorCodeModelNotFound {
		if trigger.NoChannel {
			return true, "no_channel", "fallback_no_channel"
		}
		return false, "", "fallback_trigger_unmatched"
	}

	if isTimeoutOrTransportError(err) {
		if trigger.Timeout {
			return true, "timeout", "fallback_timeout"
		}
	}

	if types.IsChannelError(err) {
		return true, "channel_error", "fallback_channel_error"
	}

	if err.StatusCode == http.StatusTooManyRequests && statusCodeInRanges(err.StatusCode, plan.StatusRanges) {
		return true, "rate_limit", "fallback_rate_limit"
	}

	if err.StatusCode > 0 && statusCodeInRanges(err.StatusCode, plan.StatusRanges) {
		return true, "status_error", "fallback_status_matched"
	}

	return false, "", "fallback_trigger_unmatched"
}

func TargetMatchesTrigger(target ResolvedFallbackTarget, triggerKind string) bool {
	switch strings.TrimSpace(target.Condition) {
	case "":
		return triggerKind != ""
	case "context_length":
		return triggerKind == "context_length"
	case "rate_limit":
		return triggerKind == "rate_limit"
	case "timeout":
		return triggerKind == "timeout"
	case "no_channel":
		return triggerKind == "no_channel"
	default:
		return false
	}
}

func isTimeoutOrTransportError(err *types.NewAPIError) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return true
	}
	switch err.GetErrorCode() {
	case types.ErrorCodeDoRequestFailed, types.ErrorCodeChannelResponseTimeExceeded:
		return true
	}
	if err.StatusCode == http.StatusRequestTimeout || err.StatusCode == http.StatusGatewayTimeout {
		return true
	}
	lower := strings.ToLower(err.Error())
	return strings.Contains(lower, "timeout") || strings.Contains(lower, "deadline exceeded")
}

func isContextLengthExceededError(err *types.NewAPIError) bool {
	if err == nil {
		return false
	}
	lowerCode := strings.ToLower(string(err.GetErrorCode()))
	if strings.Contains(lowerCode, "context_length") || strings.Contains(lowerCode, "max_tokens") {
		return true
	}
	lowerMsg := strings.ToLower(err.Error())
	for _, needle := range []string{
		"context_length_exceeded",
		"maximum context length",
		"prompt is too long",
		"input is too long",
		"exceeds the maximum number of tokens",
		"token limit exceeded",
		"context window",
	} {
		if strings.Contains(lowerMsg, needle) {
			return true
		}
	}
	return false
}

func statusCodeInRanges(code int, ranges []operation_setting.StatusCodeRange) bool {
	for _, r := range ranges {
		if code >= r.Start && code <= r.End {
			return true
		}
	}
	return false
}

// ApplyFallbackTargetFilters applies target-scoped channel allow-list and
// breaker-cooled channel exclude-list filters on the request's ChannelConstraints.
func ApplyFallbackTargetFilters(c *gin.Context, target ResolvedFallbackTarget, breaker *ModelFallbackBreaker) {
	if c == nil {
		return
	}
	constraints := GetChannelConstraints(c)
	if len(target.ChannelIDs) > 0 {
		constraints.ReplaceFilter(dto.ChannelFilter{
			Kind:              dto.FilterChannelIDAllowList,
			AllowedChannelIDs: slices.Clone(target.ChannelIDs),
		})
	} else {
		constraints.RemoveFilter(dto.FilterChannelIDAllowList)
	}

	var excluded []int
	if breaker != nil {
		excluded = breaker.OpenChannelIDsForModel(target.Model)
	}
	// Never exclude every explicitly allowed channel so a half-open probe can still run.
	if len(excluded) > 0 && len(target.ChannelIDs) > 0 {
		remaining := 0
		for _, allowedID := range target.ChannelIDs {
			if !slices.Contains(excluded, allowedID) {
				remaining++
			}
		}
		if remaining == 0 {
			excluded = nil
		}
	}
	if len(excluded) > 0 {
		constraints.ReplaceFilter(dto.ChannelFilter{
			Kind:               dto.FilterChannelIDExcludeList,
			ExcludedChannelIDs: excluded,
		})
	} else {
		constraints.RemoveFilter(dto.FilterChannelIDExcludeList)
	}
}

// ClearFallbackTargetFilters removes temporary target-scoped filters.
func ClearFallbackTargetFilters(c *gin.Context) {
	if c == nil {
		return
	}
	constraints := GetChannelConstraints(c)
	constraints.RemoveFilter(dto.FilterChannelIDAllowList)
	constraints.RemoveFilter(dto.FilterChannelIDExcludeList)
}

// ResetAutoGroupCursor clears auto-group retry cursors when switching to a
// different fallback target so the new target searches from the first group.
func ResetAutoGroupCursor(c *gin.Context) {
	if c == nil {
		return
	}
	delete(c.Keys, string(constant.ContextKeyAutoGroup))
	delete(c.Keys, string(constant.ContextKeyAutoGroupIndex))
	delete(c.Keys, string(constant.ContextKeyAutoGroupRetryIndex))
}
