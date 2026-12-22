//go:build windows

package main

import (
	"bytes"
	"errors"
	"runtime"
	"sync"
	"syscall"
	"time"
	"unsafe"
)

// No keyboard hook, input injection, clipboard subscription or process handle.
// Only the selected fallback is registered. The game handles Ctrl+C itself.
var (
	qgUser         = syscall.NewLazyDLL("user32.dll")
	qgKernel       = syscall.NewLazyDLL("kernel32.dll")
	qgGDI          = syscall.NewLazyDLL("gdi32.dll")
	qgForeground   = qgUser.NewProc("GetForegroundWindow")
	qgTitle        = qgUser.NewProc("GetWindowTextW")
	qgPID          = qgUser.NewProc("GetWindowThreadProcessId")
	qgPressed      = qgUser.NewProc("GetAsyncKeyState")
	qgSequence     = qgUser.NewProc("GetClipboardSequenceNumber")
	qgPeek         = qgUser.NewProc("PeekMessageW")
	qgOpen         = qgUser.NewProc("OpenClipboard")
	qgClose        = qgUser.NewProc("CloseClipboard")
	qgOwner        = qgUser.NewProc("GetClipboardOwner")
	qgGet          = qgUser.NewProc("GetClipboardData")
	qgIsFormat     = qgUser.NewProc("IsClipboardFormatAvailable")
	qgGlobalLock   = qgKernel.NewProc("GlobalLock")
	qgGlobalUnlock = qgKernel.NewProc("GlobalUnlock")
	qgSize         = qgKernel.NewProc("GlobalSize")
	qgConvert      = qgKernel.NewProc("WideCharToMultiByte")
)

type qgMessage struct {
	window         uintptr
	message        uint32
	wParam, lParam uintptr
	stamp          uint32
	x, y           int32
	private        uint32
}

func qgWindowPID(w uintptr) uint32 {
	var pid uint32
	if w != 0 {
		qgPID.Call(w, uintptr(unsafe.Pointer(&pid)))
	}
	return pid
}

func qgGame() quickWindow {
	w, _, _ := qgForeground.Call()
	if w == 0 {
		return quickWindow{}
	}
	var title [96]uint16
	n, _, _ := qgTitle.Call(w, uintptr(unsafe.Pointer(&title[0])), uintptr(len(title)))
	if n == 0 || !quickGameTitle(syscall.UTF16ToString(title[:])) {
		return quickWindow{}
	}
	pid := qgWindowPID(w)
	if pid == 0 {
		return quickWindow{}
	}
	return quickWindow{w, pid}
}

func qgSequenceNumber() uint32 {
	seq, _, _ := qgSequence.Call()
	return uint32(seq)
}

func qgDown(vk uintptr) bool {
	state, _, _ := qgPressed.Call(vk)
	return state&0x8000 != 0
}

// The open clipboard prevents a different owner from replacing the data
// between the freshness check and our single read. On contention fail without
// retrying. No clipboard data of any other format is requested.
func qgReadOnce(g *quickGate, r quickRead, cancel <-chan struct{}) string {
	const unicodeText = 13 // CF_UNICODETEXT
	if time.Since(r.at) > quickCopyExpiry {
		return ""
	}
	select {
	case <-cancel:
		return ""
	default:
	}
	if ok, _, _ := qgOpen.Call(0); ok == 0 {
		return ""
	}
	defer qgClose.Call()
	var foreground quickWindow
	var owner uint32
	if r.game.handle != 0 {
		foreground = qgGame()
		h, _, _ := qgOwner.Call()
		owner = qgWindowPID(h)
	}
	seq := qgSequenceNumber()
	if !g.claim(time.Now(), r, foreground, owner, seq) {
		return ""
	}
	if ok, _, _ := qgIsFormat.Call(unicodeText); ok == 0 {
		return ""
	}
	select {
	case <-cancel:
		return ""
	default:
	}
	h, _, _ := qgGet.Call(unicodeText)
	if h == 0 {
		return ""
	}
	size, _, _ := qgSize.Call(h)
	if size < 4 || size > 64<<10 {
		return ""
	}
	addr, _, _ := qgGlobalLock.Call(h)
	if addr == 0 {
		return ""
	}
	defer qgGlobalUnlock.Call(h)
	// The web item editor accepts 12,000 UTF-16 code units. Bounded
	// conversion avoids following an unterminated foreign data block.
	units := min(size/2, 12001)
	buf := make([]byte, units*3)
	defer clear(buf)
	n, _, _ := qgConvert.Call(65001, 0, addr, units, uintptr(unsafe.Pointer(&buf[0])), uintptr(len(buf)), 0, 0)
	if n == 0 {
		return ""
	}
	end := bytes.IndexByte(buf[:n], 0)
	if end < 1 || seq != qgSequenceNumber() || time.Since(r.at) > quickCopyExpiry {
		return ""
	}
	if r.game.handle != 0 && r.game != qgGame() {
		return ""
	}
	return string(buf[:end])
}

