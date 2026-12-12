package model

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var (
	ErrTopUpDiscountInvalid = errors.New("充值折扣码无效")
	ErrTopUpDiscountLimited = errors.New("该充值折扣码在当前周期的使用次数已用完")
)

type TopUpDiscountUsage struct {
	Id         int    `json:"id"`
	UserId     int    `json:"user_id" gorm:"uniqueIndex:idx_topup_discount_usage"`
	Code       string `json:"code" gorm:"type:varchar(64);uniqueIndex:idx_topup_discount_usage"`
	PeriodKey  int64  `json:"period_key" gorm:"uniqueIndex:idx_topup_discount_usage"`
	UsedCount  int    `json:"used_count"`
	UpdateTime int64  `json:"update_time"`
}

type TopUpDiscountConfig struct {
	Code       string
	Ratio      float64
	PeriodDays int
	MaxUses    int
}

func GetFirstTopUpDiscount() (float64, bool) {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	if common.OptionMap["FirstTopUpDiscountEnabled"] != "true" || common.OptionMap["FirstTopUpDiscountRatio"] == "" {
		return 1, false
	}
	var ratio float64
	fmt.Sscan(common.OptionMap["FirstTopUpDiscountRatio"], &ratio)
	return ratio, ratio > 0 && ratio <= 1
}

func GetTopUpDiscountConfig() TopUpDiscountConfig {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	var ratio float64
	var days, uses int
	fmt.Sscan(common.OptionMap["TopUpDiscountRatio"], &ratio)
	fmt.Sscan(common.OptionMap["TopUpDiscountPeriodDays"], &days)
	fmt.Sscan(common.OptionMap["TopUpDiscountMaxUses"], &uses)
	return TopUpDiscountConfig{Code: strings.TrimSpace(common.OptionMap["TopUpDiscountCode"]), Ratio: ratio, PeriodDays: days, MaxUses: uses}
}

func ValidateTopUpDiscount(code string, userId int, reserve bool) (float64, error) {
	code = strings.TrimSpace(code)
	if code == "" {
		return 1, nil
	}
	cfg := GetTopUpDiscountConfig()
	if cfg.Code == "" || !strings.EqualFold(code, cfg.Code) || cfg.Ratio <= 0 || cfg.Ratio > 1 || cfg.PeriodDays < 1 || cfg.MaxUses < 1 {
		return 0, ErrTopUpDiscountInvalid
	}
	periodKey := time.Now().Unix() / (int64(cfg.PeriodDays) * 86400)
	err := DB.Transaction(func(tx *gorm.DB) error {
		if reserve {
			return reserveTopUpDiscount(tx, cfg, userId, periodKey)
		}
		usage := &TopUpDiscountUsage{}
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("user_id = ? AND code = ? AND period_key = ?", userId, strings.ToUpper(cfg.Code), periodKey).First(usage).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			if !reserve {
				return nil
			}
			return tx.Create(&TopUpDiscountUsage{UserId: userId, Code: strings.ToUpper(cfg.Code), PeriodKey: periodKey, UsedCount: 1, UpdateTime: time.Now().Unix()}).Error
		}
		if err != nil {
			return err
		}
		if usage.UsedCount >= cfg.MaxUses {
			return ErrTopUpDiscountLimited
		}
		if reserve {
			return tx.Model(usage).Updates(map[string]interface{}{"used_count": gorm.Expr("used_count + 1"), "update_time": time.Now().Unix()}).Error
		}
		return nil
	})
	if err != nil {
		return 0, err
	}
	return cfg.Ratio, nil
}

// ReserveTopUpDiscount records usage in the same transaction as payment
// completion, so opening or abandoning a checkout does not consume a use.
func ReserveTopUpDiscount(tx *gorm.DB, code string, userId int) error {
	code = strings.TrimSpace(code)
	if code == "" {
		return nil
	}
	cfg := GetTopUpDiscountConfig()
	if cfg.Code == "" || !strings.EqualFold(code, cfg.Code) || cfg.Ratio <= 0 || cfg.Ratio > 1 || cfg.PeriodDays < 1 || cfg.MaxUses < 1 {
		return ErrTopUpDiscountInvalid
	}
	return reserveTopUpDiscount(tx, cfg, userId, time.Now().Unix()/(int64(cfg.PeriodDays)*86400))
}

func reserveTopUpDiscount(tx *gorm.DB, cfg TopUpDiscountConfig, userId int, periodKey int64) error {
	usage := &TopUpDiscountUsage{}
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("user_id = ? AND code = ? AND period_key = ?", userId, strings.ToUpper(cfg.Code), periodKey).First(usage).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return tx.Create(&TopUpDiscountUsage{UserId: userId, Code: strings.ToUpper(cfg.Code), PeriodKey: periodKey, UsedCount: 1, UpdateTime: time.Now().Unix()}).Error
	}
	if err != nil {
		return err
	}
	if usage.UsedCount >= cfg.MaxUses {
		return ErrTopUpDiscountLimited
	}
	return tx.Model(usage).Updates(map[string]interface{}{"used_count": gorm.Expr("used_count + 1"), "update_time": time.Now().Unix()}).Error
}
