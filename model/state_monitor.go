package model

import "time"

type StateMonitorGroup struct {
	ID        uint                `gorm:"primaryKey" json:"id"`
	Name      string              `json:"name"`
	BaseURL   string              `json:"base_url"`
	APIKey    string              `json:"api_key"`
	SortOrder int                 `json:"sort_order"`
	Enabled   bool                `gorm:"not null;default:true" json:"enabled"`
	Models    []StateMonitorModel `gorm:"foreignKey:GroupID;constraint:OnDelete:CASCADE" json:"models,omitempty"`
	CreatedAt time.Time           `json:"created_at"`
	UpdatedAt time.Time           `json:"updated_at"`
}

type StateMonitorModel struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	GroupID   uint      `gorm:"index" json:"group_id"`
	Name      string    `json:"name"`
	SortOrder int       `json:"sort_order"`
	Enabled   bool      `gorm:"not null;default:true" json:"enabled"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type StateMonitorCheck struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	GroupID    uint      `gorm:"index" json:"group_id"`
	Model      string    `gorm:"index" json:"model"`
	Status     string    `json:"status"`
	LatencyMs  int64     `json:"latency_ms"`
	StatusCode int       `json:"status_code"`
	Error      string    `json:"error,omitempty"`
	CheckedAt  time.Time `gorm:"index" json:"checked_at"`
}
