package controller

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/console_setting"
	"github.com/gin-gonic/gin"
)

type stateMonitorTimelinePoint struct {
	Start      time.Time `json:"start"`
	End        time.Time `json:"end"`
	Status     string    `json:"status"`
	Checks     int       `json:"checks"`
	Failed     int       `json:"failed"`
	Slow       int       `json:"slow"`
	LatencyMs  int64     `json:"latencyMs"`
	StatusCode int       `json:"statusCode,omitempty"`
	Error      string    `json:"error,omitempty"`
}

type stateMonitorResult struct {
	GroupID    uint                        `json:"groupId"`
	Group      string                      `json:"group"`
	Model      string                      `json:"model"`
	Name       string                      `json:"name"`
	Status     string                      `json:"status"`
	Latency    int64                       `json:"latencyMs"`
	StatusCode int                         `json:"statusCode,omitempty"`
	Error      string                      `json:"error,omitempty"`
	CheckedAt  time.Time                   `json:"checkedAt"`
	Uptime     float64                     `json:"uptime"`
	Buckets    []stateMonitorTimelinePoint `json:"buckets,omitempty"`
}

type stateMonitorGroupResponse struct {
	ID     uint                 `json:"id"`
	Name   string               `json:"name"`
	Models []stateMonitorResult `json:"models"`
}

func GetStateMonitorConfig(c *gin.Context) {
	if _, err := syncStateMonitorModels(nil); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	var allGroups []model.StateMonitorGroup
	if err := model.DB.Preload("Models").Order("sort_order, id").Find(&allGroups).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true, "data": allGroups})
}

func UpdateStateMonitorGroup(c *gin.Context) {
	var input struct {
		Enabled *bool `json:"enabled"`
	}
	if err := common.DecodeJson(c.Request.Body, &input); err != nil || input.Enabled == nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "invalid enabled value"})
		return
	}
	result := model.DB.Model(&model.StateMonitorGroup{}).Where("id = ?", c.Param("id")).Update("enabled", *input.Enabled)
	if result.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": result.Error.Error()})
		return
	}
	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": "group not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func UpdateStateMonitorModel(c *gin.Context) {
	var input struct {
		Enabled *bool `json:"enabled"`
	}
	if err := common.DecodeJson(c.Request.Body, &input); err != nil || input.Enabled == nil {
		c.JSON(http.StatusBadRequest, gin.H{"success": false, "message": "invalid enabled value"})
		return
	}
	result := model.DB.Model(&model.StateMonitorModel{}).Where("id = ?", c.Param("id")).Update("enabled", *input.Enabled)
	if result.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": result.Error.Error()})
		return
	}
	if result.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"success": false, "message": "model not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

type stateMonitorSummary struct {
	Total    int `json:"total"`
	Healthy  int `json:"healthy"`
	Degraded int `json:"degraded"`
	Down     int `json:"down"`
}

type stateMonitorModelsResponse struct {
	Data []struct {
		ID string `json:"id"`
	} `json:"data"`
}

type stateMonitorOptions struct {
	Title           string
	Icon            string
	DefaultLanguage string
	DetectByIP      bool
	ChatPath        string
	Prompt          string
	BaseURL         string
	APIKey          string
	GroupName       string
	Models          []string
	Timeout         time.Duration
	Interval        time.Duration
	SlowThresholdMs int64
	RequestStagger  time.Duration
	RetentionDays   int
	BucketMinutes   int
	MaxTimeline     int
	RetentionHours  int
	FixedTimeline   bool
}

var stateMonitorHistory = struct {
	sync.RWMutex
	checks map[string][]model.StateMonitorCheck
	loaded bool
}{checks: make(map[string][]model.StateMonitorCheck)}

var stateMonitorRefresh = struct {
	sync.Mutex
	running     bool
	lastStarted time.Time
}{}

