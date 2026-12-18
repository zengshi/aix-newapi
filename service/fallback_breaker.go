package service

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

type BreakerState string

const (
	BreakerStateClosed   BreakerState = "closed"
	BreakerStateOpen     BreakerState = "open"
	BreakerStateHalfOpen BreakerState = "half_open"
)

type breakerEntry struct {
	consecutiveFailures int
	openUntil           time.Time
	halfOpenInFlight    bool
	lastError           string
	updatedAt           time.Time
}

type BreakerSnapshotEntry struct {
	Key                 string       `json:"key"`
	State               BreakerState `json:"state"`
	ConsecutiveFailures int          `json:"consecutive_failures"`
	OpenUntil           time.Time    `json:"open_until,omitempty"`
	LastError           string       `json:"last_error,omitempty"`
}

// ModelFallbackBreaker tracks short-lived failure cooldowns for fallback
// targets (model + optional group) and channel-model pairs. It is strictly
// in-memory and self-healing via half-open probes after cooldown expiry.
type ModelFallbackBreaker struct {
	mu      sync.Mutex
	now     func() time.Time
	targets map[string]*breakerEntry
	chModel map[string]*breakerEntry
}

var defaultModelFallbackBreaker = NewModelFallbackBreaker(time.Now)

func NewModelFallbackBreaker(nowFn func() time.Time) *ModelFallbackBreaker {
	if nowFn == nil {
		nowFn = time.Now
	}
	return &ModelFallbackBreaker{
		now:     nowFn,
		targets: make(map[string]*breakerEntry),
		chModel: make(map[string]*breakerEntry),
	}
}

func DefaultModelFallbackBreaker() *ModelFallbackBreaker {
	return defaultModelFallbackBreaker
}

func fallbackTargetBreakerKey(modelName, group string) string {
	return strings.ToLower(strings.TrimSpace(modelName)) + "\x00" + strings.TrimSpace(group)
}

func fallbackChannelModelKey(channelID int, modelName string) string {
	return strconv.Itoa(channelID) + "\x00" + strings.ToLower(strings.TrimSpace(modelName))
}

// AllowTarget reports whether a target is currently eligible to receive traffic.
// When cooldown expires, one caller is admitted as a half-open probe while
// concurrent callers continue skipping until the probe completes.
func (b *ModelFallbackBreaker) AllowTarget(modelName, group string) (allowed bool, state BreakerState) {
	if b == nil {
		return true, BreakerStateClosed
	}
	key := fallbackTargetBreakerKey(modelName, group)
	b.mu.Lock()
	defer b.mu.Unlock()

	entry := b.targets[key]
	if entry == nil || entry.openUntil.IsZero() {
		return true, BreakerStateClosed
	}
	now := b.now()
	if now.Before(entry.openUntil) {
		return false, BreakerStateOpen
	}
	if entry.halfOpenInFlight {
		return false, BreakerStateOpen
	}
	entry.halfOpenInFlight = true
	entry.updatedAt = now
	return true, BreakerStateHalfOpen
}

func (b *ModelFallbackBreaker) RecordTargetSuccess(modelName, group string) {
	if b == nil {
		return
	}
	key := fallbackTargetBreakerKey(modelName, group)
	b.mu.Lock()
	defer b.mu.Unlock()
	delete(b.targets, key)
}

func (b *ModelFallbackBreaker) RecordTargetFailure(modelName, group string, threshold int, cooldown time.Duration, reason string) bool {
	if b == nil || cooldown <= 0 {
		return false
	}
	if threshold <= 0 {
		threshold = 1
	}
	key := fallbackTargetBreakerKey(modelName, group)
	b.mu.Lock()
	defer b.mu.Unlock()

	now := b.now()
	entry := b.targets[key]
	if entry == nil {
		entry = &breakerEntry{}
		b.targets[key] = entry
	}
	entry.consecutiveFailures++
	entry.lastError = reason
	entry.updatedAt = now
	if entry.halfOpenInFlight || entry.consecutiveFailures >= threshold {
		entry.halfOpenInFlight = false
		entry.openUntil = now.Add(cooldown)
		return true
	}
	return false
}

func (b *ModelFallbackBreaker) RecordChannelModelSuccess(channelID int, modelName string) {
	if b == nil || channelID <= 0 {
		return
	}
	key := fallbackChannelModelKey(channelID, modelName)
	b.mu.Lock()
	defer b.mu.Unlock()
	delete(b.chModel, key)
}

