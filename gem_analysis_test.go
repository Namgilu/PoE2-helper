package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
)

func TestGemEvidence(t *testing.T) {
	c := newTestUpdater(t).current
	g, ok := evidenceFor(c, "Spiral_Volley", "Ranger")
	if !ok {
		t.Fatal("missing skill")
	}
	if !slices.ContainsFunc(g.Facts, func(s string) bool { return strings.Contains(s, "per Frenzy Charge Consumed") }) {
		t.Fatalf("no per-charge facts %v", g.Facts)
	}
	for _, test := range []struct {
		rows []gemCandidate
		ids  []string
	}{
		{g.Passives, []string{"21537", "24344", "40270"}},
		{g.Ascendancies, []string{"Ranger1/23508", "Ranger1/37336"}},
		{g.Related, []string{"Snipers_Mark"}},
	} {
		for _, id := range test.ids {
			if !slices.ContainsFunc(test.rows, func(x gemCandidate) bool { return x.ID == id }) {
				t.Errorf("missing candidate %s", id)
			}
		}
	}
	for _, s := range c.Skills {
		ctx, ok := evidenceFor(c, s.ID, "Ranger")
		if !ok || len(ctx.input()) > 96000 || len(ctx.Passives) > 36 {
			t.Errorf("bad evidence %s", s.ID)
		}
	}
	for role := range c.Roles {
		a, ok := evidenceFor(c, g.Skill, role)
		b, _ := evidenceFor(c, g.Skill, role)
		if !ok || a.fingerprint() != b.fingerprint() {
			t.Fatal("unstable candidates", role)
		}
		for _, v := range a.Ascendancies {
			if c.Ascendancies[strings.Split(v.ID, "/")[0]].Role != role {
				t.Fatal("wrong ascendancy")
			}
		}
	}
}

type gemTransport func(*http.Request) (*http.Response, error)

func (f gemTransport) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }

