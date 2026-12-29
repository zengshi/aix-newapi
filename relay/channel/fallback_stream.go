package channel

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

type fallbackStreamBody struct {
	io.Reader
	body   io.ReadCloser
	cancel context.CancelFunc
}

func (b *fallbackStreamBody) Close() error {
	b.cancel()
	return b.body.Close()
}

// doFallbackStreamRequest holds stream startup until its first output event.
// The deadline belongs to this upstream attempt, so a timeout leaves the client
// request usable by the next target. Once data arrives, generation can continue
// beyond the startup deadline. Buffered bytes are replayed unchanged.
func doFallbackStreamRequest(c *gin.Context, client *http.Client, req *http.Request, info *relaycommon.RelayInfo) (*http.Response, error) {
	plan := service.GetModelFallbackPlan(c)
	if !info.IsStream || plan == nil {
		return client.Do(req)
	}
	timeout := time.Duration(plan.ActiveTarget().TTFTTimeoutMs) * time.Millisecond
	ctx, cancel := context.WithCancel(c.Request.Context())
	var timer *time.Timer
	if timeout > 0 {
		timer = time.AfterFunc(timeout, cancel)
	}
	resp, err := client.Do(req.Clone(ctx))
	if err != nil {
		expired := timer != nil && !timer.Stop()
		cancel()
		if expired && c.Request.Context().Err() == nil {
			return nil, fmt.Errorf("fallback stream startup exceeded %s: %w", timeout, context.DeadlineExceeded)
		}
		return nil, err
	}

	var prefix bytes.Buffer
	var reader io.Reader = resp.Body
	var idleTimer *time.Timer
	if resp.StatusCode >= 200 && resp.StatusCode < 300 && strings.HasPrefix(strings.ToLower(resp.Header.Get("Content-Type")), "text/event-stream") {
		// Startup buffering runs before the normal stream scanner. Preserve its
		// read-idle deadline even on targets without an explicit TTFT limit.
		idleTimeout := time.Duration(constant.StreamingTimeout) * time.Second
		if idleTimeout > 0 {
			idleTimer = time.AfterFunc(idleTimeout, cancel)
		}
		// Bound comment-only or oversized startup streams. Keep any read-ahead
		// in the replay chain, including the remaining body after the limit.
		const maxStartupBytes = 4 << 20
		limited := &io.LimitedReader{R: resp.Body, N: maxStartupBytes + 1}
		buffered := bufio.NewReader(limited)
		reader = io.MultiReader(buffered, resp.Body)
		var eventData strings.Builder
		for {
			line, readErr := buffered.ReadString('\n')
			if idleTimer != nil && len(line) > 0 {
				idleTimer.Reset(idleTimeout)
			}
			prefix.WriteString(line)
			if prefix.Len() > maxStartupBytes {
				err = errors.New("fallback stream startup exceeded buffer limit")
				break
			}
			if data, ok := strings.CutPrefix(line, "data:"); ok {
				eventData.WriteString(strings.TrimSuffix(strings.TrimSuffix(strings.TrimPrefix(data, " "), "\n"), "\r"))
				eventData.WriteByte('\n')
			}
			if (strings.TrimSpace(line) == "" || readErr != nil) && eventData.Len() > 0 {
				data := strings.TrimSpace(eventData.String())
				eventData.Reset()
				if data != "" {
					ready, eventErr := fallbackStreamStartupEvent(data)
					if eventErr != nil || ready {
						err = eventErr
						break
					}
				}
			}
			if readErr != nil {
				err = readErr
				if errors.Is(err, io.EOF) {
					err = io.ErrUnexpectedEOF
				}
				break
			}
		}
	}
	idleExpired := idleTimer != nil && !idleTimer.Stop()
	ttftExpired := timer != nil && !timer.Stop()
	if c.Request.Context().Err() == nil && (idleExpired || ttftExpired || ctx.Err() != nil) {
		err = fmt.Errorf("fallback stream startup timed out: %w", context.DeadlineExceeded)
	}
	if err != nil {
		cancel()
		_ = resp.Body.Close()
		return nil, err
	}
	resp.Body = &fallbackStreamBody{Reader: io.MultiReader(bytes.NewReader(prefix.Bytes()), reader), body: resp.Body, cancel: cancel}
	return resp, nil
}

// fallbackStreamStartupEvent distinguishes output from OpenAI chat/Responses
// startup metadata. Unknown event shapes pass through to the normal adaptor.
func fallbackStreamStartupEvent(data string) (bool, error) {
	var event struct {
		Type    string             `json:"type"`
		Error   *types.OpenAIError `json:"error"`
		Usage   any                `json:"usage"`
		Delta   any                `json:"delta"`
		Choices []struct {
			Delta        map[string]any `json:"delta"`
			Text         string         `json:"text"`
			FinishReason *string        `json:"finish_reason"`
			LogProbs     any            `json:"logprobs"`
		} `json:"choices"`
		Response *struct {
			Error  *types.OpenAIError `json:"error"`
			Output []any              `json:"output"`
			Status string             `json:"status"`
		} `json:"response"`
		Item *struct {
			Type    string `json:"type"`
			Role    string `json:"role"`
			Content []any  `json:"content"`
		} `json:"item"`
		Part *struct {
			Type        string `json:"type"`
			Text        string `json:"text"`
			Annotations []any  `json:"annotations"`
		} `json:"part"`
	}
	if err := common.UnmarshalJsonStr(data, &event); err != nil {
		return true, nil
	}
	streamError := event.Error
	if streamError == nil && event.Response != nil {
		streamError = event.Response.Error
	}
	if streamError != nil {
		return false, types.NewErrorWithStatusCode(errors.New(streamError.Message), types.ErrorCodeBadResponse, http.StatusBadGateway)
	}
	if event.Usage != nil || event.Delta != nil {
		return true, nil
	}
	if event.Choices != nil {
		for _, choice := range event.Choices {
			if choice.FinishReason != nil || choice.LogProbs != nil || choice.Text != "" {
				return true, nil
			}
			for key, value := range choice.Delta {
				if key == "role" && value == "assistant" {
					continue
				}
				switch v := value.(type) {
				case nil:
					continue
				case string:
					if v == "" {
						continue
					}
				case []any:
					if len(v) == 0 {
						continue
					}
				case map[string]any:
					if len(v) == 0 {
						continue
					}
				}
				return true, nil
			}
		}
		return false, nil
	}
	if event.Response != nil && (len(event.Response.Output) > 0 || (event.Response.Status != "" && event.Response.Status != "queued" && event.Response.Status != "in_progress")) {
		return true, nil
	}
	switch event.Type {
	case "response.created", "response.in_progress", "response.queued", "ping":
		return false, nil
	case "response.output_item.added":
		return event.Item == nil || event.Item.Type != "message" || event.Item.Role != "assistant" || len(event.Item.Content) > 0, nil
	case "response.content_part.added":
		return event.Part == nil || event.Part.Type != "output_text" || event.Part.Text != "" || len(event.Part.Annotations) > 0, nil
	default:
		return true, nil
	}
}