func getStateMonitorOptions() stateMonitorOptions {
	options := stateMonitorOptions{
		Title:           "AIHub Status Monitor",
		Icon:            "activity",
		DefaultLanguage: "zh-CN",
		DetectByIP:      true,
		ChatPath:        "/v1/chat/completions",
		Prompt:          "hi",
		GroupName:       "Default",
		Timeout:         350 * time.Second,
		Interval:        3 * time.Minute,
		SlowThresholdMs: 150000,
		RetentionDays:   30,
		BucketMinutes:   60,
		MaxTimeline:     720,
		RequestStagger:  1 * time.Second,
	}
	common.OptionMapRWMutex.RLock()
	options.BaseURL = common.OptionMap["monitor_base_url"]
	options.APIKey = common.OptionMap["monitor_api_key"]
	if value := strings.TrimSpace(common.OptionMap["monitor_title"]); value != "" {
		options.Title = value
	}
	if value := strings.TrimSpace(common.OptionMap["monitor_icon"]); value != "" {
		options.Icon = value
	}
	if value := strings.TrimSpace(common.OptionMap["monitor_default_language"]); value != "" {
		options.DefaultLanguage = value
	}
	options.DetectByIP = common.OptionMap["monitor_detect_language_by_ip"] == "true"
	if value := strings.TrimSpace(common.OptionMap["monitor_chat_path"]); value != "" {
		options.ChatPath = value
	}
	if value := strings.TrimSpace(common.OptionMap["monitor_prompt"]); value != "" {
		options.Prompt = value
	}
	if !strings.HasPrefix(options.ChatPath, "/") {
		options.ChatPath = "/" + options.ChatPath
	}
	if name := strings.TrimSpace(common.OptionMap["monitor_group_name"]); name != "" {
		options.GroupName = name
	}
	rawModels := strings.TrimSpace(common.OptionMap["monitor_models"])
	if rawModels != "" && strings.HasPrefix(rawModels, "[") {
		_ = common.UnmarshalJsonStr(rawModels, &options.Models)
	}
	if len(options.Models) == 0 {
		for _, name := range strings.Split(strings.Trim(rawModels, "[]"), ",") {
			name = strings.Trim(strings.TrimSpace(name), `"`)
			if name != "" {
				options.Models = append(options.Models, name)
			}
		}
	}
	parseInt := func(key string, fallback int) int {
		value, err := strconv.Atoi(common.OptionMap[key])
		if err != nil || value <= 0 {
			return fallback
		}
		return value
	}
	parseNonNegative := func(key string, fallback int) int {
		value, err := strconv.Atoi(common.OptionMap[key])
		if err != nil || value < 0 {
			return fallback
		}
		return value
	}
	options.Timeout = time.Duration(parseInt("monitor_timeout_ms", int(options.Timeout/time.Millisecond))) * time.Millisecond
	options.Interval = time.Duration(parseInt("monitor_interval_ms", int(options.Interval/time.Millisecond))) * time.Millisecond
	options.SlowThresholdMs = int64(parseNonNegative("monitor_slow_threshold_ms", int(options.SlowThresholdMs)))
	options.RequestStagger = time.Duration(parseNonNegative("monitor_request_stagger_ms", 0)) * time.Millisecond
	options.RetentionDays = parseInt("monitor_retention_days", options.RetentionDays)
	options.RetentionHours = parseInt("monitor_retention_hours", options.RetentionDays*24)
	options.BucketMinutes = parseInt("monitor_bucket_minutes", options.BucketMinutes)
	options.MaxTimeline = parseInt("monitor_max_timeline_buckets", options.MaxTimeline)
	common.OptionMapRWMutex.RUnlock()
	if options.Timeout > 10*time.Minute {
		options.Timeout = 10 * time.Minute
	}
	if options.Interval > 24*time.Hour {
		options.Interval = 24 * time.Hour
	}
	if options.BucketMinutes > 24*60 {
		options.BucketMinutes = 24 * 60
	}
	if options.MaxTimeline > 1000 {
		options.MaxTimeline = 1000
	}
	return options
}