func startQuickGear(key string, deliver func(string)) (func(), error) {
	if deliver == nil {
		return nil, errors.New("아이템 비교를 받을 창이 없습니다.")
	}
	shortcut := quickShortcutFor(key)
	if shortcut.vk == 0 {
		return nil, errors.New("보조 단축키를 Alt+Shift+G, F9, F10 중에서 선택하세요.")
	}
	const (
		hotkeyID = 0x4721
		wmHotkey = 0x0312
	)
	cancel := make(chan struct{})
	done := make(chan struct{})
	ready := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		defer close(done)
		register := qgUser.NewProc("RegisterHotKey")
		unregister := qgUser.NewProc("UnregisterHotKey")
		tickCount := qgKernel.NewProc("GetTickCount")
		if ok, _, _ := register.Call(0, hotkeyID, shortcut.modifiers, shortcut.vk); ok == 0 {
			ready <- errors.New(shortcut.label + " 등록에 실패했습니다. 다른 앱이나 Windows가 사용 중일 수 있습니다. 다른 보조 단축키를 선택하세요.")
			return
		}
		defer unregister.Call(0, hotkeyID)
		notices := make(chan qgCard, 1)
		qgSink.Lock()
		if qgSink.updates != nil {
			qgSink.Unlock()
			ready <- errors.New("이미 다른 창에서 아이템 비교 단축키를 사용 중입니다.")
			return
		}
		qgSink.updates = notices
		qgSink.Unlock()
		var panel qgPanel
		defer func() {
			qgSink.Lock()
			qgSink.updates = nil
			qgSink.Unlock()
			panel.dismiss()
		}()
		gate := quickGate{initial: qgSequenceNumber()}
		ticker := time.NewTicker(12 * time.Millisecond)
		defer ticker.Stop()
		ready <- nil
		send := func(text string) {
			select {
			case <-cancel:
				return
			default:
				deliver(text)
			}
		}
		for {
			select {
			case <-cancel:
				return
			case card := <-notices:
				panel.show(card)
			case <-ticker.C:
			}
			select {
			case <-cancel:
				return
			default:
			}
			if panel.window != 0 && time.Now().After(panel.until) {
				panel.dismiss()
			}
			panel.pump()
			var msg qgMessage
			ok, _, _ := qgPeek.Call(uintptr(unsafe.Pointer(&msg)), 0, wmHotkey, wmHotkey, 1)
			if ok != 0 && msg.message == wmHotkey && msg.wParam == hotkeyID && shortcut.matches(msg.lParam) {
				now, _, _ := tickCount.Call()
				if uint32(now)-msg.stamp > uint32(quickCopyExpiry/time.Millisecond) {
					send("")
				} else {
					send(qgReadOnce(&gate, gate.manual(time.Now()), cancel))
				}
				continue
			}
			w := qgGame()
			ctrl := w.handle != 0 && qgDown(0x11) // VK_CONTROL
			combo := ctrl && qgDown('C')
			now := time.Now()
			if gate.observe(now, w, ctrl, combo, qgSequenceNumber) {
				send("")
			}
			if req, ok := gate.due(now); ok {
				send(qgReadOnce(&gate, req, cancel))
			}
		}
	}()
	if err := <-ready; err != nil {
		<-done
		return nil, err
	}
	return sync.OnceFunc(func() { close(cancel); <-done }), nil
}