func TestGemAnalysisStorage(t *testing.T) {
	path := filepath.Join(t.TempDir(), "profile.json")
	u := newTestUpdater(t)
	store := newGemStore(path, u)
	q := gemCommand{Skill: "Spiral_Volley", Role: "Ranger", Catalog: u.status.Digest, gemPreferences: gemPreferences{Provider: "openai", Model: "test-model"}}
	const secret = "test-private-secret"
	g, _ := evidenceFor(u.current, q.Skill, q.Role)
	good := gemReport{Trigger: "격분 충전을 먼저 확보", Effect: "소모한 수에 따라 피해 증폭", Caution: "보스전에서 충전 수급 확인", Passives: []gemPick{{g.Passives[0].ID, "충전 관련 조건"}}, Ascendancies: []gemPick{{g.Ascendancies[0].ID, "전직 효과 확인"}}}
	raw, _ := json.Marshal(good)
	reply := string(raw)
	count := 0
	old := aiHTTP
	defer func() { aiHTTP = old }()
	aiHTTP = &http.Client{Transport: gemTransport(func(req *http.Request) (*http.Response, error) {
		count++
		b, _ := io.ReadAll(req.Body)
		if !strings.Contains(string(b), "per Frenzy Charge Consumed") || strings.Contains(string(b), secret) || req.Header.Get("Authorization") != "Bearer "+secret {
			t.Fatal("bad credential separation or evidence")
		}
		data, _ := json.Marshal(map[string]any{"output": []any{map[string]any{"content": []any{block{"output_text", reply}}}}})
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(data)))}, nil
	})}
	call := func(action string, status int) gemResponse {
		t.Helper()
		q.Action = action
		b, _ := json.Marshal(q)
		r := httptest.NewRequest("POST", "/api/gem-analysis", strings.NewReader(string(b)))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		store.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s expected %d, got %d %.100s", action, status, w.Code, w.Body.String())
		}
		var result gemResponse
		if status == 200 && json.Unmarshal(w.Body.Bytes(), &result) != nil {
			t.Fatal("invalid response")
		}
		return result
	}
	if call("inspect", 200).Record != nil || count != 0 {
		t.Fatal("inspect must be local")
	}
	call("run", 400)
	q.Key = secret
	if result := call("run", 200); !result.Saved || result.Reused || count != 1 {
		t.Fatal("new report not saved")
	}
	files, _ := os.ReadDir(store.dir)
	if len(files) != 1 {
		t.Fatal("missing saved data")
	}
	file := filepath.Join(store.dir, files[0].Name())
	data, _ := os.ReadFile(file)
	if strings.Contains(string(data), secret) {
		t.Fatal("credential persisted")
	}
	store = newGemStore(path, u)
	q.Key = ""
	if !call("run", 200).Reused || count != 1 {
		t.Fatal("cache should work after restart without a key")
	}
	q.Model = "second"
	if call("inspect", 200).Record != nil {
		t.Fatal("model not scoped")
	}
	q.Model = "test-model"
	q.Role = "Warrior"
	if call("inspect", 200).Record != nil {
		t.Fatal("role not scoped")
	}
	q.Role = "Ranger"
	q.Key = secret
	reply = strings.Replace(string(raw), g.Passives[0].ID, "unknown", 1)
	call("refresh", 502)
	reply = strings.Replace(string(raw), good.Trigger, secret, 1)
	call("refresh", 502)
	if after, _ := os.ReadFile(file); string(after) != string(data) {
		t.Fatal("failed refresh replaced a valid report")
	}
	u.status.Digest = "updated"
	call("inspect", 409)
	q.Catalog = "updated"
	if !call("inspect", 200).Reused {
		t.Fatal("unrelated update should not expire the report")
	}
	// A report produced before numeric dependencies were available cannot
	// prove that its level-specific advice still applies.
	var legacy savedGem
	if err := json.Unmarshal(data, &legacy); err != nil {
		t.Fatal(err)
	}
	oldStamp := digest([]byte(gemPrompt + "\n" + g.input()))
	legacy.Fingerprint = digest([]byte(strings.TrimSuffix(files[0].Name(), ".json") + oldStamp))
	oldBytes, _ := json.Marshal(legacy)
	if err := os.WriteFile(file, oldBytes, 0600); err != nil {
		t.Fatal(err)
	}
	if call("inspect", 200).Record != nil {
		t.Fatal("pre-upgrade numeric advice reused")
	}
	if err := os.WriteFile(file, data, 0600); err != nil {
		t.Fatal(err)
	}
	unrelated := slices.IndexFunc(u.current.Skills, func(s gem) bool {
		return s.ID != q.Skill && s.Damage != nil && len(s.Damage.Weapon) > 0 && !slices.ContainsFunc(g.Related, func(r gemCandidate) bool { return r.ID == s.ID })
	})
	u.current.Skills[unrelated].Damage.Weapon[19]++
	if !call("inspect", 200).Reused {
		t.Fatal("change to an unrelated gem invalidated the analysis")
	}
	index := slices.IndexFunc(u.current.Skills, func(s gem) bool { return s.ID == q.Skill })
	u.current.Skills[index].Damage.Weapon[12]++
	if call("inspect", 200).Record != nil {
		t.Fatal("lower level attack change reused saved analysis")
	}
	u.current.Skills[index].Damage.Weapon[12]--
	support := slices.IndexFunc(u.current.Supports, func(x gem) bool { return x.ID == g.Supports[0].ID })
	u.current.Supports[support].CostMultiplier++
	if call("inspect", 200).Record != nil {
		t.Fatal("candidate support change reused saved analysis")
	}
	u.current.Supports[support].CostMultiplier--
	if !call("inspect", 200).Reused || count != 3 {
		t.Fatal("local checks changed the cache or called the provider")
	}
	u.current.Skills[index].Facts = append(u.current.Skills[index].Facts, "changed")
	if call("inspect", 200).Record != nil {
		t.Fatal("stale evidence reused")
	}
	reply = string(raw)
	call("run", 200)
	if count != 4 {
		t.Fatal("unexpected number of provider calls", count)
	}
	q.Language = "ko"
	if !call("inspect", 200).Reused {
		t.Fatal("lost legacy Korean report")
	}
	q.Language = "en"
	if call("inspect", 200).Record != nil || count != 4 {
		t.Fatal("must not request or reuse a Korean report when switching")
	}
	if result := call("run", 200); !result.Saved || result.Reused || count != 5 || !call("inspect", 200).Reused {
		t.Fatal("English report was not cached separately")
	}
	call("remove", 200)
	q.Language = "invalid"
	call("inspect", 400)
	q.Language = ""
	if !call("inspect", 200).Reused {
		t.Fatal("English removal deleted the Korean report")
	}
	if err := os.WriteFile(file, []byte("{"), 0600); err != nil {
		t.Fatal(err)
	}
	if call("inspect", 200).Record != nil {
		t.Fatal("bad file accepted")
	}
	call("run", 200)
	call("remove", 200)
	if call("inspect", 200).Record != nil {
		t.Fatal("report not removed")
	}
}

