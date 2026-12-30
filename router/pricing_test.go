package router

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNativePricingRequiresActiveAdministrator(t *testing.T) {
	previousDB, previousLogDB := model.DB, model.LOG_DB
	t.Cleanup(func() { model.DB, model.LOG_DB = previousDB, previousLogDB })
	setupRelayRouterTestDB(t)
	require.NoError(t, model.DB.AutoMigrate(&model.Channel{}, &model.Model{}, &model.Vendor{}, &model.UserSession{}, &model.AuditLog{}, &model.Option{}))
	engine := gin.New()
	SetApiRouter(engine)
	for _, tc := range []struct {
		name  string
		role  int
		state string
		want  int
	}{
		{"anonymous", 0, "", http.StatusUnauthorized},
		{"ordinary-user", common.RoleCommonUser, "", http.StatusForbidden},
		{"administrator", common.RoleAdminUser, "", http.StatusOK},
		{"super-administrator", common.RoleRootUser, "", http.StatusOK},
		{"revoked-administrator", common.RoleAdminUser, "revoked", http.StatusUnauthorized},
		{"expired-administrator", common.RoleAdminUser, "expired", http.StatusUnauthorized},
		{"disabled-administrator", common.RoleAdminUser, "disabled", http.StatusUnauthorized},
	} {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/api/pricing/admin", nil)
			if tc.role > 0 {
				user := model.User{Username: tc.name, Password: "fixture-only", Role: tc.role, Status: common.UserStatusEnabled, Group: "default", AuthVersion: 1, AffCode: tc.name}
				require.NoError(t, model.DB.Create(&user).Error)
				bundle, err := service.CreateLoginSession(user.Id, "password", "127.0.0.1", "pricing-test")
				require.NoError(t, err)
				request.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
				switch tc.state {
				case "revoked":
					_, err := model.RevokeUserSession(user.Id, bundle.Session.SID, "test")
					require.NoError(t, err)
				case "expired":
					require.NoError(t, model.DB.Model(&model.UserSession{}).Where("sid = ?", bundle.Session.SID).Update("expires_at", time.Now().Unix()-1).Error)
				case "disabled":
					require.NoError(t, model.DB.Model(&user).Update("status", common.UserStatusDisabled).Error)
				}
			}
			response := httptest.NewRecorder()
			engine.ServeHTTP(response, request)
			require.Equal(t, tc.want, response.Code, response.Body.String())
			assert.Contains(t, response.Header().Get("Cache-Control"), "no-store")
			if tc.want == http.StatusOK {
				var body struct {
					Success      bool
					QuotaPerUnit float64 `json:"quota_per_unit"`
				}
				require.NoError(t, common.Unmarshal(response.Body.Bytes(), &body))
				assert.True(t, body.Success)
				assert.Equal(t, common.QuotaPerUnit, body.QuotaPerUnit)
			}
		})
	}
}
