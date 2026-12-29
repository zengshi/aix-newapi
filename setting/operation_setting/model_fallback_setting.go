package operation_setting

import (
	"fmt"
	"strings"

	"github.com/MoeForge/moego/regexp"
	"github.com/QuantumNous/new-api/setting/config"
)

const (
	DefaultModelFallbackStatusCodes      = "429,500-504,520-529"
	DefaultModelFallbackCooldownSeconds  = 30
	DefaultModelFallbackFailureThreshold = 3
)

type ModelFallbackTrigger struct {
	NoChannel             bool   `json:"no_channel"`
	StatusCodes           string `json:"status_codes"`
	Timeout               bool   `json:"timeout"`
	ContextLengthExceeded bool   `json:"context_length_exceeded"`
}

type ModelFallbackTarget struct {
	Model       string `json:"model"`
	Group       string `json:"group,omitempty"`
	ChannelIDs  []int  `json:"channel_ids,omitempty"`
	RetryBudget *int   `json:"retry_budget,omitempty"`
	// TTFTTimeoutMs bounds stream startup, including waiting for response headers.
	// Zero preserves the channel's normal timeout behavior.
	TTFTTimeoutMs int `json:"ttft_timeout_ms,omitempty"`
	// Condition restricts when this fallback target may be entered:
	// "" (any trigger), "context_length", "rate_limit", "timeout", "no_channel".
	Condition string `json:"condition,omitempty"`
}

type ModelFallbackRule struct {
	Name              string                `json:"name"`
	Enabled           bool                  `json:"enabled"`
	MatchModels       []string              `json:"match_models"`
	MatchGroups       []string              `json:"match_groups,omitempty"`
	Priority          int                   `json:"priority"`
	MaskResponseModel *bool                 `json:"mask_response_model,omitempty"`
	CooldownSeconds   int                   `json:"cooldown_seconds,omitempty"`
	FailureThreshold  int                   `json:"failure_threshold,omitempty"`
	Trigger           ModelFallbackTrigger  `json:"trigger"`
	Targets           []ModelFallbackTarget `json:"targets"`
}

type ModelFallbackSetting struct {
	Enabled                  bool                `json:"enabled"`
	DefaultMaskResponseModel bool                `json:"default_mask_response_model"`
	DefaultCooldownSeconds   int                 `json:"default_cooldown_seconds"`
	DefaultFailureThreshold  int                 `json:"default_failure_threshold"`
	Rules                    []ModelFallbackRule `json:"rules"`
}

var modelFallbackSetting = ModelFallbackSetting{
	Enabled:                  false,
	DefaultMaskResponseModel: true,
	DefaultCooldownSeconds:   DefaultModelFallbackCooldownSeconds,
	DefaultFailureThreshold:  DefaultModelFallbackFailureThreshold,
	Rules:                    []ModelFallbackRule{},
}

func init() {
	config.GlobalConfig.Register("model_fallback_setting", &modelFallbackSetting)
}

func GetModelFallbackSetting() *ModelFallbackSetting {
	return &modelFallbackSetting
}

func (r ModelFallbackRule) EffectiveMaskResponseModel(defaultMask bool) bool {
	if r.MaskResponseModel != nil {
		return *r.MaskResponseModel
	}
	return defaultMask
}

func (r ModelFallbackRule) EffectiveCooldownSeconds(defaultCooldown int) int {
	if r.CooldownSeconds > 0 {
		return r.CooldownSeconds
	}
	return defaultCooldown
}

func (r ModelFallbackRule) EffectiveFailureThreshold(defaultThreshold int) int {
	if r.FailureThreshold > 0 {
		return r.FailureThreshold
	}
	return defaultThreshold
}

func (t ModelFallbackTrigger) EffectiveStatusCodes() string {
	trimmed := strings.TrimSpace(t.StatusCodes)
	if trimmed == "" {
		return DefaultModelFallbackStatusCodes
	}
	return trimmed
}