// Display results on the same OS thread as the shortcut. At most one
// non-activating window exists, and stopping the service destroys it.
type qgCard struct{ title, body, tone, heading string }

var qgSink struct {
	sync.Mutex
	updates chan qgCard
}

func showQuickGear(title, body, tone, heading string) {
	qgSink.Lock()
	defer qgSink.Unlock()
	if qgSink.updates == nil {
		return
	}
	select {
	case <-qgSink.updates:
	default:
	}
	qgSink.updates <- qgCard{title, body, tone, heading}
}

type qgRect struct{ left, top, right, bottom int32 }
type qgMonitor struct {
	size       uint32
	full, work qgRect
	flags      uint32
}
type qgClass struct {
	size, style                        uint32
	proc                               uintptr
	classBytes, windowBytes            int32
	instance, icon, cursor, background uintptr
	menu, name                         *uint16
	iconSmall                          uintptr
}
type qgPaint struct {
	dc                 uintptr
	erase              int32
	rect               qgRect
	restore, incUpdate int32
	reserved           [32]byte
}
type qgPanel struct {
	window uintptr
	until  time.Time
}

var (
	qgClassName, _ = syscall.UTF16PtrFromString("ExileGuide_QuickGear_Notice")
	qgInstance     = sync.OnceValue(func() uintptr {
		instance, _, _ := qgKernel.NewProc("GetModuleHandleW").Call(0)
		if instance == 0 {
			return 0
		}
		class := qgClass{instance: instance, name: qgClassName, proc: syscall.NewCallback(qgWndProc)}
		class.size = uint32(unsafe.Sizeof(class))
		atom, _, _ := qgUser.NewProc("RegisterClassExW").Call(uintptr(unsafe.Pointer(&class)))
		if atom == 0 {
			return 0
		}
		return instance
	})
	qgCards    sync.Map // HWND -> card (only while the panel is visible)
	qgDispatch = qgUser.NewProc("DispatchMessageW")
	qgDefault  = qgUser.NewProc("DefWindowProcW")
)

func (p *qgPanel) dismiss() {
	if p.window != 0 {
		qgUser.NewProc("DestroyWindow").Call(p.window)
		qgCards.Delete(p.window)
		p.window = 0
	}
}

func (p *qgPanel) pump() {
	if p.window == 0 {
		return
	}
	var msg qgMessage
	for i := 0; i < 8; i++ {
		// Dispatch messages for our own notice only. Thread-level
		// WM_HOTKEY remains in the queue for the separate handler.
		ok, _, _ := qgPeek.Call(uintptr(unsafe.Pointer(&msg)), p.window, 0, 0, 1)
		if ok == 0 {
			return
		}
		qgDispatch.Call(uintptr(unsafe.Pointer(&msg)))
	}
}

func (p *qgPanel) show(card qgCard) {
	p.dismiss()
	instance := qgInstance()
	if instance == 0 {
		return
	}
	target, _, _ := qgForeground.Call()
	monitor, _, _ := qgUser.NewProc("MonitorFromWindow").Call(target, 2)
	var info qgMonitor
	info.size = uint32(unsafe.Sizeof(info))
	if ok, _, _ := qgUser.NewProc("GetMonitorInfoW").Call(monitor, uintptr(unsafe.Pointer(&info))); ok == 0 {
		return
	}
	width := min(432, info.work.right-info.work.left-32)
	height := min(214, info.work.bottom-info.work.top-32)
	if width < 180 || height < 90 {
		return
	}
	x, y := info.work.right-width-16, info.work.top+16
	const (
		noActivate  = 0x08000000
		toolWindow  = 0x80
		topmost     = 0x08
		layered     = 0x80000
		transparent = 0x20
		popup       = 0x80000000
	)
	h, _, _ := qgUser.NewProc("CreateWindowExW").Call(
		noActivate|toolWindow|topmost|layered|transparent, uintptr(unsafe.Pointer(qgClassName)), 0, popup,
		uintptr(x), uintptr(y), uintptr(width), uintptr(height), 0, 0, instance, 0)
	if h == 0 {
		return
	}
	p.window = h
	p.until = time.Now().Add(7500 * time.Millisecond)
	qgCards.Store(h, card)
	// A layered transparent window lets pointer events pass through.
	if ok, _, _ := qgUser.NewProc("SetLayeredWindowAttributes").Call(h, 0, 246, 2); ok == 0 {
		p.dismiss()
		return
	}
	qgUser.NewProc("ShowWindow").Call(h, 4) // SW_SHOWNOACTIVATE
	qgUser.NewProc("UpdateWindow").Call(h)
}