func (b *ModelFallbackBreaker) RecordChannelModelFailure(channelID int, modelName string, threshold int, cooldown time.Duration, reason string) bool {
	if b == nil || channelID <= 0 || cooldown <= 0 {
		return false
	}
	if threshold <= 0 {
		threshold = 1
	}
	key := fallbackChannelModelKey(channelID, modelName)
	b.mu.Lock()
	defer b.mu.Unlock()

	now := b.now()
	entry := b.chModel[key]
	if entry == nil {
		entry = &breakerEntry{}
		b.chModel[key] = entry
	}
	entry.consecutiveFailures++
	entry.lastError = reason
	entry.updatedAt = now
	if entry.halfOpenInFlight || entry.consecutiveFailures >= threshold {
		entry.halfOpenInFlight = false
		entry.openUntil = now.Add(cooldown)
		return true
	}
	return false
}

// OpenChannelIDsForModel returns channel IDs currently cooling down for modelName.
func (b *ModelFallbackBreaker) OpenChannelIDsForModel(modelName string) []int {
	if b == nil || strings.TrimSpace(modelName) == "" {
		return nil
	}
	suffix := "\x00" + strings.ToLower(strings.TrimSpace(modelName))
	b.mu.Lock()
	defer b.mu.Unlock()

	now := b.now()
	var ids []int
	for key, entry := range b.chModel {
		if !strings.HasSuffix(key, suffix) {
			continue
		}
		if entry.openUntil.IsZero() || !now.Before(entry.openUntil) {
			if !entry.openUntil.IsZero() && now.Sub(entry.openUntil) > 10*time.Minute {
				delete(b.chModel, key)
			}
			continue
		}
		idStr, _, ok := strings.Cut(key, "\x00")
		if !ok {
			continue
		}
		if id, err := strconv.Atoi(idStr); err == nil && id > 0 {
			ids = append(ids, id)
		}
	}
	return ids
}

func (b *ModelFallbackBreaker) Reset() {
	if b == nil {
		return
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.targets = make(map[string]*breakerEntry)
	b.chModel = make(map[string]*breakerEntry)
}

func (b *ModelFallbackBreaker) Snapshot() []BreakerSnapshotEntry {
	if b == nil {
		return nil
	}
	b.mu.Lock()
	defer b.mu.Unlock()

	now := b.now()
	entries := make([]BreakerSnapshotEntry, 0, len(b.targets)+len(b.chModel))
	collect := func(prefix string, src map[string]*breakerEntry) {
		for k, e := range src {
			state := BreakerStateClosed
			if !e.openUntil.IsZero() {
				if now.Before(e.openUntil) {
					state = BreakerStateOpen
				} else {
					state = BreakerStateHalfOpen
				}
			}
			entries = append(entries, BreakerSnapshotEntry{
				Key:                 fmt.Sprintf("%s:%s", prefix, strings.ReplaceAll(k, "\x00", "@")),
				State:               state,
				ConsecutiveFailures: e.consecutiveFailures,
				OpenUntil:           e.openUntil,
				LastError:           e.lastError,
			})
		}
	}
	collect("target", b.targets)
	collect("channel_model", b.chModel)
	return entries
}

// ParseRetryAfterDuration parses standard Retry-After or retry-after-ms headers
// into a bounded cooldown duration for immediate circuit opening on upstream 429s.
func ParseRetryAfterDuration(headers http.Header, maxCooldown time.Duration) time.Duration {
	if headers == nil {
		return 0
	}
	if msStr := strings.TrimSpace(headers.Get("retry-after-ms")); msStr != "" {
		if ms, err := strconv.ParseInt(msStr, 10, 64); err == nil && ms > 0 {
			d := time.Duration(ms) * time.Millisecond
			if maxCooldown > 0 && d > maxCooldown {
				return maxCooldown
			}
			return d
		}
	}
	val := strings.TrimSpace(headers.Get("Retry-After"))
	if val == "" {
		return 0
	}
	if secs, err := strconv.ParseInt(val, 10, 64); err == nil && secs > 0 {
		d := time.Duration(secs) * time.Second
		if maxCooldown > 0 && d > maxCooldown {
			return maxCooldown
		}
		return d
	}
	if t, err := http.ParseTime(val); err == nil {
		if d := time.Until(t); d > 0 {
			if maxCooldown > 0 && d > maxCooldown {
				return maxCooldown
			}
			return d
		}
	}
	return 0
}