// loadStateMonitorHistory restores the persisted timeline after a process
// restart. The public status page must not lose its history when the API
// container is recreated.
func loadStateMonitorHistory(options stateMonitorOptions) error {
	cutoff := time.Now().Add(-time.Duration(options.RetentionDays) * 24 * time.Hour)
	stateMonitorHistory.Lock()
	defer stateMonitorHistory.Unlock()
	if stateMonitorHistory.loaded {
		return nil
	}

	var checks []model.StateMonitorCheck
	if err := model.DB.Where("checked_at >= ?", cutoff).Order("checked_at asc").Find(&checks).Error; err != nil {
		return err
	}
	loaded := make(map[string][]model.StateMonitorCheck)
	for _, check := range checks {
		key := fmt.Sprintf("%d\x00%s", check.GroupID, check.Model)
		loaded[key] = append(loaded[key], check)
	}
	stateMonitorHistory.checks = loaded
	stateMonitorHistory.loaded = true

	// Keep the table aligned with the configured retention window as well as
	// the in-memory cache. This runs once per process start, not per probe.
	if result := model.DB.Where("checked_at < ?", cutoff).Delete(&model.StateMonitorCheck{}); result.Error != nil {
		common.SysError(common.LogText("state monitor history cleanup failed: %s", result.Error.Error()))
	}
	return nil
}

func stateMonitorRequestBaseURL(c *gin.Context) string {
	request := c.Request
	host := request.Host
	if forwardedHost := strings.TrimSpace(c.GetHeader("X-Forwarded-Host")); forwardedHost != "" {
		host = forwardedHost
	}
	if host == "" {
		return ""
	}
	scheme := strings.TrimSpace(c.GetHeader("X-Forwarded-Proto"))
	if scheme == "" {
		if request.TLS != nil {
			scheme = "https"
		} else {
			scheme = "http"
		}
	}
	return scheme + "://" + host
}

func stateMonitorEnabled() bool {
	enabled := console_setting.GetConsoleSetting().StateMonitorEnabled
	common.OptionMapRWMutex.RLock()
	if value, ok := common.OptionMap["monitor_enabled"]; ok {
		enabled = enabled && value != "false" && value != "0"
	}
	common.OptionMapRWMutex.RUnlock()
	return enabled
}

func loadStateMonitorGroups() ([]model.StateMonitorGroup, error) {
	var groups []model.StateMonitorGroup
	if err := model.DB.Preload("Models").Order("sort_order, id").Find(&groups).Error; err != nil {
		return nil, err
	}
	groups, err := syncStateMonitorModels(groups)
	if err != nil {
		return nil, err
	}
	result := make([]model.StateMonitorGroup, 0, len(groups))
	for _, group := range groups {
		if !group.Enabled {
			continue
		}
		enabledModels := make([]model.StateMonitorModel, 0, len(group.Models))
		for _, monitored := range group.Models {
			if monitored.Enabled {
				enabledModels = append(enabledModels, monitored)
			}
		}
		group.Models = enabledModels
		result = append(result, group)
	}
	return result, nil
}

func syncStateMonitorModels(groups []model.StateMonitorGroup) ([]model.StateMonitorGroup, error) {
	if groups == nil {
		if err := model.DB.Preload("Models").Order("sort_order, id").Find(&groups).Error; err != nil {
			return nil, err
		}
	}
	abilities := model.GetAllEnableAbilities()
	type groupModel struct{ group, model string }
	discovered := make([]groupModel, 0, len(abilities))
	seen := make(map[string]struct{}, len(abilities))
	for _, ability := range abilities {
		key := ability.Group + "\x00" + ability.Model
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		discovered = append(discovered, groupModel{group: ability.Group, model: ability.Model})
	}
	sort.Slice(discovered, func(i, j int) bool {
		if discovered[i].group == discovered[j].group {
			return discovered[i].model < discovered[j].model
		}
		return discovered[i].group < discovered[j].group
	})
	now := time.Now()
	groupIDs := make(map[string]uint, len(groups))
	for i := range groups {
		groupIDs[groups[i].Name] = groups[i].ID
	}
	for _, item := range discovered {
		group, ok := groupIDs[item.group]
		if !ok {
			entry := model.StateMonitorGroup{Name: item.group, SortOrder: len(groupIDs), Enabled: true}
			if err := model.DB.Create(&entry).Error; err != nil {
				return nil, err
			}
			group = entry.ID
			groupIDs[item.group] = group
		}
		var count int64
		if err := model.DB.Model(&model.StateMonitorModel{}).Where("group_id = ? AND name = ?", group, item.model).Count(&count).Error; err != nil {
			return nil, err
		}
		if count == 0 {
			entry := model.StateMonitorModel{GroupID: group, Name: item.model, SortOrder: 0, Enabled: true, CreatedAt: now, UpdatedAt: now}
			if err := model.DB.Model(&model.StateMonitorModel{}).Where("group_id = ?", group).Count(&count).Error; err != nil {
				return nil, err
			}
			entry.SortOrder = int(count)
			if err := model.DB.Create(&entry).Error; err != nil {
				return nil, err
			}
		}
	}
	if err := model.DB.Preload("Models", "enabled = ?", true).Where("enabled = ?", true).Order("sort_order, id").Find(&groups).Error; err != nil {
		return nil, err
	}
	return activeStateMonitorGroups(groups, abilities), nil
}