func qgWndProc(hwnd, msg, wp, lp uintptr) uintptr {
	switch msg {
	case 0x84:
		return ^uintptr(0) // WM_NCHITTEST: HTTRANSPARENT
	case 0x21:
		return 3 // WM_MOUSEACTIVATE: MA_NOACTIVATE
	case 0x14:
		return 1 // WM_ERASEBKGND
	case 0x0f: // WM_PAINT
		var paint qgPaint
		dc, _, _ := qgUser.NewProc("BeginPaint").Call(hwnd, uintptr(unsafe.Pointer(&paint)))
		if card, ok := qgCards.Load(hwnd); ok && dc != 0 {
			var rect qgRect
			qgUser.NewProc("GetClientRect").Call(hwnd, uintptr(unsafe.Pointer(&rect)))
			qgDraw(dc, rect, card.(qgCard))
		}
		qgUser.NewProc("EndPaint").Call(hwnd, uintptr(unsafe.Pointer(&paint)))
		return 0
	}
	r, _, _ := qgDefault.Call(hwnd, msg, wp, lp)
	return r
}

func qgDraw(dc uintptr, r qgRect, card qgCard) {
	// COLORREF stores red in the low byte.
	accent := uintptr(0xf2c898)
	switch card.tone {
	case "good":
		accent = 0xb2e169
	case "warn":
		accent = 0x81c5ff
	}
	remove := qgGDI.NewProc("DeleteObject")
	fill := func(rect qgRect, color uintptr) {
		brush, _, _ := qgGDI.NewProc("CreateSolidBrush").Call(color)
		if brush == 0 {
			return
		}
		qgUser.NewProc("FillRect").Call(dc, uintptr(unsafe.Pointer(&rect)), brush)
		remove.Call(brush)
	}
	fill(r, 0x261d12)
	fill(qgRect{0, 0, 5, r.bottom}, accent)
	qgGDI.NewProc("SetBkMode").Call(dc, 1)
	face, _ := syscall.UTF16PtrFromString("Malgun Gothic")
	draw := func(text string, rect qgRect, size int, weight, color, flags uintptr) {
		ptr, err := syscall.UTF16PtrFromString(text)
		if err != nil {
			return
		}
		font, _, _ := qgGDI.NewProc("CreateFontW").Call(uintptr(-size), 0, 0, 0, weight, 0, 0, 0, 1, 0, 0, 5, 0, uintptr(unsafe.Pointer(face)))
		if font == 0 {
			return
		}
		selectObj := qgGDI.NewProc("SelectObject")
		old, _, _ := selectObj.Call(dc, font)
		qgGDI.NewProc("SetTextColor").Call(dc, color)
		qgUser.NewProc("DrawTextW").Call(dc, uintptr(unsafe.Pointer(ptr)), ^uintptr(0), uintptr(unsafe.Pointer(&rect)), flags|0x800|0x8000)
		selectObj.Call(dc, old)
		remove.Call(font)
	}
	draw(card.heading, qgRect{21, 12, r.right - 18, 32}, 13, 500, 0xbba695, 0x20)
	draw(card.title, qgRect{20, 34, r.right - 18, 64}, 20, 700, accent, 0x20)
	draw(card.body, qgRect{21, 69, r.right - 18, r.bottom - 10}, 15, 400, 0xf2e8e0, 0x10|0x2000)
}
