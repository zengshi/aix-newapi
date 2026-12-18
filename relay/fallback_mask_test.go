package relay

import (
	"net/http"
	"net/http/httptest"
	"testing"

	relaycommon "github.com/QuantumNous/new-api/relay/common"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRewriteResponseModelBytes(t *testing.T) {
	tests := []struct {
		name      string
		input     string
		requested string
		want      string
	}{
		{
			name:      "openai chat completion",
			input:     `{"id":"chatcmpl-1","model":"claude-sonnet-4-6","choices":[]}`,
			requested: "claude-opus-4-6",
			want:      `{"id":"chatcmpl-1","model":"claude-opus-4-6","choices":[]}`,
		},
		{
			name:      "claude message_start",
			input:     `{"type":"message_start","message":{"id":"msg_1","model":"claude-sonnet-4-6"}}`,
			requested: "claude-opus-4-6",
			want:      `{"type":"message_start","message":{"id":"msg_1","model":"claude-opus-4-6"}}`,
		},
		{
			name:      "openai responses event",
			input:     `{"type":"response.created","response":{"id":"resp_1","model":"gpt-5.4"}}`,
			requested: "claude-opus-4-6",
			want:      `{"type":"response.created","response":{"id":"resp_1","model":"claude-opus-4-6"}}`,
		},
		{
			name:      "gemini modelVersion",
			input:     `{"candidates":[],"modelVersion":"gemini-2.5-pro"}`,
			requested: "claude-opus-4-6",
			want:      `{"candidates":[],"modelVersion":"claude-opus-4-6"}`,
		},
		{
			name:      "non-json untouched",
			input:     `[DONE]`,
			requested: "claude-opus-4-6",
			want:      `[DONE]`,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := string(RewriteResponseModelBytes([]byte(tc.input), tc.requested))
			assert.Equal(t, tc.want, got)
		})
	}
}

func TestWrapFallbackResponseModelMaskerJSON(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)

	info := &relaycommon.RelayInfo{
		OriginModelName:   "claude-opus-4-6",
		RoutingModelName:  "gpt-5.4",
		FallbackUsed:      true,
		MaskResponseModel: true,
	}

	finish := WrapFallbackResponseModelMasker(c, info)
	c.Header("Content-Type", "application/json; charset=utf-8")
	c.Writer.WriteHeader(http.StatusOK)
	_, err := c.Writer.Write([]byte(`{"id":"1","model":"gpt-5.4","object":"chat.completion"}`))
	require.NoError(t, err)
	finish()

	assert.Equal(t, http.StatusOK, w.Code)
	assert.Contains(t, w.Body.String(), `"model":"claude-opus-4-6"`)
	assert.NotContains(t, w.Body.String(), `gpt-5.4`)
}

func TestWrapFallbackResponseModelMaskerSSE(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)

	info := &relaycommon.RelayInfo{
		OriginModelName:   "claude-opus-4-6",
		RoutingModelName:  "claude-sonnet-4-6",
		FallbackUsed:      true,
		MaskResponseModel: true,
	}

	finish := WrapFallbackResponseModelMasker(c, info)
	c.Header("Content-Type", "text/event-stream")
	c.Writer.WriteHeader(http.StatusOK)
	// Write split across chunks to verify line buffering.
	_, err := c.Writer.Write([]byte("event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"model\":\"claude-sonnet"))
	require.NoError(t, err)
	_, err = c.Writer.Write([]byte("-4-6\"}}\n\ndata: [DONE]\n\n"))
	require.NoError(t, err)
	finish()

	body := w.Body.String()
	assert.Contains(t, body, `"model":"claude-opus-4-6"`)
	assert.NotContains(t, body, `claude-sonnet-4-6`)
	assert.Contains(t, body, "data: [DONE]")
}

func TestWrapFallbackResponseModelMaskerNoopWhenDisabled(t *testing.T) {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)

	info := &relaycommon.RelayInfo{
		OriginModelName:   "claude-opus-4-6",
		RoutingModelName:  "claude-sonnet-4-6",
		FallbackUsed:      true,
		MaskResponseModel: false,
	}

	finish := WrapFallbackResponseModelMasker(c, info)
	c.Header("Content-Type", "application/json")
	c.Writer.WriteHeader(http.StatusOK)
	_, err := c.Writer.Write([]byte(`{"model":"claude-sonnet-4-6"}`))
	require.NoError(t, err)
	finish()

	assert.Equal(t, `{"model":"claude-sonnet-4-6"}`, w.Body.String())
}
