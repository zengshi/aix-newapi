package controller

import (
	"testing"
	"time"

	"github.com/QuantumNous/new-api/model"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestStateMonitorFixedGrid(t *testing.T) {
	stateMonitorHistory.Lock()
	previous := stateMonitorHistory.checks
	stateMonitorHistory.checks = make(map[string][]model.StateMonitorCheck)
	stateMonitorHistory.Unlock()
	t.Cleanup(func() {
		stateMonitorHistory.Lock()
		stateMonitorHistory.checks = previous
		stateMonitorHistory.Unlock()
	})

	endAt := time.Date(2026, 12, 28, 12, 34, 56, 123000000, time.UTC)
	for _, tc := range []struct {
		name    string
		hours   int
		minutes int
	}{
		{name: "6 hours", hours: 6, minutes: 5},
		{name: "24 hours", hours: 24, minutes: 20},
		{name: "72 hours", hours: 72, minutes: 60},
		{name: "30 days", hours: 720, minutes: 600},
	} {
		t.Run(tc.name, func(t *testing.T) {
			startAt := endAt.Add(-time.Duration(tc.hours) * time.Hour)
			step := time.Duration(tc.minutes) * time.Minute
			stateMonitorHistory.Lock()
			stateMonitorHistory.checks["1\x00model"] = []model.StateMonitorCheck{
				{CheckedAt: startAt.Add(-time.Nanosecond), Status: "down"},
				{CheckedAt: startAt, Status: "up"},
				{CheckedAt: startAt.Add(step), Status: "down"},
				{CheckedAt: endAt.Add(-step), Status: "up"},
				{CheckedAt: endAt.Add(-time.Second), Status: "down"},
				{CheckedAt: endAt.Add(-time.Second), Status: "unknown"},
				{CheckedAt: endAt, Status: "down"},
			}
			stateMonitorHistory.Unlock()
			options := stateMonitorOptions{BucketMinutes: tc.minutes, MaxTimeline: 72, FixedTimeline: true}
			points, uptime := stateMonitorTimeline(1, "model", endAt, options)
			require.Len(t, points, 72)
			assert.Equal(t, startAt, points[0].Start)
			assert.Equal(t, endAt, points[71].End)
			for i, point := range points {
				assert.Equal(t, startAt.Add(time.Duration(i)*step), point.Start)
				assert.Equal(t, step, point.End.Sub(point.Start))
			}
			assert.Equal(t, "up", points[0].Status)
			assert.Equal(t, 1, points[0].Checks)
			assert.Equal(t, "down", points[1].Status)
			assert.Equal(t, 1, points[1].Failed)
			assert.Equal(t, "unknown", points[2].Status)
			assert.Zero(t, points[2].Checks)
			assert.Equal(t, "degraded", points[71].Status)
			assert.Equal(t, 2, points[71].Checks)
			assert.Equal(t, 1, points[71].Failed)
			assert.Equal(t, 0.5, uptime)

			empty, emptyUptime := stateMonitorTimeline(1, "no-history", endAt, options)
			require.Len(t, empty, 72)
			assert.Zero(t, emptyUptime)
			for i, point := range empty {
				assert.Equal(t, points[i].Start, point.Start)
				assert.Equal(t, points[i].End, point.End)
				assert.Equal(t, "unknown", point.Status)
				assert.Zero(t, point.Checks)
			}
		})
	}
}

func TestStateMonitorTimelineAggregation(t *testing.T) {
	stateMonitorHistory.Lock()
	previous := stateMonitorHistory.checks
	stateMonitorHistory.checks = make(map[string][]model.StateMonitorCheck)
	stateMonitorHistory.Unlock()
	t.Cleanup(func() {
		stateMonitorHistory.Lock()
		stateMonitorHistory.checks = previous
		stateMonitorHistory.Unlock()
	})
	endAt := time.Date(2026, 12, 28, 12, 34, 0, 0, time.UTC)
	for _, tc := range []struct {
		name       string
		statuses   []string
		fixed      bool
		wantStatus string
		wantUptime float64
		wantFailed int
		wantSlow   int
	}{
		{name: "successful", statuses: []string{"up", "up"}, fixed: true, wantStatus: "up", wantUptime: 1},
		{name: "slow but available", statuses: []string{"up", "degraded"}, fixed: true, wantStatus: "degraded", wantUptime: 1, wantSlow: 1},
		{name: "all failed", statuses: []string{"down", "down"}, fixed: true, wantStatus: "down", wantFailed: 2},
		{name: "mixed failures", statuses: []string{"down", "degraded"}, fixed: true, wantStatus: "degraded", wantUptime: 0.5, wantFailed: 1, wantSlow: 1},
		{name: "legacy worst status", statuses: []string{"up", "down"}, wantStatus: "down", wantUptime: 0.5, wantFailed: 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			checks := make([]model.StateMonitorCheck, len(tc.statuses))
			for i, status := range tc.statuses {
				checks[i] = model.StateMonitorCheck{CheckedAt: endAt.Add(-time.Duration(i+1) * time.Minute), Status: status}
			}
			stateMonitorHistory.Lock()
			stateMonitorHistory.checks["1\x00model"] = checks
			stateMonitorHistory.Unlock()
			points, uptime := stateMonitorTimeline(1, "model", endAt, stateMonitorOptions{BucketMinutes: 60, MaxTimeline: 1, FixedTimeline: tc.fixed})
			require.Len(t, points, 1)
			assert.Equal(t, tc.wantStatus, points[0].Status)
			assert.Equal(t, tc.wantUptime, uptime)
			assert.Equal(t, len(checks), points[0].Checks)
			assert.Equal(t, tc.wantFailed, points[0].Failed)
			assert.Equal(t, tc.wantSlow, points[0].Slow)
			if !tc.fixed {
				assert.Equal(t, time.Date(2026, 12, 28, 12, 0, 0, 0, time.UTC), points[0].Start)
			}
		})
	}
}

