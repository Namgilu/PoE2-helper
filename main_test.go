package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
)

func TestLocalApp(t *testing.T) {
	const host = "127.0.0.1:12345"
	const origin = "http://" + host
	const token = "test-session"
	path := filepath.Join(t.TempDir(), "profile.json")
	h := app(host, token, path, new(atomic.Int64), func() {}, newUpdater(t.Context(), path))
	call := func(method, url, body, key, from string, status int) string {
		t.Helper()
		r := httptest.NewRequest(method, url, strings.NewReader(body))
		r.Header.Set("Origin", from)
		r.Header.Set("X-Local-Session", key)
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s gave %d, want %d", url, w.Code, status)
		}
		return w.Body.String()
	}
	if !strings.Contains(call("GET", origin+"/", "", "", "", 200), token) {
		t.Fatal("missing session")
	}
	call("GET", "http://localhost:12345/", "", "", "", 403)
	call("GET", origin+"/api/profile", "", "", "", 403)
	call("POST", origin+"/api/quit", "{}", token, "https://example.org", 403)
	call("POST", origin+"/api/ask", "{}", "wrong", origin, 403)
	call("POST", origin+"/api/profile", `{"role":"Witch","skill":"Spark","key":"should-never-be-saved"}`, token, origin, 400)
	call("POST", origin+"/api/profile", `{"role":"Witch","skill":"Spark","language":"../wrong"}`, token, origin, 400)
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Fatal("unexpected file")
	}
	call("POST", origin+"/api/profile", `{"role":"Warrior","skill":"Boneshatter","lockedUnique":"Practice_Amulet","finderTags":["bleed","physical"]}`, token, origin, 204)
	saved := call("GET", origin+"/api/profile", "", token, origin, 200)
	if !strings.Contains(saved, `"lockedUnique":"Practice_Amulet"`) || !strings.Contains(saved, `"finderTags":["bleed","physical"]`) {
		t.Fatal("missing build finder preferences")
	}
	for _, invalid := range []string{`"lockedUnique":"../bad"`, `"lockedUnique":"constructor"`, `"finderTags":["bleed","bleed"]`, `"finderTags":["<script>"]`, `"finderTags":[""]`} {
		call("POST", origin+"/api/profile", `{`+invalid+`}`, token, origin, 400)
	}
	if got := call("GET", origin+"/api/profile", "", token, origin, 200); got != saved {
		t.Fatal("rejected search overwrote profile")
	}
	call("POST", origin+"/api/profile", `{"role":"Witch","skill":"Spark","language":"en","done":["Spark:0"],"saved":["Ice-Tipped_Arrows"]}`, token, origin, 204)
	body := call("GET", origin+"/api/profile", "", token, origin, 200)
	if !strings.Contains(body, `"language":"en"`) || !strings.Contains(body, "Spark:0") || strings.Contains(body, "key") || strings.Contains(body, "savedUniques") {
		t.Fatal(body)
	}
	profile := Profile{Role: "Witch", Skill: "Spark", Saved: []string{"Ice-Tipped_Arrows"}}
	for _, item := range original(t).Items {
		if item.Type != "" {
			profile.SavedUniques = append(profile.SavedUniques, item.ID)
		}
	}
	raw, err := json.Marshal(profile)
	if err != nil || len(profile.SavedUniques) == 0 {
		t.Fatal("missing unique items", err)
	}
	call("POST", origin+"/api/profile", string(raw), token, origin, 204)
	for _, bad := range []string{`["../Quill_Rain"]`, `["Quill_Rain","Quill_Rain"]`, `[{"text":"item description"}]`} {
		call("POST", origin+"/api/profile", `{"role":"Witch","skill":"Spark","savedUniques":`+bad+`}`, token, origin, 400)
	}
	body = call("GET", origin+"/api/profile", "", token, origin, 200)
	var restored Profile
	if err := json.Unmarshal([]byte(body), &restored); err != nil || !slices.Equal(restored.SavedUniques, profile.SavedUniques) || !slices.Equal(restored.Saved, profile.Saved) {
		t.Fatal("unique or skill favourites lost", err)
	}
	call("POST", origin+"/api/profile", `{"role":"Witch","skill":"Spark"}`, token, origin, 204)
	if strings.Contains(call("GET", origin+"/api/profile", "", token, origin, 200), "savedUniques") {
		t.Fatal("unique favourites were not cleared")
	}
	call("POST", origin+"/api/profile", `{"role":"Ranger","skill":"Spiral_Volley","build":{"branch":"Ranger1","focus":"boss","spirit":60,"supportIds":[],"spiritIds":["Wind_Dancer"],"spiritSupports":{"Wind_Dancer":["Blind_I"]}}}`, token, origin, 204)
	body = call("GET", origin+"/api/profile", "", token, origin, 200)
	for _, field := range []string{`"supportIds":[]`, `"Wind_Dancer":["Blind_I"]`, `"focus":"boss"`} {
		if !strings.Contains(body, field) {
			t.Fatal(body)
		}
	}
	for _, bad := range []string{`"slots":6`, `"ascPoints":9`, `"reserved":-1`, `"supportIds":["a/b"]`, `"focus":"unknown"`, `"key":"not allowed"`, `"itemText":"not saved"`} {
		call("POST", origin+"/api/profile", `{"role":"Ranger","skill":"Spiral_Volley","build":{`+bad+`}}`, token, origin, 400)
	}
	if got := call("GET", origin+"/api/profile", "", token, origin, 200); got != body {
		t.Fatal("invalid save replaced current settings")
	}
	for _, url := range []string{"locales/index.json", "locales/en/index.js", "locale.js", "i18n.js", "i18n.css", "app.js", "build-guide.js", "dps.js", "dps-ui.js", "dps.css", "volley-sheet.js", "volley-sheet.css", "synergy.js", "dps-mods.js", "charge-mods.js", "damage-data.js", "build-guide.css", "gear-ui.js", "quick-assess.js", "quick-gear.js", "quick-gear.css", "gear-plan.js", "gear-plan.css", "gem-planner.js", "skill-rules.js", "volley.js", "gem-ai.js", "gem-ai.css", "guide.js", "tree.js", "app.css", "mark.svg", "dropdown.svg", "atlas.png", "data/catalog.json"} {
		if call("GET", origin+"/"+url, "", "", "", 200) == "" {
			t.Fatal(url)
		}
	}
}

