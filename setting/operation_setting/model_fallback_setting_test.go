package operation_setting

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestMatchModelFallbackPattern(t *testing.T) {
	tests := []struct {
		name    string
		pattern string
		model   string
		want    bool
	}{
		{name: "exact match", pattern: "claude-opus-4-6", model: "claude-opus-4-6", want: true},
		{name: "case insensitive exact", pattern: "GPT-5.4", model: "gpt-5.4", want: true},
		{name: "prefix wildcard", pattern: "claude-opus-*", model: "claude-opus-4-6-20260101", want: true},
		{name: "wildcard miss", pattern: "claude-opus-*", model: "claude-sonnet-4-6", want: false},
		{name: "middle wildcard", pattern: "gpt-*-mini", model: "gpt-5-mini", want: true},
		{name: "regex match", pattern: "^gemini-2\\.[05]-pro$", model: "gemini-2.5-pro", want: true},
		{name: "regex miss", pattern: "^gemini-2\\.[05]-pro$", model: "gemini-3.0-pro", want: false},
		{name: "empty pattern", pattern: "", model: "gpt-5", want: false},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, MatchModelFallbackPattern(tc.pattern, tc.model))
		})
	}
}

func TestValidateModelFallbackSetting(t *testing.T) {
	zero := 0
	neg := -1

	valid := &ModelFallbackSetting{
		Enabled:                  true,
		DefaultMaskResponseModel: true,
		DefaultCooldownSeconds:   30,
		DefaultFailureThreshold:  3,
		Rules: []ModelFallbackRule{
			{
				Name:        "opus-hidden-backup",
				Enabled:     true,
				MatchModels: []string{"claude-opus-*", "^claude-opus-4-6$"},
				Priority:    10,
				Trigger: ModelFallbackTrigger{
					NoChannel:             true,
					StatusCodes:           "429,500-504",
					Timeout:               true,
					ContextLengthExceeded: true,
				},
				Targets: []ModelFallbackTarget{
					{Model: "claude-opus-4-6", RetryBudget: &zero},
					{Model: "claude-sonnet-4-6", Group: "vip", ChannelIDs: []int{1, 2}},
					{Model: "gemini-2.5-pro", Condition: "context_length"},
				},
			},
		},
	}
	require.NoError(t, ValidateModelFallbackSetting(valid))

	invalidCases := []struct {
		name    string
		setting *ModelFallbackSetting
	}{
		{
			name: "negative first-token timeout",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{{Name: "r1", MatchModels: []string{"a"}, Targets: []ModelFallbackTarget{{Model: "b", TTFTTimeoutMs: -1}}}},
			},
		},
		{
			name: "excessive first-token timeout",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{{Name: "r1", MatchModels: []string{"a"}, Targets: []ModelFallbackTarget{{Model: "b", TTFTTimeoutMs: 600001}}}},
			},
		},
		{
			name:    "negative default cooldown",
			setting: &ModelFallbackSetting{DefaultCooldownSeconds: -1},
		},
		{
			name: "missing rule name",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{{MatchModels: []string{"gpt-5"}, Targets: []ModelFallbackTarget{{Model: "gpt-4o"}}}},
			},
		},
		{
			name: "duplicate rule name",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{
					{Name: "dup", MatchModels: []string{"a"}, Targets: []ModelFallbackTarget{{Model: "b"}}},
					{Name: "dup", MatchModels: []string{"c"}, Targets: []ModelFallbackTarget{{Model: "d"}}},
				},
			},
		},
		{
			name: "invalid regex",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{{Name: "r1", MatchModels: []string{"^[unclosed$"}, Targets: []ModelFallbackTarget{{Model: "b"}}}},
			},
		},
		{
			name: "invalid status range",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{{Name: "r1", MatchModels: []string{"a"}, Trigger: ModelFallbackTrigger{StatusCodes: "bad"}, Targets: []ModelFallbackTarget{{Model: "b"}}}},
			},
		},
		{
			name: "negative retry budget",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{{Name: "r1", MatchModels: []string{"a"}, Targets: []ModelFallbackTarget{{Model: "b", RetryBudget: &neg}}}},
			},
		},
		{
			name: "invalid condition",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{{Name: "r1", MatchModels: []string{"a"}, Targets: []ModelFallbackTarget{{Model: "b", Condition: "unknown"}}}},
			},
		},
		{
			name: "non-positive channel id",
			setting: &ModelFallbackSetting{
				Rules: []ModelFallbackRule{{Name: "r1", MatchModels: []string{"a"}, Targets: []ModelFallbackTarget{{Model: "b", ChannelIDs: []int{0}}}}},
			},
		},
	}

	for _, tc := range invalidCases {
		t.Run(tc.name, func(t *testing.T) {
			require.Error(t, ValidateModelFallbackSetting(tc.setting))
		})
	}
}
