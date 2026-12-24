package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"embed"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

//go:embed web
var assets embed.FS

type Profile struct {
	Language     string            `json:"language,omitempty"`
	OtherBuild   *BuildPreferences `json:"otherBuild,omitempty"`
	Build        *BuildPreferences `json:"build,omitempty"`
	Analysis     *gemPreferences   `json:"analysis,omitempty"`
	Skill        string            `json:"skill"`
	Role         string            `json:"role"`
	Saved        []string          `json:"saved"`
	SavedUniques []string          `json:"savedUniques,omitempty"`
	LockedUnique string            `json:"lockedUnique,omitempty"`
	FinderTags   []string          `json:"finderTags,omitempty"`
	Done         []string          `json:"done"`
	Level        int               `json:"level"`
	Act          int               `json:"act"`
	Rewards      []string          `json:"rewards"`
}

var namePattern = regexp.MustCompile(`^[A-Za-z0-9_%.:-]{1,100}$`)
var finderKey = regexp.MustCompile(`^[a-z][a-z0-9-]{0,31}$`)

func validItemID(id string) bool {
	return slugPattern.MatchString(id) && id != "constructor" && id != "prototype" && id != "toString"
}

func (p Profile) valid() bool {
	if !validLanguage(p.Language) || (p.OtherBuild != nil && !p.OtherBuild.valid()) || (p.Analysis != nil && !p.Analysis.valid()) || (p.Build != nil && !p.Build.valid()) {
		return false
	}
	if len(p.Saved) > 500 || len(p.SavedUniques) > 1000 || len(p.Done) > 1800 || len(p.Rewards) > 200 || p.Level < 0 || p.Level > 100 || p.Act < 0 || p.Act > 6 {
		return false
	}
	// A patch can remove an item. Its old ID must not invalidate the rest of the profile.
	if p.LockedUnique != "" && !validItemID(p.LockedUnique) || len(p.FinderTags) > 32 {
		return false
	}
	tags := make(map[string]bool, len(p.FinderTags))
	for _, tag := range p.FinderTags {
		if tags[tag] || !finderKey.MatchString(tag) {
			return false
		}
		tags[tag] = true
	}
	seen := make(map[string]bool, len(p.SavedUniques))
	for _, id := range p.SavedUniques {
		if seen[id] || !validItemID(id) {
			return false
		}
		seen[id] = true
	}
	for _, list := range [][]string{{p.Skill, p.Role}, p.Saved, p.Done, p.Rewards} {
		for _, s := range list {
			if !namePattern.MatchString(s) {
				return false
			}
		}
	}
	return true
}

func readJSON(w http.ResponseWriter, r *http.Request, out any) bool {
	if r.Header.Get("Content-Type") != "application/json" {
		http.Error(w, "JSON required", 415)
		return false
	}
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 96<<10))
	d.DisallowUnknownFields()
	if d.Decode(out) != nil || d.Decode(new(any)) != io.EOF {
		http.Error(w, "Invalid request", 400)
		return false
	}
	return true
}

