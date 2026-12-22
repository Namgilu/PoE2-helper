package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	officialURL  = "https://api.github.com/repos/grindinggear/poe2-skilltree-export/commits?per_page=1"
	rawURL       = "https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/"
	repoURL      = "https://repoe-fork.github.io/poe2/"
	koreanURL    = "https://poe2db.tw/kr/"
	interval     = 6 * time.Hour
	fullInterval = 72 * time.Hour
)

type updateStatus struct {
	Phase         string  `json:"phase"`
	Message       string  `json:"message"`
	Checked       int64   `json:"checked"`
	Full          int64   `json:"full"`
	Next          int64   `json:"next"`
	Applied       int64   `json:"applied"`
	Auto          bool    `json:"auto"`
	Digest        string  `json:"digest"`
	Changes       changes `json:"changes"`
	ManualAfter   int64   `json:"manualAfter,omitempty"`
	RefreshTables bool    `json:"refreshTables,omitempty"`
}
type sourceReader func(context.Context, string, int64) ([]byte, error)
type updater struct {
	mu            sync.Mutex
	status        updateStatus
	current, base *catalog
	data          []byte
	dir           string
	read          sourceReader
	spacing       time.Duration
	ctx           context.Context
}

func digest(buf []byte) string { return fmt.Sprintf("%x", sha256.Sum256(buf)) }
func writeLocal(path string, b []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(filepath.Dir(path), ".pending-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(b)
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}
func newUpdater(ctx context.Context, profilePath string) *updater {
	u := &updater{ctx: ctx, read: readPublic, spacing: 1250 * time.Millisecond}
	u.data, _ = assets.ReadFile("web/data/catalog.json")
	if err := json.Unmarshal(u.data, &u.base); err != nil {
		panic(err)
	}
	u.current = u.base
	u.status = updateStatus{Phase: "ready", Message: "앱에 포함된 자료 사용 중", Digest: digest(u.data), Auto: true}
	if profilePath == "" {
		u.status.Auto = false
		u.status.Message = "저장 위치를 찾지 못해 내장 자료를 사용합니다"
		return u
	}
	u.dir = filepath.Join(filepath.Dir(profilePath), "updates-v1")
	if b, err := os.ReadFile(filepath.Join(u.dir, "status.json")); err == nil {
		var s updateStatus
		if json.Unmarshal(b, &s) == nil && s.Digest != "" {
			u.status = s
		}
	}
	// A verified catalog is the only file used as input on restart.
	p := filepath.Join(u.dir, "catalog.json")
	embedded := digest(u.data)
	if b, err := os.ReadFile(p); err == nil || u.status.Digest != embedded {
		var c catalog
		decoded := err == nil && len(b) < 12<<20 && json.Unmarshal(b, &c) == nil
		matches := decoded && digest(b) == u.status.Digest
		if matches && c.validate(u.base) == nil {
			u.current = &c
			u.data = b
			// Pre-localization downloads remain authoritative. Request the English
			// descriptions on the next permitted refresh without merging patches.
			if len(c.Skills) > 0 && c.Skills[0].DescEn == "" {
				u.status.RefreshTables = true
			}
		} else if decoded && c.beforeDamageTables() && u.status.Digest == embedded {
			// A previous migration retained the old file for rollback. The
			// active status already identifies the new bundled catalog.
			return u
		} else {
			// Interrupted replacement or damaged file. Recover the previous known copy.
			backup, _ := os.ReadFile(filepath.Join(u.dir, "previous.json"))
			var old catalog
			if len(backup) < 12<<20 && digest(backup) == u.status.Digest && json.Unmarshal(backup, &old) == nil && old.validate(u.base) == nil {
				u.current = &old
				u.data = backup
			}
			// Keep the opt-in and server retry deadlines even during recovery.
			u.status.Phase = "error"
			u.status.Message = "저장 자료를 확인할 수 없어 검증된 자료로 복구했습니다"
			u.status.Digest = digest(u.data)
			if u.current == u.base {
				// A 0.5.0 install can have just a status file referring to its
				// embedded catalog, or a downloaded snapshot with no level rows.
				// Never merge across patches. Use one complete bundled snapshot
				// and compare all public sources on the next permitted update.
				u.status.Applied, u.status.Checked, u.status.Full = 0, 0, 0
				u.status.Changes = changes{}
				u.status.RefreshTables = true
				if os.IsNotExist(err) || matches && c.beforeDamageTables() {
					u.status.Phase = "ready"
					u.status.Message = "새 앱에 포함된 젬 레벨별 자료 사용 중"
				}
			}
		}
	}
	return u
}

// This check only identifies a cache that must be ignored. It never grants
// permission to load old or partially populated data.
func (c *catalog) beforeDamageTables() bool {
	if len(c.Skills) < 180 || len(c.Skills) != c.Meta.Totals["skills"] {
		return false
	}
	for _, x := range c.Skills {
		if x.Damage != nil || x.ModLines != nil || x.StaticLines != nil {
			return false
		}
	}
	return true
}
func (u *updater) saveStatus(s updateStatus) error {
	if u.dir == "" {
		return errors.New("저장 위치 없음")
	}
	b, _ := json.Marshal(s)
	return writeLocal(filepath.Join(u.dir, "status.json"), b)
}

type retryAfter struct{ delay time.Duration }

func (r retryAfter) Error() string { return "공개 사이트 요청 제한" }

var publicClient = &http.Client{Timeout: 50 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func readPublic(ctx context.Context, url string, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, err
	}
	switch req.URL.Host {
	case "api.github.com", "raw.githubusercontent.com", "repoe-fork.github.io", "poe2db.tw":
	default:
		return nil, errors.New("허용하지 않는 출처")
	}
	if req.URL.Scheme != "https" || req.URL.User != nil {
		return nil, errors.New("잘못된 주소")
	}
	req.Header.Set("User-Agent", "ExileGuide/0.2 (PoE2 offline catalog)")
	res, err := publicClient.Do(req)
	if err != nil {
		return nil, errors.New("서버 연결 실패")
	}
	defer res.Body.Close()
	if res.StatusCode == 429 || res.StatusCode == 403 {
		delay := interval
		v := res.Header.Get("Retry-After")
		if n, err := strconv.Atoi(v); err == nil && n >= 0 && n <= 31536000 {
			delay = max(delay, time.Duration(n)*time.Second)
		} else if after, err := http.ParseTime(v); err == nil {
			delay = max(delay, time.Until(after))
		}
		return nil, retryAfter{delay}
	}
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("HTTP %d", res.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil || int64(len(b)) > limit || len(b) == 0 {
		return nil, errors.New("용량 또는 수신 오류")
	}
	return b, nil
}

var repoVersion = regexp.MustCompile(`PoE2 version ([0-9.]+)`)

func (u *updater) versions(ctx context.Context) (metadata, error) {
	var m metadata
	b, err := u.read(ctx, officialURL, 256<<10)
	if err != nil {
		return m, fmt.Errorf("공식 트리 버전 · %w", err)
	}
	var rev []struct {
		SHA    string
		Commit struct{ Message string }
	}
	if json.Unmarshal(b, &rev) != nil || len(rev) != 1 || !commitID.MatchString(rev[0].SHA) {
		return m, errors.New("공식 버전 확인 실패")
	}
	m.Patch, _, _ = strings.Cut(rev[0].Commit.Message, "\n")
	m.Revision = rev[0].SHA
	b, err = u.read(ctx, repoURL, 512<<10)
	if err != nil {
		return m, fmt.Errorf("RePoE 버전 · %w", err)
	}
	match := repoVersion.FindSubmatch(b)
	if match == nil {
		return m, errors.New("RePoE 버전 확인 실패")
	}
	m.Build = string(match[1])
	m.Date = time.Now().Format(time.DateOnly)
	return m, checkVersions(m, u.current.Meta)
}
func (u *updater) collect(ctx context.Context, m metadata) (*catalog, error) {
	in := inputs{}
	files := []struct {
		id, url string
		mb      int64
	}{{"tree", rawURL + m.Revision + "/data.json", 16}}
	for _, key := range []string{"skill_gems", "skills", "base_items", "uniques"} {
		limit := int64(12)
		if key == "skills" {
			limit = 50
		}
		files = append(files, struct {
			id, url string
			mb      int64
		}{key, repoURL + key + ".min.json", limit})
	}
	pages := []string{"Skill_Gems", "Spirit_Gems", "Support_Gems", "Unique_item", "Notable", "Keystone"}
	for _, pair := range equipmentPages {
		pages = append(pages, pair[0])
	}
	// Armour affixes have separate lists for each base attribute combination.
	modPages := map[string]bool{}
	for _, pair := range affixPages() {
		if strings.Contains(pair[1], "_") {
			pages = append(pages, pair[0])
			modPages[pair[0]] = true
		}
	}
	for _, name := range pages {
		files = append(files, struct {
			id, url string
			mb      int64
		}{name, koreanURL + name, 10})
	}
	total := 0
	for i, f := range files {
		if i > 0 && u.spacing > 0 {
			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(u.spacing):
			}
		}
		u.mu.Lock()
		u.status.Message = fmt.Sprintf("공개 자료 수집 중 · %d / %d · %s", i+1, len(files), f.id)
		u.mu.Unlock()
		b, err := u.read(ctx, f.url, f.mb<<20)
		if err != nil {
			return nil, fmt.Errorf("%s · %w", f.id, err)
		}
		total += len(b)
		if total > 155<<20 {
			return nil, errors.New("전체 자료 용량 제한")
		}
		if strings.HasPrefix(f.url, koreanURL) {
			// The spirit index is a menu. Its detailed cards live on Skill_Gems.
			valid := bytes.Contains(b, []byte(`class="flex-grow-1 ms-2"`))
			if f.id == "Spirit_Gems" {
				valid = gemMenu.Match(b)
			} else if modPages[f.id] {
				valid = bytes.Contains(b, modStart)
			}
			if !valid {
				return nil, fmt.Errorf("%s 한국어 목록 형식 변경", f.id)
			}
		}
		in[f.id] = b
	}
	end, err := u.versions(ctx)
	if err != nil {
		return nil, err
	}
	if end.Build != m.Build || end.Revision != m.Revision {
		return nil, errors.New("수집 중 버전이 변경되어 다음 확인 때 다시 시도합니다")
	}
	c, err := in.build(m)
	if err != nil {
		return nil, err
	}
	if err = c.validate(u.current); err != nil {
		return nil, err
	}
	c.markChanges(u.base)
	return c, nil
}
func (u *updater) run(full bool) {
	ctx, cancel := context.WithTimeout(u.ctx, 6*time.Minute)
	defer cancel()
	m, err := u.versions(ctx)
	var c *catalog
	if err == nil && (full || m.Build != u.current.Meta.Build || m.Revision != u.current.Meta.Revision) {
		c, err = u.collect(ctx, m)
	}
	u.finish(c, err)
}
func (u *updater) finish(c *catalog, err error) {
	u.mu.Lock()
	defer u.mu.Unlock()
	s := u.status
	now := time.Now()
	s.Phase = "ready"
	s.Message = "공개 버전 변경 없음"
	s.Next = now.Add(interval).Unix()
	var raw []byte
	if err == nil && c != nil {
		s.RefreshTables = false
		s.Full = now.Unix()
		diff := diffCatalog(u.current, c)
		if len(diff.Ascendancies)+len(diff.Skills)+len(diff.Spirits)+len(diff.Nodes)+len(diff.Items)+len(diff.Supports) > 0 || c.Meta.Build != u.current.Meta.Build || c.Meta.Revision != u.current.Meta.Revision {
			raw, err = json.Marshal(c)
			if err == nil && len(raw) >= 12<<20 {
				err = errors.New("최종 자료 용량 초과")
			}
			if err == nil && u.dir == "" {
				err = errors.New("자료 저장 경로 없음")
			}
			if err == nil {
				err = writeLocal(filepath.Join(u.dir, "previous.json"), u.data)
			}
			if err == nil {
				err = writeLocal(filepath.Join(u.dir, "catalog.json"), raw)
			}
			if err == nil {
				s.Applied = now.Unix()
				s.Digest = digest(raw)
				s.Changes = diff
				s.Message = "새 자료를 적용했습니다"
			}
		} else {
			s.Message = "전체 대조 완료 · 자료 변경 없음"
		}
	}
	if err == nil {
		s.Checked = now.Unix()
		err = u.saveStatus(s)
	}
	if err != nil {
		s = u.status
		s.Phase = "error"
		s.Message = "기존 자료 유지 · " + err.Error()
		var rate retryAfter
		delay := time.Hour
		if errors.As(err, &rate) {
			delay = rate.delay
			s.ManualAfter = now.Add(delay).Unix()
		}
		s.Next = now.Add(delay).Unix()
		_ = u.saveStatus(s)
	} else if raw != nil {
		u.current = c
		u.data = raw
	}
	u.status = s
}
func (u *updater) start(manual bool) bool {
	u.mu.Lock()
	defer u.mu.Unlock()
	now := time.Now()
	if u.dir == "" || u.status.Phase == "busy" || u.ctx.Err() != nil {
		return false
	}
	if !manual && (!u.status.Auto || now.Unix() < u.status.Next) {
		return false
	}
	if manual {
		if now.Unix() < u.status.ManualAfter {
			return false
		}
		u.status.ManualAfter = now.Add(10 * time.Minute).Unix()
	}
	last := time.Unix(u.status.Full, 0)
	if u.status.Full == 0 {
		last, _ = time.ParseInLocation(time.DateOnly, u.current.Meta.Date, time.Local)
	}
	u.status.Phase = "busy"
	u.status.Message = "공식 트리와 RePoE 버전 확인 중"
	go u.run(manual || u.status.RefreshTables || now.Sub(last) >= fullInterval)
	return true
}
func (u *updater) serve(mux *http.ServeMux) {
	mux.HandleFunc("GET /data/catalog.json", func(w http.ResponseWriter, r *http.Request) {
		u.mu.Lock()
		data, id := u.data, u.status.Digest
		u.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-Catalog", id)
		w.Write(data)
	})
	mux.HandleFunc("GET /api/updates", func(w http.ResponseWriter, r *http.Request) {
		u.mu.Lock()
		s := u.status
		u.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(s)
	})
	mux.HandleFunc("POST /api/updates", func(w http.ResponseWriter, r *http.Request) {
		var params struct {
			Auto *bool `json:"auto"`
		}
		if !readJSON(w, r, &params) {
			return
		}
		if params.Auto != nil {
			u.mu.Lock()
			s := u.status
			s.Auto = *params.Auto
			if s.Phase == "busy" {
				s.Phase = "ready"
				s.Message = "검사 중단 시 다음 실행에서 확인합니다"
			}
			err := u.saveStatus(s)
			if err == nil {
				u.status.Auto = s.Auto
			}
			u.mu.Unlock()
			if err != nil {
				http.Error(w, "설정 저장 실패", 500)
				return
			}
			if s.Auto {
				u.start(false)
			}
		} else if !u.start(true) {
			http.Error(w, "검사가 진행 중이거나 재시도 대기 중입니다. 수동 전체 검사는 10분 간격으로 가능합니다.", 429)
			return
		}
		w.WriteHeader(202)
	})
}