func activeStateMonitorGroups(groups []model.StateMonitorGroup, abilities []model.Ability) []model.StateMonitorGroup {
	type groupModel struct{ group, model string }
	active := make(map[groupModel]struct{}, len(abilities))
	for _, ability := range abilities {
		if ability.Enabled {
			active[groupModel{ability.Group, ability.Model}] = struct{}{}
		}
	}
	result := make([]model.StateMonitorGroup, 0, len(groups))
	for _, group := range groups {
		if !group.Enabled {
			continue
		}
		models := make([]model.StateMonitorModel, 0, len(group.Models))
		for _, monitored := range group.Models {
			if _, ok := active[groupModel{group.Name, monitored.Name}]; ok && monitored.Enabled {
				models = append(models, monitored)
			}
		}
		if len(models) > 0 {
			group.Models = models
			result = append(result, group)
		}
	}
	return result
}

func discoverStateMonitorModels(ctx context.Context, groups []model.StateMonitorGroup, options stateMonitorOptions) []model.StateMonitorGroup {
	if len(groups) > 0 || strings.TrimSpace(options.BaseURL) == "" {
		return groups
	}
	group := model.StateMonitorGroup{Name: options.GroupName, BaseURL: options.BaseURL, APIKey: options.APIKey}
	for index, name := range options.Models {
		group.Models = append(group.Models, model.StateMonitorModel{Name: name, SortOrder: index})
	}
	if len(group.Models) > 0 {
		return []model.StateMonitorGroup{group}
	}
	requestContext, cancel := context.WithTimeout(ctx, options.Timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(requestContext, http.MethodGet, strings.TrimRight(options.BaseURL, "/")+"/v1/models", nil)
	if err != nil {
		return []model.StateMonitorGroup{group}
	}
	req.Header.Set("Authorization", "Bearer "+options.APIKey)
	client := &http.Client{Timeout: options.Timeout}
	resp, err := client.Do(req)
	if err != nil {
		return []model.StateMonitorGroup{group}
	}
	body, readErr := io.ReadAll(resp.Body)
	resp.Body.Close()
	if readErr == nil && resp.StatusCode >= 200 && resp.StatusCode < 300 {
		var modelsResponse stateMonitorModelsResponse
		if common.Unmarshal(body, &modelsResponse) == nil {
			for index, item := range modelsResponse.Data {
				group.Models = append(group.Models, model.StateMonitorModel{Name: item.ID, SortOrder: index})
			}
		}
	}
	return []model.StateMonitorGroup{group}
}

func saveStateMonitorCheck(result stateMonitorResult) {
	check := model.StateMonitorCheck{
		GroupID: result.GroupID, Model: result.Model, Status: result.Status,
		LatencyMs: result.Latency, StatusCode: result.StatusCode, Error: result.Error,
		CheckedAt: result.CheckedAt,
	}
	if err := model.DB.Create(&check).Error; err != nil {
		common.SysError(common.LogText("state monitor check persistence failed: %s", err.Error()))
	}
	key := fmt.Sprintf("%d\x00%s", result.GroupID, result.Model)
	stateMonitorHistory.Lock()
	rows := append(stateMonitorHistory.checks[key], check)
	cutoff := time.Now().Add(-time.Duration(getStateMonitorOptions().RetentionDays) * 24 * time.Hour)
	first := 0
	for first < len(rows) && rows[first].CheckedAt.Before(cutoff) {
		first++
	}
	stateMonitorHistory.checks[key] = append([]model.StateMonitorCheck(nil), rows[first:]...)
	stateMonitorHistory.Unlock()
}

func stateMonitorTimeline(groupID uint, modelName string, endAt time.Time, options stateMonitorOptions) ([]stateMonitorTimelinePoint, float64) {
	key := fmt.Sprintf("%d\x00%s", groupID, modelName)
	stateMonitorHistory.RLock()
	checks := append([]model.StateMonitorCheck(nil), stateMonitorHistory.checks[key]...)
	stateMonitorHistory.RUnlock()
	bucketSeconds := int64(options.BucketMinutes * 60)
	if bucketSeconds <= 0 || options.MaxTimeline <= 0 {
		return []stateMonitorTimelinePoint{}, 0
	}
	step := time.Duration(bucketSeconds) * time.Second
	windowEnd := time.Unix((endAt.Unix()/bucketSeconds+1)*bucketSeconds, 0).UTC()
	if options.FixedTimeline {
		windowEnd = endAt.UTC()
	}
	windowStart := windowEnd.Add(-time.Duration(options.MaxTimeline) * step)
	timeline := make([]stateMonitorTimelinePoint, options.MaxTimeline)
	for i := range timeline {
		start := windowStart.Add(time.Duration(i) * step)
		timeline[i] = stateMonitorTimelinePoint{Start: start, End: start.Add(step), Status: "unknown"}
	}
	healthy, total := 0, 0
	for _, check := range checks {
		if check.CheckedAt.Before(windowStart) || !check.CheckedAt.Before(windowEnd) {
			continue
		}
		// Unknown observations do not establish availability in the fixed grid.
		if options.FixedTimeline && monitorStatusPriority(check.Status) == 0 {
			continue
		}
		index := int(check.CheckedAt.Sub(windowStart) / step)
		point := &timeline[index]
		point.Checks++
		total++
		if check.Status == "up" || check.Status == "degraded" {
			healthy++
		}
		if check.Status == "down" {
			point.Failed++
		}
		if check.Status == "degraded" {
			point.Slow++
		}
		if monitorStatusPriority(check.Status) >= monitorStatusPriority(point.Status) {
			point.Status = check.Status
			point.LatencyMs = check.LatencyMs
			point.StatusCode = check.StatusCode
			point.Error = check.Error
		}
	}
	if options.FixedTimeline {
		for i := range timeline {
			point := &timeline[i]
			if point.Failed > 0 && point.Failed < point.Checks {
				point.Status = "degraded"
			}
		}
	}
	var uptime float64
	if total > 0 {
		uptime = float64(healthy) / float64(total)
	}
	return timeline, uptime
}

func monitorStatusPriority(status string) int {
	switch status {
	case "down":
		return 3
	case "degraded":
		return 2
	case "up":
		return 1
	default:
		return 0
	}
}

func buildStateMonitorHistory(groups []model.StateMonitorGroup, options stateMonitorOptions) ([]stateMonitorGroupResponse, stateMonitorSummary) {
	responses := make([]stateMonitorGroupResponse, 0, len(groups))
	var summary stateMonitorSummary
	now := time.Now()
	for _, group := range groups {
		response := stateMonitorGroupResponse{ID: group.ID, Name: group.Name, Models: make([]stateMonitorResult, 0, len(group.Models))}
		for _, monitored := range group.Models {
			var latest model.StateMonitorCheck
			key := fmt.Sprintf("%d\x00%s", group.ID, monitored.Name)
			stateMonitorHistory.RLock()
			history := stateMonitorHistory.checks[key]
			if len(history) > 0 {
				latest = history[len(history)-1]
			}
			stateMonitorHistory.RUnlock()
			result := stateMonitorResult{GroupID: group.ID, Group: group.Name, Model: monitored.Name, Name: monitored.Name, Status: "unknown"}
			if !latest.CheckedAt.IsZero() {
				result.Status = latest.Status
				result.Latency = latest.LatencyMs
				result.StatusCode = latest.StatusCode
				result.Error = latest.Error
				result.CheckedAt = latest.CheckedAt
			}
			result.Buckets, result.Uptime = stateMonitorTimeline(group.ID, monitored.Name, now, options)
			response.Models = append(response.Models, result)
			summary.Total++
			switch result.Status {
			case "up":
				summary.Healthy++
			case "degraded":
				summary.Degraded++
			case "down":
				summary.Down++
			}
		}
		slices.SortFunc(response.Models, func(a, b stateMonitorResult) int {
			if order := strings.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name)); order != 0 {
				return order
			}
			return strings.Compare(a.Name, b.Name)
		})
		responses = append(responses, response)
	}
	return responses, summary
}