func ValidateModelFallbackSetting(setting *ModelFallbackSetting) error {
	if setting == nil {
		return nil
	}
	if setting.DefaultCooldownSeconds < 0 {
		return fmt.Errorf("default_cooldown_seconds must be non-negative")
	}
	if setting.DefaultFailureThreshold < 0 {
		return fmt.Errorf("default_failure_threshold must be non-negative")
	}
	seenNames := make(map[string]struct{}, len(setting.Rules))
	for i, rule := range setting.Rules {
		name := strings.TrimSpace(rule.Name)
		if name == "" {
			return fmt.Errorf("fallback rule #%d: name is required", i+1)
		}
		if _, exists := seenNames[name]; exists {
			return fmt.Errorf("fallback rule %q: duplicate rule name", name)
		}
		seenNames[name] = struct{}{}

		if len(rule.MatchModels) == 0 {
			return fmt.Errorf("fallback rule %q: match_models must not be empty", name)
		}
		for _, pattern := range rule.MatchModels {
			trimmed := strings.TrimSpace(pattern)
			if trimmed == "" {
				return fmt.Errorf("fallback rule %q: match_models contains empty pattern", name)
			}
			if strings.HasPrefix(trimmed, "^") || strings.HasSuffix(trimmed, "$") {
				if _, err := regexp.Compile(trimmed); err != nil {
					return fmt.Errorf("fallback rule %q: invalid regex %q: %w", name, trimmed, err)
				}
			}
		}

		if rule.CooldownSeconds < 0 {
			return fmt.Errorf("fallback rule %q: cooldown_seconds must be non-negative", name)
		}
		if rule.FailureThreshold < 0 {
			return fmt.Errorf("fallback rule %q: failure_threshold must be non-negative", name)
		}
		if strings.TrimSpace(rule.Trigger.StatusCodes) != "" {
			if _, err := ParseHTTPStatusCodeRanges(rule.Trigger.StatusCodes); err != nil {
				return fmt.Errorf("fallback rule %q: invalid trigger status_codes: %w", name, err)
			}
		}
		if len(rule.Targets) == 0 {
			return fmt.Errorf("fallback rule %q: targets must not be empty", name)
		}
		for j, target := range rule.Targets {
			if strings.TrimSpace(target.Model) == "" {
				return fmt.Errorf("fallback rule %q: target #%d model is required", name, j+1)
			}
			if target.RetryBudget != nil && *target.RetryBudget < 0 {
				return fmt.Errorf("fallback rule %q: target #%d retry_budget must be non-negative", name, j+1)
			}
			if target.TTFTTimeoutMs < 0 || target.TTFTTimeoutMs > 600000 {
				return fmt.Errorf("fallback rule %q: target #%d ttft_timeout_ms must be between 0 and 600000", name, j+1)
			}
			for _, id := range target.ChannelIDs {
				if id <= 0 {
					return fmt.Errorf("fallback rule %q: target #%d channel_ids must be positive", name, j+1)
				}
			}
			switch strings.TrimSpace(target.Condition) {
			case "", "context_length", "rate_limit", "timeout", "no_channel":
			default:
				return fmt.Errorf("fallback rule %q: target #%d invalid condition %q", name, j+1, target.Condition)
			}
		}
	}
	return nil
}

// MatchModelFallbackPattern matches a requested model name against a rule pattern.
// Patterns starting with "^" or ending with "$" are compiled as regex; patterns
// containing "*" match wildcard prefixes/suffixes (case-insensitive); all others
// require exact case-insensitive match.
func MatchModelFallbackPattern(pattern, modelName string) bool {
	trimmedPattern := strings.TrimSpace(pattern)
	trimmedModel := strings.TrimSpace(modelName)
	if trimmedPattern == "" || trimmedModel == "" {
		return false
	}
	if strings.HasPrefix(trimmedPattern, "^") || strings.HasSuffix(trimmedPattern, "$") {
		re, err := regexp.Compile(trimmedPattern)
		if err != nil {
			return false
		}
		return re.MatchString(trimmedModel)
	}
	if strings.Contains(trimmedPattern, "*") {
		return matchWildcardFold(strings.ToLower(trimmedPattern), strings.ToLower(trimmedModel))
	}
	return strings.EqualFold(trimmedPattern, trimmedModel)
}

func matchWildcardFold(pattern, text string) bool {
	if pattern == "*" {
		return true
	}
	parts := strings.Split(pattern, "*")
	if !strings.HasPrefix(text, parts[0]) {
		return false
	}
	rest := text[len(parts[0]):]
	for i := 1; i < len(parts)-1; i++ {
		if parts[i] == "" {
			continue
		}
		idx := strings.Index(rest, parts[i])
		if idx < 0 {
			return false
		}
		rest = rest[idx+len(parts[i]):]
	}
	last := parts[len(parts)-1]
	return last == "" || strings.HasSuffix(rest, last)
}