// Run explicitly with Playwright installed. No provider network calls.
func TestGemBrowser(t *testing.T) {
	if os.Getenv("GEM_BROWSER_TEST") != "1" {
		t.Skip("optional local browser integration test")
	}
	path := filepath.Join(t.TempDir(), "profile.json")
	u := newTestUpdater(t)
	old := aiHTTP
	defer func() { aiHTTP = old }()
	var calls atomic.Int32
	aiHTTP = &http.Client{Transport: gemTransport(func(req *http.Request) (*http.Response, error) {
		n := calls.Add(1)
		b, _ := io.ReadAll(req.Body)
		if !strings.Contains(string(b), "Spiral_Volley") || req.Header.Get("Authorization") != "Bearer test-private-secret" {
			t.Error("unexpected provider call")
		}
		report := gemReport{
			Trigger:      "먼저 저격수의 징표를 걸고 치명타를 적중시켜 격분 충전을 얻은 다음 화살을 발사하세요.",
			Effect:       "격분 충전을 소모하면 피해가 증폭되고, 소모한 충전 수에 따라 피해와 연쇄 횟수가 늘어납니다.",
			Caution:      "충전 최대치만 높여도 충전이 저절로 생기지는 않아요. 보스전에서 다음 공격 전에 다시 획득할 수 있는지 확인하세요.",
			Passives:     []gemPick{{"21537", "수급이 충분하면 한 번에 소모할 수 있는 격분 충전의 최대치를 높입니다."}, {"24344", "격분 충전을 소모한 스킬이 추가 번개 피해를 얻습니다."}, {"40270", "최근 격분 충전을 소모했다면 피해가 증가합니다."}},
			Ascendancies: []gemPick{{"Ranger1/23508", "충전을 소모할 때의 혜택을 확률적으로 두 배로 만듭니다."}, {"Ranger1/37336", "격분 충전을 획득할 때 추가 충전을 얻을 기회가 생깁니다."}},
			Related:      []gemPick{{"Snipers_Mark", "징표를 건 적에게 치명타를 적중시키면 격분 충전을 얻습니다."}},
		}
		if n == 2 {
			report.Passives[0].ID = "unknown"
		}
		raw, _ := json.Marshal(report)
		payload, _ := json.Marshal(map[string]any{"output": []any{map[string]any{"content": []any{block{"output_text", string(raw)}}}}})
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(payload)))}, nil
	})}
	srv := httptest.NewUnstartedServer(nil)
	srv.Config.Handler = app(srv.Listener.Addr().String(), "browser-test", path, new(atomic.Int64), func() {}, u)
	srv.Start()
	defer srv.Close()
	cmd := exec.CommandContext(t.Context(), "node", "scripts/analysis-smoke.cjs", srv.URL+"/")
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("browser %s %s", err, out)
	}
	if n := calls.Load(); n != 3 {
		t.Errorf("expected 3 calls, got %d", n)
	}
	data, err := os.ReadFile(path)
	if err != nil || strings.Contains(string(data), "test-private-secret") {
		t.Fatal("profile leak")
	}
}