const stateMonitorMaxConcurrentChecks = 4

func scheduleStateMonitorRefresh(groups []model.StateMonitorGroup, options stateMonitorOptions) {
	now := time.Now()
	stateMonitorRefresh.Lock()
	if stateMonitorRefresh.running ||
		(!stateMonitorRefresh.lastStarted.IsZero() && now.Sub(stateMonitorRefresh.lastStarted) < options.Interval) {
		stateMonitorRefresh.Unlock()
		return
	}
	stateMonitorRefresh.running = true
	stateMonitorRefresh.lastStarted = now
	stateMonitorRefresh.Unlock()

	go func() {
		defer func() {
			stateMonitorRefresh.Lock()
			stateMonitorRefresh.running = false
			stateMonitorRefresh.Unlock()
		}()

		client := &http.Client{Timeout: options.Timeout}
		semaphore := make(chan struct{}, stateMonitorMaxConcurrentChecks)
		var checks sync.WaitGroup
		jobIndex := 0
		for groupIndex := range groups {
			group := &groups[groupIndex]
			for modelIndex := range group.Models {
				monitored := &group.Models[modelIndex]
				groupSnapshot := *group
				modelSnapshot := *monitored
				currentJob := jobIndex
				jobIndex++
				checks.Go(func() {
					if options.RequestStagger > 0 && currentJob > 0 {
						time.Sleep(time.Duration(currentJob%stateMonitorMaxConcurrentChecks) * options.RequestStagger)
					}
					semaphore <- struct{}{}
					result := checkStateMonitorModel(context.Background(), client, groupSnapshot, modelSnapshot, options)
					<-semaphore
					saveStateMonitorCheck(result)
				})
			}
		}
		checks.Wait()
	}()
}

