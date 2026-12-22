package main

import (
	"testing"
	"time"
)

func TestQuickShortcutSelection(t *testing.T) {
	for name, want := range map[string]quickShortcut{
		"combo": {"Alt+Shift+G", 0x4005, 'G'}, "F9": {"F9", 0x4000, 0x78}, "F10": {"F10", 0x4000, 0x79},
	} {
		got := quickShortcutFor(name)
		if got != want || !got.matches((want.vk<<16)|(want.modifiers&0xf)) || got.matches(('C'<<16)|2) || got.matches((want.vk<<16)|2) {
			t.Fatalf("%s registered as %+v", name, got)
		}
	}
	for _, name := range []string{"", "Ctrl+C", "f9", "F11", "combo "} {
		if k := quickShortcutFor(name); k.vk != 0 || k.matches(0) {
			t.Fatalf("unexpected global shortcut %q", name)
		}
	}
}

func TestQuickGameTitleIsExact(t *testing.T) {
	for _, name := range []string{"Path of Exile 2", "패스 오브 엑자일 2", "패스 오브 엑자일2"} {
		if !quickGameTitle(name) {
			t.Fatal(name)
		}
	}
	for _, name := range []string{"", "Path of Exile", "Path of Exile 2 - Chrome", "Guide to Path of Exile 2", "Path of Exile 2 "} {
		if quickGameTitle(name) {
			t.Fatalf("unexpected match %q", name)
		}
	}
}

func TestQuickGateOneReadOnHeldChord(t *testing.T) {
	start := time.Unix(500, 0)
	game := quickWindow{10, 100}
	g := quickGate{initial: 20}
	seq, calls := uint32(20), 0
	snapshot := func() uint32 { calls++; return seq }
	for i := 0; i < 100; i++ {
		g.observe(start, quickWindow{}, true, true, snapshot)
		g.observe(start, game, false, false, snapshot)
	}
	if calls != 0 {
		t.Fatal("idle polling must not inspect clipboard sequence")
	}
	g.observe(start, game, true, false, snapshot)
	for i := 0; i < 40; i++ {
		g.observe(start, game, true, false, snapshot)
	}
	if calls != 1 {
		t.Fatal("Ctrl should only arm once")
	}
	g.observe(start, game, true, true, snapshot)
	seq++
	if _, ok := g.due(start.Add(quickCopyDelay - time.Nanosecond)); ok {
		t.Fatal("too early")
	}
	now := start.Add(quickCopyDelay)
	req, ok := g.due(now)
	if !ok || !g.claim(now, req, game, game.pid, seq) {
		t.Fatal("new game-owned copy should be accepted")
	}
	for i := 0; i < 100; i++ {
		g.observe(now, game, true, true, snapshot)
		if _, ok := g.due(now.Add(time.Second)); ok {
			t.Fatal("autorepeat")
		}
	}
	if calls != 1 {
		t.Fatal("held keys must not poll clipboard state")
	}
	if g.claim(now, g.manual(now), quickWindow{}, 0, seq) {
		t.Fatal("the same copy was already used")
	}
	g.observe(now, game, true, false, snapshot)
	g.observe(now, game, true, true, snapshot)
	seq++
	later := now.Add(quickCopyDelay)
	req, ok = g.due(later)
	if !ok || calls != 2 || !g.claim(later, req, game, game.pid, seq) {
		t.Fatal("new C press while Ctrl held should be accepted")
	}
}

func TestQuickGateProtectedRead(t *testing.T) {
	at := time.Unix(500, 0)
	game := quickWindow{10, 100}
	r := quickRead{game: game, before: 20, at: at}
	for _, tc := range []struct {
		name       string
		w          quickWindow
		owner, seq uint32
		delay      time.Duration
	}{
		{"unchanged", game, 100, 20, quickCopyDelay},
		{"unknown sequence", game, 100, 0, quickCopyDelay},
		{"activation copy", game, 100, 15, quickCopyDelay},
		{"already consumed", game, 100, 19, quickCopyDelay},
		{"no owner", game, 0, 21, quickCopyDelay},
		{"different owner", game, 101, 21, quickCopyDelay},
		{"different foreground", quickWindow{11, 100}, 100, 21, quickCopyDelay},
		{"reused handle", quickWindow{10, 101}, 100, 21, quickCopyDelay},
		{"early", game, 100, 21, time.Millisecond},
		{"late", game, 100, 21, quickCopyExpiry + time.Millisecond},
	} {
		t.Run(tc.name, func(t *testing.T) {
			g := quickGate{initial: 15, lastRead: 19}
			if g.claim(at.Add(tc.delay), r, tc.w, tc.owner, tc.seq) || g.lastRead != 19 {
				t.Fatal("unauthorized read")
			}
		})
	}
}

func TestQuickGateFocusAndManualRead(t *testing.T) {
	g := quickGate{initial: 12}
	game := quickWindow{10, 100}
	at := time.Unix(500, 0)
	seq := func() uint32 { return 12 }
	g.observe(at, game, true, true, seq)
	if _, ok := g.due(at.Add(quickCopyDelay)); ok {
		t.Fatal("keys held on entering the game")
	}
	g.observe(at, game, true, false, seq)
	g.observe(at, game, true, true, seq)
	if !g.observe(at, quickWindow{}, false, false, seq) {
		t.Fatal("focus loss should invalidate pending copy")
	}
	if _, ok := g.due(at.Add(quickCopyDelay)); ok {
		t.Fatal("pending request survived focus loss")
	}
	g.observe(at, game, true, false, seq)
	g.observe(at, game, true, true, seq)
	g.observe(at, game, true, false, seq)
	if !g.observe(at, game, true, true, seq) {
		t.Fatal("overlapping copies cannot be reliably distinguished")
	}
	manual := g.manual(at)
	if _, ok := g.due(at.Add(quickCopyDelay)); ok {
		t.Fatal("explicit request should supersede automatic request")
	}
	if g.claim(at, manual, quickWindow{}, 0, 12) {
		t.Fatal("clipboard held before enabling")
	}
	if !g.claim(at, manual, quickWindow{}, 0, 13) {
		t.Fatal("manual request with fresh copy")
	}
	if g.claim(at, g.manual(at), quickWindow{}, 0, 13) {
		t.Fatal("duplicate fallback request")
	}
	if g.claim(at.Add(time.Second), g.manual(at), quickWindow{}, 0, 14) {
		t.Fatal("stale shortcut")
	}
}
