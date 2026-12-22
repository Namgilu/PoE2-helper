package main

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func newTestUpdater(t *testing.T) *updater {
	u := newUpdater(t.Context(), filepath.Join(t.TempDir(), "profile.json"))
	u.spacing = 0
	return u
}
func fakeReader(in inputs) sourceReader {
	return func(ctx context.Context, url string, limit int64) ([]byte, error) {
		var k string
		switch {
		case url == officialURL:
			k = "revision"
		case url == repoURL:
			k = "repoe"
		case strings.HasPrefix(url, repoURL):
			k = strings.TrimSuffix(strings.TrimPrefix(url, repoURL), ".min.json")
		case strings.HasPrefix(url, rawURL):
			k = "tree"
		case strings.HasPrefix(url, koreanURL):
			k = strings.TrimPrefix(url, koreanURL)
		}
		if len(in[k]) == 0 {
			return nil, errors.New("offline")
		}
		return in[k], nil
	}
}
func TestUpdateFromPublicIndexes(t *testing.T) {
	in := fixture(t)
	u := newTestUpdater(t)
	u.read = fakeReader(in)
	u.run(false)
	if u.status.Phase != "ready" || u.status.Full != 0 || u.status.Checked == 0 {
		t.Fatal(u.status.Message)
	}
	in["repoe"] = []byte("PoE2 version 1.0.0.5.4")
	in["Skill_Gems"] = []byte(strings.ReplaceAll(string(in["Skill_Gems"]), "번개로 충전된 화살을", "테스트용 변경 화살을"))
	u.run(false)
	if u.status.Phase != "ready" || u.status.Full == 0 || u.current.Meta.Build != "1.0.0.5.4" || u.status.Changes.Skills["Lightning_Arrow"] == "" {
		t.Fatal(u.status.Message)
	}
	for _, s := range u.current.Skills {
		if s.ID == "Lightning_Arrow" && !s.Unreviewed {
			t.Fatal("stale hand-written guide")
		}
	}
	restored := newUpdater(t.Context(), filepath.Join(filepath.Dir(u.dir), "profile.json"))
	if restored.current.Meta.Build != u.current.Meta.Build {
		t.Fatal("not persisted")
	}
	before := u.status.Digest
	in["repoe"] = []byte("PoE2 version 1.0.0.5.5")
	in["skills"] = []byte("not JSON")
	u.run(false)
	if u.status.Phase != "error" || before != digest(u.data) {
		t.Fatal("partial publish")
	}
	u.read = func(context.Context, string, int64) ([]byte, error) { return nil, retryAfter{12 * time.Hour} }
	u.run(false)
	if u.status.Next < time.Now().Add(11*time.Hour).Unix() || u.start(true) {
		t.Fatal("retry-after ignored")
	}
	restarted := newUpdater(t.Context(), filepath.Join(filepath.Dir(u.dir), "profile.json"))
	if restarted.start(true) || restarted.start(false) {
		t.Fatal("restart bypassed source request limit")
	}
}
func TestInvalidUpdates(t *testing.T) {
	original := original(t)
	if err := original.validate(original); err != nil {
		t.Fatal(err)
	}
	for _, mutate := range []func(*catalog){
		func(c *catalog) { c.Meta.Build = "0.1.2" },
		func(c *catalog) { delete(c.Ascendancies, "Ranger1"); c.Meta.Totals = c.counts() },
		func(c *catalog) {
			a := c.Ascendancies["Ranger1"]
			n := a.Nodes[a.Start]
			n.Out = append(n.Out, "999999")
			a.Nodes[a.Start] = n
		},
		func(c *catalog) { c.Meta.Revision = "bad" },
		func(c *catalog) { c.Skills[0].ID = "broken/slug" },
		func(c *catalog) { c.Supports[0].Color = "invalid" },
		func(c *catalog) { c.Skills[0].Supports = []string{"Missing"} },
		func(c *catalog) { delete(c.Nodes, c.Roles["Ranger"].Start); c.Meta.Totals = c.counts() },
		func(c *catalog) { c.Items = c.Items[:50]; c.Meta.Totals = c.counts() },
	} {
		u := newTestUpdater(t)
		mutate(u.current)
		if u.current.validate(original) == nil {
			t.Fatal("bad data accepted")
		}
	}
}
func TestOfflineFallbackAndAPI(t *testing.T) {
	u := newTestUpdater(t)
	u.read = func(context.Context, string, int64) ([]byte, error) { return nil, errors.New("no internet") }
	u.run(false)
	if u.status.Phase != "error" || u.start(false) {
		t.Fatal("failed check should wait")
	}
	mux := http.NewServeMux()
	u.serve(mux)
	call := func(method, path, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		return w
	}
	if w := call("POST", "/api/updates", `{"auto":false}`); w.Code != 202 || u.status.Auto {
		t.Fatal(w.Code)
	}
	if w := call("GET", "/data/catalog.json", ""); w.Header().Get("X-Catalog") != digest(w.Body.Bytes()) {
		t.Fatal("fallback data mismatch")
	}
	if w := call("POST", "/api/updates", `{"url":"https://example.org"}`); w.Code != 400 {
		t.Fatal("untrusted source")
	}
	if err := os.WriteFile(filepath.Join(u.dir, "catalog.json"), []byte("broken"), 0600); err != nil {
		t.Fatal(err)
	}
	restored := newUpdater(t.Context(), filepath.Join(filepath.Dir(u.dir), "profile.json"))
	if restored.status.Auto || restored.current != restored.base || restored.status.Phase != "error" {
		t.Fatal("recovery")
	}
}
func TestLiveUpdate(t *testing.T) {
	if os.Getenv("EXILE_LIVE_TEST") != "1" {
		t.Skip("opt-in public index check")
	}
	u := newTestUpdater(t)
	u.spacing = 1250 * time.Millisecond
	u.run(true)
	if u.status.Phase != "ready" {
		t.Fatal(u.status.Message)
	}
	t.Log(u.current.Meta, u.status.Message)
}