func checkStateMonitorModel(ctx context.Context, client *http.Client, group model.StateMonitorGroup, monitored model.StateMonitorModel, options stateMonitorOptions) stateMonitorResult {
	result := stateMonitorResult{GroupID: group.ID, Group: group.Name, Model: monitored.Name, Name: monitored.Name, CheckedAt: time.Now()}
	baseURL := strings.TrimRight(group.BaseURL, "/")
	if baseURL == "" {
		baseURL = strings.TrimRight(options.BaseURL, "/")
	}
	if baseURL == "" {
		result.Status, result.Error = "unknown", "monitor endpoint is not configured"
		return result
	}
	requestBody, marshalErr := common.Marshal(map[string]any{
		"model":      monitored.Name,
		"messages":   []map[string]string{{"role": "user", "content": options.Prompt}},
		"max_tokens": 8,
	})
	requestContext, cancel := context.WithTimeout(ctx, options.Timeout)
	defer cancel()
	req, requestErr := http.NewRequestWithContext(requestContext, http.MethodPost, baseURL+options.ChatPath, strings.NewReader(string(requestBody)))
	if marshalErr != nil {
		requestErr = marshalErr
	}
	if requestErr != nil {
		result.Status, result.Error = "down", requestErr.Error()
		return result
	}
	apiKey := group.APIKey
	if apiKey == "" {
		apiKey = options.APIKey
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")
	started := time.Now()
	resp, requestErr := client.Do(req)
	result.Latency = time.Since(started).Milliseconds()
	if requestErr != nil {
		result.Status, result.Error = "down", requestErr.Error()
		return result
	}
	body, readErr := io.ReadAll(resp.Body)
	resp.Body.Close()
	result.StatusCode = resp.StatusCode
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		result.Status, result.Error = "down", resp.Status
		return result
	}
	var payload struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if readErr != nil || common.Unmarshal(body, &payload) != nil || len(payload.Choices) == 0 {
		result.Status, result.Error = "down", "monitor response did not include choices"
	} else if options.SlowThresholdMs > 0 && result.Latency >= options.SlowThresholdMs {
		result.Status = "degraded"
	} else {
		result.Status = "up"
	}
	return result
}

