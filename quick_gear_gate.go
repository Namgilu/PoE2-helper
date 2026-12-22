package main

import "time"

// This state machine never stores clipboard text or a key history. A sequence
// number is sampled on activation, on arming Ctrl+C and at a requested read.
// It is not a background clipboard-change detector.
const (
	quickCopyDelay  = 125 * time.Millisecond
	quickCopyExpiry = 700 * time.Millisecond
)

// Register exactly one fallback, never the game's Ctrl+C. MOD_NOREPEAT
// prevents a held fallback key from issuing further requests.
type quickShortcut struct {
	label         string
	modifiers, vk uintptr
}

func quickShortcutFor(key string) quickShortcut {
	const noRepeat = 0x4000
	switch key {
	case "combo":
		return quickShortcut{"Alt+Shift+G", noRepeat | 0x0001 | 0x0004, 'G'}
	case "F9":
		return quickShortcut{"F9", noRepeat, 0x78}
	case "F10":
		return quickShortcut{"F10", noRepeat, 0x79}
	}
	return quickShortcut{}
}

func (k quickShortcut) matches(lParam uintptr) bool {
	return k.vk != 0 && lParam>>16 == k.vk && lParam&0xf == k.modifiers&0xf
}

type quickWindow struct {
	handle uintptr
	pid    uint32
}

func quickGameTitle(s string) bool {
	switch s {
	case "Path of Exile 2", "패스 오브 엑자일 2", "패스 오브 엑자일2":
		return true
	}
	return false
}

type quickRead struct {
	game   quickWindow // empty only for the user's separate global shortcut
	before uint32
	at     time.Time
}

type quickGate struct {
	initial, lastRead uint32
	window            quickWindow
	control, combo    bool
	armedAt           uint32
	pending           quickRead
}

// observe only sees the state of the copy chord while the game is active.
// An already held chord on entry never authorizes a read. A very fast copy
// may complete before the first sample. In that case fail closed.
func (g *quickGate) observe(now time.Time, w quickWindow, control, combo bool, sequence func() uint32) (discarded bool) {
	if g.window != w {
		discarded = !g.pending.at.IsZero()
		g.pending = quickRead{}
		g.window, g.control, g.combo = w, false, combo
		g.armedAt = 0
	}
	if w.handle == 0 || !control {
		g.control, g.combo, g.armedAt = false, false, 0
		return
	}
	if !g.control || (g.combo && !combo) {
		g.armedAt = sequence()
	}
	if combo && !g.combo {
		// Two overlapping copies cannot be attributed independently. Never
		// report the later clipboard contents as the earlier item.
		discarded = discarded || !g.pending.at.IsZero()
		g.pending = quickRead{game: w, before: g.armedAt, at: now}
	}
	g.control, g.combo = true, combo
	return
}

func (g *quickGate) due(now time.Time) (quickRead, bool) {
	r := g.pending
	if r.at.IsZero() || now.Sub(r.at) < quickCopyDelay {
		return quickRead{}, false
	}
	g.pending = quickRead{}
	return r, true
}

func (g *quickGate) manual(now time.Time) quickRead {
	// An explicit alternative request supersedes any delayed automatic read.
	g.pending = quickRead{}
	return quickRead{before: g.initial, at: now}
}

// Called once while the clipboard is held open. Checking before accessing
// CF_UNICODETEXT also avoids reading foreign text just to discard it later.
func (g *quickGate) claim(now time.Time, r quickRead, foreground quickWindow, owner, seq uint32) bool {
	age := now.Sub(r.at)
	if r.at.IsZero() || age < 0 || age > quickCopyExpiry || seq == 0 || r.before == 0 || seq == r.before || seq == g.initial || seq == g.lastRead {
		return false
	}
	if r.game.handle != 0 && (r.game != foreground || owner == 0 || owner != r.game.pid || age < quickCopyDelay) {
		return false
	}
	g.lastRead = seq
	return true
}
