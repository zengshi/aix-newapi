package relay

import (
	"bytes"
	"net/http"
	"strconv"
	"strings"

	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/types"

	"github.com/gin-gonic/gin"
	"github.com/tidwall/gjson"
	"github.com/tidwall/sjson"
)

var maskedModelJSONPaths = []string{
	"model",
	"message.model",
	"response.model",
	"modelVersion",
}

// RewriteResponseModelBytes rewrites known model declaration fields in a JSON
// payload to requestedModel when they exist as strings and differ. Non-JSON
// payloads or payloads without model fields are returned unchanged.
func RewriteResponseModelBytes(payload []byte, requestedModel string) []byte {
	trimmed := bytes.TrimSpace(payload)
	if requestedModel == "" || len(trimmed) < 2 || trimmed[0] != '{' {
		return payload
	}
	out := payload
	changed := false
	for _, fieldPath := range maskedModelJSONPaths {
		res := gjson.GetBytes(out, fieldPath)
		if !res.Exists() || res.Type != gjson.String || res.Str == requestedModel {
			continue
		}
		updated, err := sjson.SetBytes(out, fieldPath, requestedModel)
		if err == nil {
			out = updated
			changed = true
		}
	}
	if !changed {
		return payload
	}
	return out
}

type fallbackMaskMode int

const (
	fallbackMaskPending fallbackMaskMode = iota
	fallbackMaskPassthrough
	fallbackMaskSSE
	fallbackMaskJSON
)

type fallbackModelMaskWriter struct {
	gin.ResponseWriter
	requestedModel string
	mode           fallbackMaskMode
	statusCode     int
	wroteHeader    bool
	jsonBuf        bytes.Buffer
	ssePending     bytes.Buffer
	flushed        bool
}

// WrapFallbackResponseModelMasker installs a transparent ResponseWriter wrapper
// during a hidden fallback attempt so downstream clients continue receiving
// requestedModel in both non-streaming JSON and SSE stream events.
func WrapFallbackResponseModelMasker(c *gin.Context, info *relaycommon.RelayInfo) func() {
	if c == nil || info == nil || !info.FallbackUsed || !info.MaskResponseModel {
		return func() {}
	}
	if info.OriginModelName == "" || info.RelayFormat == types.RelayFormatOpenAIRealtime {
		return func() {}
	}
	orig := c.Writer
	w := &fallbackModelMaskWriter{
		ResponseWriter: orig,
		requestedModel: info.OriginModelName,
		statusCode:     http.StatusOK,
	}
	c.Writer = w
	return func() {
		w.finish()
		c.Writer = orig
	}
}

func (w *fallbackModelMaskWriter) decideMode() {
	if w.mode != fallbackMaskPending {
		return
	}
	if w.statusCode >= http.StatusBadRequest {
		w.mode = fallbackMaskPassthrough
		return
	}
	ct := strings.ToLower(w.Header().Get("Content-Type"))
	switch {
	case strings.Contains(ct, "text/event-stream"):
		w.mode = fallbackMaskSSE
		w.Header().Del("Content-Length")
	case strings.Contains(ct, "application/json") || strings.Contains(ct, "+json"):
		w.mode = fallbackMaskJSON
		w.Header().Del("Content-Length")
	default:
		w.mode = fallbackMaskPassthrough
	}
}

func (w *fallbackModelMaskWriter) WriteHeader(code int) {
	w.statusCode = code
	w.wroteHeader = true
	w.decideMode()
	if w.mode == fallbackMaskJSON {
		return
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *fallbackModelMaskWriter) WriteHeaderNow() {
	if !w.wroteHeader {
		w.WriteHeader(w.statusCode)
		return
	}
	if w.mode != fallbackMaskJSON {
		w.ResponseWriter.WriteHeaderNow()
	}
}

func (w *fallbackModelMaskWriter) Status() int {
	if w.wroteHeader {
		return w.statusCode
	}
	return w.ResponseWriter.Status()
}

func (w *fallbackModelMaskWriter) Written() bool {
	if w.mode == fallbackMaskJSON && w.jsonBuf.Len() > 0 {
		return true
	}
	return w.ResponseWriter.Written()
}

func (w *fallbackModelMaskWriter) WriteString(s string) (int, error) {
	return w.Write([]byte(s))
}

func (w *fallbackModelMaskWriter) Write(p []byte) (int, error) {
	if !w.wroteHeader {
		w.WriteHeader(http.StatusOK)
	}
	switch w.mode {
	case fallbackMaskJSON:
		return w.jsonBuf.Write(p)
	case fallbackMaskSSE:
		return w.writeSSE(p)
	default:
		return w.ResponseWriter.Write(p)
	}
}

func (w *fallbackModelMaskWriter) writeSSE(p []byte) (int, error) {
	w.ssePending.Write(p)
	for {
		buf := w.ssePending.Bytes()
		nl := bytes.IndexByte(buf, '\n')
		if nl < 0 {
			break
		}
		line := make([]byte, nl+1)
		copy(line, buf[:nl+1])
		w.ssePending.Next(nl + 1)
		if _, err := w.ResponseWriter.Write(w.rewriteSSELine(line)); err != nil {
			return len(p), err
		}
	}
	return len(p), nil
}

func (w *fallbackModelMaskWriter) rewriteSSELine(line []byte) []byte {
	trimmedRight := bytes.TrimRight(line, "\r\n")
	ending := line[len(trimmedRight):]
	prefix := []byte("data:")
	if !bytes.HasPrefix(trimmedRight, prefix) {
		return line
	}
	afterPrefix := trimmedRight[len(prefix):]
	leadingSpaces := len(afterPrefix) - len(bytes.TrimLeft(afterPrefix, " \t"))
	payload := afterPrefix[leadingSpaces:]
	if len(payload) == 0 || bytes.Equal(payload, []byte("[DONE]")) {
		return line
	}
	rewritten := RewriteResponseModelBytes(payload, w.requestedModel)
	if bytes.Equal(rewritten, payload) {
		return line
	}
	var out bytes.Buffer
	out.Grow(len(prefix) + leadingSpaces + len(rewritten) + len(ending))
	out.Write(prefix)
	out.Write(afterPrefix[:leadingSpaces])
	out.Write(rewritten)
	out.Write(ending)
	return out.Bytes()
}

func (w *fallbackModelMaskWriter) Flush() {
	if w.mode == fallbackMaskSSE && w.ssePending.Len() > 0 {
		// Keep partial lines buffered until newline; only flush already-written bytes.
	}
	if w.mode != fallbackMaskJSON {
		w.ResponseWriter.Flush()
	}
}

func (w *fallbackModelMaskWriter) finish() {
	if w.flushed {
		return
	}
	w.flushed = true
	switch w.mode {
	case fallbackMaskJSON:
		body := RewriteResponseModelBytes(w.jsonBuf.Bytes(), w.requestedModel)
		w.Header().Set("Content-Length", strconv.Itoa(len(body)))
		w.ResponseWriter.WriteHeader(w.statusCode)
		if len(body) > 0 {
			_, _ = w.ResponseWriter.Write(body)
		}
	case fallbackMaskSSE:
		if w.ssePending.Len() > 0 {
			_, _ = w.ResponseWriter.Write(w.rewriteSSELine(w.ssePending.Bytes()))
			w.ssePending.Reset()
		}
	}
}
