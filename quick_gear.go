package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

// A single local window owns the optional shortcut. The HTTP request is its
// lifetime, not a subscription to clipboard changes. Only a manual shortcut
// can supply an item. No item or assessment goes into a profile or log.
type quickGearService struct {
	start   func(string, func(string)) (func(), error)
	show    func(string, string, string, string)
	mu      sync.Mutex
	active  bool
	pending string
	expires time.Time
}

var (
	gearClassLine  = regexp.MustCompile(`(?i)^(?:아이템\s*(?:종류|유형|분류|클래스)|item class)\s*:\s*[^:\r\n]{1,48}$`)
	gearRarityLine = regexp.MustCompile(`(?i)^(?:(?:아이템\s*)?희귀도|등급|rarity)\s*:\s*(?:일반|마법|희귀|고유|normal|magic|rare|unique)$`)
)

// Reject unrelated clipboard contents before forwarding to the local window.
// The same format and catalog checks are applied again by the evaluator.
func quickGearText(raw string) string {
	if len(raw) > 48000 || !utf8.ValidString(raw) || utf8.RuneCountInString(raw) > 12000 {
		return ""
	}
	s := strings.TrimSpace(strings.TrimPrefix(strings.ReplaceAll(raw, "\r\n", "\n"), "\ufeff"))
	if strings.IndexFunc(s, func(r rune) bool {
		return r != '\n' && r != '\t' && (unicode.IsControl(r) || unicode.Is(unicode.Cf, r))
	}) >= 0 {
		return ""
	}
	lines := strings.Split(s, "\n")
	if len(lines) < 5 || !gearClassLine.MatchString(strings.TrimSpace(lines[0])) || !gearRarityLine.MatchString(strings.TrimSpace(lines[1])) {
		return ""
	}
	if strings.TrimSpace(lines[2]) == "" || len(lines[2]) > 360 || strings.HasPrefix(lines[2], "--") {
		return ""
	}
	for i := 3; i <= 5 && i < len(lines)-1; i++ {
		if strings.TrimSpace(lines[i]) == "--------" {
			return s
		}
	}
	return ""
}

type quickGearEvent struct {
	ID   string `json:"id"`
	Text string `json:"text"`
}
type quickGearResult struct {
	Language string `json:"language,omitempty"`
	ID       string `json:"id"`
	Title    string `json:"title"`
	Body     string `json:"body"`
	Tone     string `json:"tone"`
}

func (q *quickGearService) serve(ctx context.Context, mux *http.ServeMux) {
	mux.HandleFunc("POST /api/quick-gear/start", func(w http.ResponseWriter, r *http.Request) {
		var request struct {
			Enable bool   `json:"enable"`
			Key    string `json:"key"`
		}
		if !readJSON(w, r, &request) {
			return
		}
		if !request.Enable || (request.Key != "combo" && request.Key != "F9" && request.Key != "F10") {
			http.Error(w, "단축키 사용 동의가 필요합니다.", 400)
			return
		}
		q.mu.Lock()
		if q.active {
			q.mu.Unlock()
			http.Error(w, "다른 창에서 단축키를 사용 중입니다.", 409)
			return
		}
		q.active = true
		q.mu.Unlock()
		defer func() {
			q.mu.Lock()
			q.active = false
			q.pending = ""
			q.mu.Unlock()
		}()
		items := make(chan string, 1)
		stop, err := q.start(request.Key, func(text string) {
			select {
			case items <- quickGearText(text):
			default:
			}
		})
		if err != nil {
			http.Error(w, err.Error(), 503)
			return
		}
		defer stop()
		w.Header().Set("Content-Type", "application/x-ndjson; charset=utf-8")
		rc := http.NewResponseController(w)
		enc := json.NewEncoder(w)
		send := func(v any) bool {
			_ = rc.SetWriteDeadline(time.Now().Add(30 * time.Second))
			return enc.Encode(v) == nil && rc.Flush() == nil
		}
		if !send(struct {
			Ready bool `json:"ready"`
		}{true}) {
			return
		}
		// Only keep the local transport alive. No OS input or clipboard reads here.
		tick := time.NewTicker(15 * time.Second)
		defer tick.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-r.Context().Done():
				return
			case <-tick.C:
				if !send(struct{}{}) {
					return
				}
			case text := <-items:
				id := rand.Text()
				q.mu.Lock()
				q.pending = id
				q.expires = time.Now().Add(8 * time.Second)
				q.mu.Unlock()
				if !send(quickGearEvent{ID: id, Text: text}) {
					return
				}
			}
		}
	})
	mux.HandleFunc("POST /api/quick-gear/result", func(w http.ResponseWriter, r *http.Request) {
		var v quickGearResult
		if !readJSON(w, r, &v) {
			return
		}
		safe := func(s string) bool {
			return strings.IndexFunc(s, func(r rune) bool { return r != '\n' && (unicode.IsControl(r) || unicode.Is(unicode.Cf, r)) }) < 0
		}
		if !validLanguage(v.Language) || v.Title == "" || v.Body == "" || strings.Contains(v.Title, "\n") || !safe(v.Title) || !safe(v.Body) ||
			utf8.RuneCountInString(v.Title) > 100 || utf8.RuneCountInString(v.Body) > 500 || strings.Count(v.Body, "\n") > 5 ||
			(v.Tone != "good" && v.Tone != "warn" && v.Tone != "neutral") {
			http.Error(w, "표시 형식 오류", 400)
			return
		}
		q.mu.Lock()
		ok := q.active && q.pending != "" && q.pending == v.ID && time.Now().Before(q.expires)
		if ok {
			q.pending = ""
		}
		q.mu.Unlock()
		if !ok {
			http.Error(w, "만료된 결과입니다.", 409)
			return
		}
		heading := supportedLanguages[v.Language].QuickHeading
		if heading == "" {
			heading = supportedLanguages["ko"].QuickHeading
		}
		q.show(v.Title, v.Body, v.Tone, heading)
		w.WriteHeader(http.StatusNoContent)
	})
}
