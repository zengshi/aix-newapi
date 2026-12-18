package model

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestBuildRequestPolicyModelFallback(t *testing.T) {
	snapshot, err := BuildRequestPolicy(map[string]string{
		"model_fallback_setting.enabled":                     "true",
		"model_fallback_setting.default_mask_response_model": "true",
		"model_fallback_setting.default_cooldown_seconds":    "45",
		"model_fallback_setting.default_failure_threshold":   "2",
		"model_fallback_setting.rules":                       `[{"name":"opus-backup","enabled":true,"match_models":["claude-opus-*"],"priority":10,"trigger":{"no_channel":true,"status_codes":"429,500-504","timeout":true},"targets":[{"model":"claude-sonnet-4-6"}]}]`,
	})
	require.NoError(t, err)
	require.NotNil(t, snapshot)
	assert.True(t, snapshot.ModelFallback.Enabled)
	assert.True(t, snapshot.ModelFallback.DefaultMaskResponseModel)
	assert.Equal(t, 45, snapshot.ModelFallback.DefaultCooldownSeconds)
	assert.Equal(t, 2, snapshot.ModelFallback.DefaultFailureThreshold)
	require.Len(t, snapshot.ModelFallback.Rules, 1)
	assert.Equal(t, "opus-backup", snapshot.ModelFallback.Rules[0].Name)
	assert.True(t, IsRequestPolicyOption("model_fallback_setting.rules"))

	_, err = BuildRequestPolicy(map[string]string{
		"model_fallback_setting.unknown_field": "true",
	})
	require.Error(t, err)

	_, err = BuildRequestPolicy(map[string]string{
		"model_fallback_setting.rules": `[{"name":"","enabled":true,"match_models":["a"],"targets":[{"model":"b"}]}]`,
	})
	require.Error(t, err)
}