func TestActiveStateMonitorGroups(t *testing.T) {
	groups := []model.StateMonitorGroup{
		{ID: 1, Name: "default", Enabled: true, Models: []model.StateMonitorModel{
			{Name: "qwen3.7-max", Enabled: true},
			{Name: "qwen3.7-plus", Enabled: true},
			{Name: "qwen4-max", Enabled: true},
			{Name: "opted-out", Enabled: false},
			{Name: "other-group-only", Enabled: true},
		}},
		{ID: 2, Name: "retired", Enabled: true, Models: []model.StateMonitorModel{{Name: "retired-model", Enabled: true}}},
		{ID: 3, Name: "disabled", Enabled: false, Models: []model.StateMonitorModel{{Name: "disabled-group-model", Enabled: true}}},
	}
	abilities := []model.Ability{
		{Group: "default", Model: "qwen4-max", Enabled: true},
		{Group: "default", Model: "qwen4-max", Enabled: true},
		{Group: "default", Model: "qwen3.7-max", Enabled: false},
		{Group: "default", Model: "opted-out", Enabled: true},
		{Group: "other", Model: "other-group-only", Enabled: true},
		{Group: "disabled", Model: "disabled-group-model", Enabled: true},
	}
	active := activeStateMonitorGroups(groups, abilities)
	require.Len(t, active, 1)
	assert.Equal(t, "default", active[0].Name)
	require.Len(t, active[0].Models, 1)
	assert.Equal(t, "qwen4-max", active[0].Models[0].Name)
	assert.Len(t, groups[0].Models, 5, "filtering does not remove stored configuration or history")
	assert.Empty(t, activeStateMonitorGroups(groups, nil))
}

func TestStateMonitorHistorySortsModelsAlphabetically(t *testing.T) {
	groups := []model.StateMonitorGroup{{ID: 999, Name: "default", Models: []model.StateMonitorModel{
		{Name: "qwen4-max"}, {Name: "GLM-5.4"}, {Name: "deepseek-v4-pro"}, {Name: "kimi-k3.2-flash"},
	}}}
	response, summary := buildStateMonitorHistory(groups, stateMonitorOptions{BucketMinutes: 20, MaxTimeline: 72, FixedTimeline: true})
	require.Len(t, response, 1)
	require.Len(t, response[0].Models, 4)
	assert.Equal(t, 4, summary.Total)
	assert.Equal(t, []string{"deepseek-v4-pro", "GLM-5.4", "kimi-k3.2-flash", "qwen4-max"}, []string{
		response[0].Models[0].Name, response[0].Models[1].Name, response[0].Models[2].Name, response[0].Models[3].Name,
	})
}