// GetStateMonitorStatus checks configured model endpoints and returns the latest status and history grid.
func GetStateMonitorStatus(c *gin.Context) {
	if !stateMonitorEnabled() {
		c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{"enabled": false, "groups": []stateMonitorGroupResponse{}}})
		return
	}
	options := getStateMonitorOptions()
	if err := loadStateMonitorHistory(options); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "failed to load monitor history"})
		return
	}
	if strings.TrimSpace(options.BaseURL) == "" {
		options.BaseURL = stateMonitorRequestBaseURL(c)
	}
	groups, err := loadStateMonitorGroups()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	groups = discoverStateMonitorModels(context.Background(), groups, options)
	scheduleStateMonitorRefresh(groups, options)
	responses, summary := buildStateMonitorHistory(groups, options)
	c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{
		"enabled": true, "title": options.Title, "icon": options.Icon,
		"defaultLanguage": options.DefaultLanguage, "detectLanguageByIp": options.DetectByIP,
		"intervalMs": options.Interval.Milliseconds(),
		"groups":     responses, "summary": summary,
	}})
}

// GetStateMonitorHistory returns persisted samples without triggering upstream checks.
func GetStateMonitorHistory(c *gin.Context) {
	if !stateMonitorEnabled() {
		c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{"enabled": false, "groups": []stateMonitorGroupResponse{}}})
		return
	}
	options := getStateMonitorOptions()
	if err := loadStateMonitorHistory(options); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": "failed to load monitor history"})
		return
	}
	if strings.TrimSpace(options.BaseURL) == "" {
		options.BaseURL = stateMonitorRequestBaseURL(c)
	}
	hours := 0
	if rawHours := strings.TrimSpace(c.Query("hours")); rawHours != "" {
		if parsed, parseErr := strconv.Atoi(rawHours); parseErr == nil && parsed > 0 {
			hours = parsed
		}
	}
	if hours <= 0 {
		hours = options.BucketMinutes * options.MaxTimeline / 60
		if hours <= 0 {
			hours = 24
		}
	}
	maxTimeline := (hours*60 + options.BucketMinutes - 1) / options.BucketMinutes
	if maxTimeline < 1 {
		maxTimeline = 1
	}
	if maxTimeline > 1000 {
		maxTimeline = 1000
	}
	options.MaxTimeline = maxTimeline
	// The public site opts into a fixed grid; configured timelines remain
	// available to existing console and status API consumers.
	if c.Query("buckets") == "72" {
		switch hours {
		case 6, 24, 72, 720:
			options.BucketMinutes = hours * 60 / 72
			options.MaxTimeline = 72
			options.FixedTimeline = true
		}
	}
	groups, err := loadStateMonitorGroups()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"success": false, "message": err.Error()})
		return
	}
	groups = discoverStateMonitorModels(context.Background(), groups, options)
	responses, summary := buildStateMonitorHistory(groups, options)
	c.JSON(http.StatusOK, gin.H{"success": true, "data": gin.H{
		"enabled": true, "title": options.Title, "icon": options.Icon,
		"defaultLanguage": options.DefaultLanguage, "detectLanguageByIp": options.DetectByIP,
		"intervalMs": options.Interval.Milliseconds(), "hours": hours, "bucketMinutes": options.BucketMinutes,
		"bucketCount": options.MaxTimeline,
		"groups":      responses, "summary": summary,
	}})
}