func TestProfileUniqueIDs(t *testing.T) {
	p := Profile{Role: "Ranger", Skill: "Spiral_Volley"}
	for _, invalid := range []string{"", "two words", "a%2Fb", "constructor", "prototype", "toString", "__proto__", strings.Repeat("x", 100)} {
		p.SavedUniques = []string{invalid}
		if p.valid() {
			t.Errorf("accepted invalid unique ID %q", invalid)
		}
	}
	p.SavedUniques = make([]string, 1000)
	for i := range p.SavedUniques {
		p.SavedUniques[i] = "Past_Item_" + strconv.Itoa(i)
	}
	if !p.valid() {
		t.Fatal("saved IDs from another patch should remain valid")
	}
	p.SavedUniques = append(p.SavedUniques, "Quill_Rain")
	if p.valid() {
		t.Fatal("accepted too many saved uniques")
	}
}

func TestProviders(t *testing.T) {
	responses := map[string]string{
		"openai": `{"output":[{"type":"reasoning"},{"content":[{"type":"output_text","text":"답변"}]}]}`,
		"claude": `{"content":[{"type":"thinking","text":"skip"},{"type":"text","text":"답변"}]}`,
		"gemini": `{"choices":[{"message":{"content":"답변"}}]}`,
		"ollama": `{"message":{"content":"답변"}}`,
	}
	for provider, sample := range responses {
		t.Run(provider, func(t *testing.T) {
			q := question{Provider: provider, Key: "secret", Question: "어떻게?", Model: "example", Guide: "번개 화살"}
			req, err := requestFor(context.Background(), q)
			if err != nil {
				t.Fatal(err)
			}
			body, _ := io.ReadAll(req.Body)
			if strings.Contains(string(body), "secret") || !strings.Contains(string(body), "번개 화살") || !json.Valid(body) {
				t.Fatal("body")
			}
			if provider == "ollama" {
				if req.URL.Hostname() != "127.0.0.1" || req.Header.Get("Authorization") != "" || req.Header.Get("x-api-key") != "" {
					t.Fatal("local endpoint")
				}
			} else if req.URL.Scheme != "https" {
				t.Fatal("require https")
			} else if provider == "claude" {
				if req.Header.Get("x-api-key") != q.Key || req.Header.Get("anthropic-version") == "" {
					t.Fatal("auth")
				}
			} else if req.Header.Get("Authorization") != "Bearer secret" {
				t.Fatal("auth")
			}
			if answer(provider, strings.NewReader(sample)) != "답변" {
				t.Fatal("response")
			}
			if answer(provider, strings.NewReader("{}")) != "" {
				t.Fatal("empty response")
			}
		})
	}
	for _, bad := range []question{
		{Provider: "other", Key: "key", Question: "test", Model: "m"},
		{Provider: "openai", Question: "test", Model: "m"},
		{Provider: "ollama", Question: strings.Repeat("a", 4000), Model: "m"},
	} {
		if _, err := requestFor(context.Background(), bad); err == nil {
			t.Fatal("invalid request accepted")
		}
	}
}