func app(host, token, profilePath string, alive *atomic.Int64, quit func(), updates *updater) http.Handler {
	// Override extension associations on Windows so browser modules always load as JavaScript.
	mime.AddExtensionType(".js", "text/javascript; charset=utf-8")
	mime.AddExtensionType(".css", "text/css; charset=utf-8")
	files, _ := fs.Sub(assets, "web")
	index, _ := fs.ReadFile(files, "index.html")
	index = bytes.ReplaceAll(index, []byte("__SESSION__"), []byte(token))
	index = bytes.ReplaceAll(index, []byte("__PLATFORM__"), []byte(runtime.GOOS))
	mux := http.NewServeMux()
	if runtime.GOOS == "windows" {
		quick := &quickGearService{start: startQuickGear, show: showQuickGear}
		quick.serve(updates.ctx, mux)
	}
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(index)
	})
	static := http.FileServerFS(files)
	updates.serve(mux)
	mux.Handle("POST /api/gem-analysis", newGemStore(profilePath, updates))
	// Language modules are bundled with the executable. Serve files only, never directory listings.
	fs.WalkDir(files, "locales", func(path string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() && (strings.HasSuffix(path, ".js") || strings.HasSuffix(path, ".json")) {
			mux.Handle("GET /"+path, static)
		}
		return err
	})
	for _, file := range []string{"locale.js", "i18n.js", "i18n.css", "app.js", "finder.js", "finder.css", "finder-tags.js", "finder-effects.js", "tag-audit.js", "finder-lock.js", "finder-preview.js", "finder-plan.js", "build-guide.js", "dps.js", "dps-ui.js", "dps.css", "efficiency.js", "efficiency-ui.js", "efficiency-chart.js", "efficiency-slots.js", "efficiency-slots.css", "efficiency-item.js", "efficiency.css", "volley-sheet.js", "volley-sheet.css", "synergy.js", "dps-mods.js", "charge-mods.js", "damage-data.js", "build-guide.css", "skill-rules.js", "gem-planner.js", "gear-plan.js", "gear-ui.js", "unique-book.js", "unique-skills.js", "unique-index.js", "unique-icons.js", "unique-book.css", "quick-assess.js", "quick-gear.js", "quick-gear.css", "gear-plan.css", "volley.js", "gem-ai.js", "gem-ai.css", "gems.js", "gems.css", "guide.js", "tree.js", "tree-ui.js", "tree.css", "optimizer.js", "ascendancy.js", "planner.js", "planner-ui.js", "app.css", "planner.css", "atlas.png", "mark.svg", "dropdown.svg"} {
		mux.Handle("GET /"+file, static)
	}
	var lock sync.Mutex
	mux.HandleFunc("GET /api/profile", func(w http.ResponseWriter, r *http.Request) {
		lock.Lock()
		defer lock.Unlock()
		var p Profile
		raw, err := os.ReadFile(profilePath)
		if err == nil && json.Unmarshal(raw, &p) == nil && p.valid() {
			json.NewEncoder(w).Encode(p)
			return
		}
		io.WriteString(w, "{}")
	})
	mux.HandleFunc("POST /api/profile", func(w http.ResponseWriter, r *http.Request) {
		var p Profile
		if !readJSON(w, r, &p) {
			return
		}
		if !p.valid() {
			http.Error(w, "Invalid profile", 400)
			return
		}
		lock.Lock()
		defer lock.Unlock()
		raw, _ := json.Marshal(p)
		if profilePath == "" || os.MkdirAll(filepath.Dir(profilePath), 0700) != nil ||
			os.WriteFile(profilePath+".tmp", raw, 0600) != nil || os.Rename(profilePath+".tmp", profilePath) != nil {
			http.Error(w, "Could not save settings", 500)
			return
		}
		w.WriteHeader(204)
	})
	mux.HandleFunc("POST /api/ask", ask)
	mux.HandleFunc("POST /api/alive", func(w http.ResponseWriter, r *http.Request) { alive.Store(time.Now().Unix()); w.WriteHeader(204) })
	mux.HandleFunc("POST /api/quit", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204); quit() })
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; img-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		if r.Host != host || r.Header.Get("Sec-Fetch-Site") == "cross-site" ||
			(r.Method != "GET" && r.Header.Get("Origin") != "http://"+host) ||
			(strings.HasPrefix(r.URL.Path, "/api/") && r.Header.Get("X-Local-Session") != token) {
			http.Error(w, "Forbidden", 403)
			return
		}
		mux.ServeHTTP(w, r)
	})
}

func launch(url string) error {
	if runtime.GOOS == "windows" {
		for _, base := range []string{"ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"} {
			if path := os.Getenv(base); filepath.IsAbs(path) {
				edge := filepath.Join(path, "Microsoft", "Edge", "Application", "msedge.exe")
				if exec.Command(edge, "--app="+url, "--window-size=1380,920").Start() == nil {
					return nil
				}
			}
		}
		return exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", url).Start()
	}
	if runtime.GOOS == "darwin" {
		return exec.Command("open", url).Start()
	}
	return exec.Command("xdg-open", url).Start()
}

func main() {
	noOpen := flag.Bool("no-open", false, "serve without opening a window")
	temporary := flag.Bool("temporary", false, "use a temporary profile")
	parentPipe := flag.Bool("parent-pipe", false, "exit when the desktop window closes its input pipe")
	offline := flag.Bool("offline", false, "skip scheduled public data checks for this session")
	flag.Parse()
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	buf := make([]byte, 32)
	if _, err = rand.Read(buf); err != nil {
		log.Fatal(err)
	}
	dir, err := os.UserConfigDir()
	if *temporary {
		dir, err = os.MkdirTemp("", "poe-guide-")
		if err == nil {
			defer os.RemoveAll(dir)
		}
	}
	profile := ""
	if err == nil {
		profile = filepath.Join(dir, "ExileGuide", "profile.json")
	}
	var alive atomic.Int64
	alive.Store(time.Now().Unix())
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if *parentPipe {
		go func() {
			io.Copy(io.Discard, os.Stdin)
			cancel()
		}()
	}
	host := ln.Addr().String()
	updates := newUpdater(ctx, profile)
	if *offline {
		updates.status.Auto = false
	}
	server := &http.Server{Handler: app(host, hex.EncodeToString(buf), profile, &alive, cancel, updates), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 100 * time.Second, IdleTimeout: 70 * time.Second, MaxHeaderBytes: 16 << 10}
	updates.start(false)
	go func() {
		if err := server.Serve(ln); err != nil && err != http.ErrServerClosed {
			log.Print(err)
			cancel()
		}
	}()
	url := "http://" + host + "/"
	fmt.Println(url)
	if !*noOpen {
		if err := launch(url); err != nil {
			log.Print(err)
			cancel()
		}
	}
	tick := time.NewTicker(30 * time.Second)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			end, stop := context.WithTimeout(context.Background(), 2*time.Second)
			defer stop()
			server.Shutdown(end)
			return
		case <-tick.C:
			updates.start(false)
			if !*noOpen && time.Now().Unix()-alive.Load() > 240 {
				cancel()
			}
		}
	}
}
