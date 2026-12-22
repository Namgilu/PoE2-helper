package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

// Construct the 0.5.0 shape entirely from public data in a temporary
// installation. No user profile, update folder or AI storage is consulted.
func previousCatalogBytes(t *testing.T) []byte {
	t.Helper()
	c := original(t)
	for _, gems := range [][]gem{c.Skills, c.Spirits, c.Supports} {
		for i := range gems {
			gems[i].Damage = nil
			gems[i].StaticLines = nil
			gems[i].ModLines = nil
		}
	}
	if c.validate(original(t)) == nil {
		t.Fatal("accepted catalog without numeric rows")
	}
	legacy, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	return legacy
}

func TestUpgradePreDamageCatalog(t *testing.T) {
	legacy := previousCatalogBytes(t)
	for _, isDownload := range []bool{true, false} {
		path := filepath.Join(t.TempDir(), "profile.json")
		u := newUpdater(t.Context(), path)
		profile := []byte(`{"skill":"Spiral_Volley","role":"Ranger","level":90,"act":4,"saved":["Spark"],"done":["Spark:0"],"build":{"branch":"Ranger1","focus":"boss","weapon":"활","gemLevel":20,"supportIds":[],"spiritIds":["Wind_Dancer"],"spiritSupports":{"Wind_Dancer":["Blind_I"]}},"analysis":{"provider":"openai","model":"test-model","auto":false}}`)
		if err := os.WriteFile(path, profile, 0600); err != nil {
			t.Fatal(err)
		}
		if isDownload {
			if err := writeLocal(filepath.Join(u.dir, "catalog.json"), legacy); err != nil {
				t.Fatal(err)
			}
		}
		next := time.Now().Add(12 * time.Hour).Unix()
		status := updateStatus{Digest: digest(legacy), Auto: isDownload, Phase: "ready", Next: next, ManualAfter: next, Full: time.Now().Unix(), Changes: changes{Spirits: []string{"Wind_Dancer"}}}
		if err := u.saveStatus(status); err != nil {
			t.Fatal(err)
		}
		migrated := newUpdater(t.Context(), path)
		s := migrated.status
		if migrated.current != migrated.base || s.Digest != digest(u.data) || s.Phase != "ready" || !s.RefreshTables || s.Auto != status.Auto || s.Next != next || s.ManualAfter != next || len(s.Changes.Spirits) > 0 {
			t.Fatal("inconsistent upgrade", s)
		}
		if migrated.start(false) || migrated.start(true) {
			t.Fatal("update ignored retry window")
		}
		// Simulate an allowed full refresh returning identical public data.
		migrated.finish(original(t), nil)
		restarted := newUpdater(t.Context(), path)
		if restarted.status.Phase != "ready" || restarted.status.RefreshTables || restarted.status.Digest != digest(u.data) || restarted.status.Auto != status.Auto {
			t.Fatal("repeated upgrade after matching refresh", restarted.status)
		}
		raw, err := os.ReadFile(path)
		var saved Profile
		if err != nil || !bytes.Equal(raw, profile) || json.Unmarshal(raw, &saved) != nil || !saved.valid() || saved.OtherBuild != nil || saved.Build == nil || saved.Build.Supports == nil || saved.Build.Links["Wind_Dancer"][0] != "Blind_I" {
			t.Fatal("previous profile not preserved")
		}
	}
}

func TestDamageOnlyRefreshAndRecovery(t *testing.T) {
	path := filepath.Join(t.TempDir(), "profile.json")
	u := newUpdater(t.Context(), path)
	c := original(t)
	i := slices.IndexFunc(c.Skills, func(g gem) bool { return g.ID == "Spiral_Volley" })
	c.Skills[i].Damage.Weapon[12]++
	if err := c.validate(u.current); err != nil {
		t.Fatal(err)
	}
	u.finish(c, nil)
	reloaded := newUpdater(t.Context(), path)
	if reloaded.status.Phase != "ready" || reloaded.current.Skills[i].Damage.Weapon[12] != 147 || reloaded.status.Changes.Skills["Spiral_Volley"] == "" {
		t.Fatal("missed lower-level change")
	}
	// A valid previous.json is preferred to a mismatched partial update.
	if err := writeLocal(filepath.Join(u.dir, "previous.json"), u.data); err != nil {
		t.Fatal(err)
	}
	if err := writeLocal(filepath.Join(u.dir, "catalog.json"), []byte("{")); err != nil {
		t.Fatal(err)
	}
	s := u.status
	s.Next = time.Now().Add(12 * time.Hour).Unix()
	s.ManualAfter = s.Next
	if err := u.saveStatus(s); err != nil {
		t.Fatal(err)
	}
	recovered := newUpdater(t.Context(), path)
	if recovered.current.Skills[i].Damage.Weapon[12] != 147 || recovered.status.Phase != "error" || recovered.status.ManualAfter != s.ManualAfter || recovered.status.Next != s.Next {
		t.Fatal("recovery data or retry window lost")
	}
}
