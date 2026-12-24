import Cocoa
import Carbon.HIToolbox
import WebKit

private let testing = CommandLine.arguments.contains("--self-test")

private enum GearBinding: String {
    case optionShiftG = "enable", f9 = "enable-F9", f10 = "enable-F10"
    var name: String {
        switch self {
        case .optionShiftG: return "⌥⇧G"
        case .f9: return "F9"
        case .f10: return "F10"
        }
    }
    var keyCode: UInt32 {
        switch self {
        case .optionShiftG: return UInt32(kVK_ANSI_G)
        case .f9: return UInt32(kVK_F9)
        case .f10: return UInt32(kVK_F10)
        }
    }
    var modifiers: UInt32 { self == .optionShiftG ? UInt32(optionKey | shiftKey) : 0 }
}

// Register only the selected shortcut. Carbon dispatches hot-key notifications on
// the application event target without observing any other keyboard input.
private final class GearShortcut {
    private static let signature: OSType = 0x50473247
    private var registration: EventHotKeyRef?
    private var handler: EventHandlerRef?
    private var pressed = false
    private var action: (() -> Void)?
    private(set) var binding: GearBinding = .optionShiftG
    var enabled: Bool { registration != nil }

    func register(_ binding: GearBinding, action: @escaping () -> Void) -> Bool {
        guard !testing, !enabled, let target = GetApplicationEventTarget() else { return false }
        var types = [kEventHotKeyPressed, kEventHotKeyReleased].map {
            EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32($0))
        }
        let callback: EventHandlerUPP = { _, event, context in
            guard let event = event, let context = context else { return OSStatus(eventNotHandledErr) }
            var key = EventHotKeyID()
            guard GetEventParameter(event, OSType(kEventParamDirectObject), OSType(typeEventHotKeyID),
                                    nil, MemoryLayout<EventHotKeyID>.size, nil, &key) == noErr,
                  key.signature == GearShortcut.signature else { return OSStatus(eventNotHandledErr) }
            let shortcut = Unmanaged<GearShortcut>.fromOpaque(context).takeUnretainedValue()
            guard key.id == shortcut.binding.keyCode else { return OSStatus(eventNotHandledErr) }
            let down = GetEventKind(event) == UInt32(kEventHotKeyPressed)
            if shortcut.pressed != down {
                shortcut.pressed = down
                if down && shortcut.enabled { shortcut.action?() }
            }
            return noErr
        }
        guard InstallEventHandler(target, callback, types.count, &types,
                                  Unmanaged.passUnretained(self).toOpaque(), &handler) == noErr else { return false }
        let key = EventHotKeyID(signature: GearShortcut.signature, id: binding.keyCode)
        guard RegisterEventHotKey(binding.keyCode, binding.modifiers, key, target,
                                  OptionBits(kEventHotKeyExclusive), &registration) == noErr else {
            unregister()
            return false
        }
        self.binding = binding
        self.action = action
        return true
    }

    func unregister() {
        action = nil
        pressed = false
        if let key = registration { UnregisterEventHotKey(key) }
        if let token = handler { RemoveEventHandler(token) }
        registration = nil
        handler = nil
    }
}

// Reject arbitrary clipboard strings in native code, before WebKit sees them.
private enum GearText {
    static let korean: Set<String> = [
        "활","쇠뇌","석궁","마법봉","셉터","지팡이","단검","창","육척봉","덫","부적",
        "한손 검","양손 검","한손 철퇴","양손 철퇴","갑옷","장갑","장화","투구","반지","목걸이",
        "허리띠","화살통","버클러","집중구","거대 방패","문양 방패","타지","방패","신발","몸통 방어구"
    ]
    static let english: Set<String> = [
        "bows","crossbows","wands","sceptres","staves","daggers","spears","quarterstaves","traps","talismans",
        "one hand swords","two hand swords","one hand maces","two hand maces","body armours","gloves","boots",
        "helmets","rings","amulets","belts","quivers","bucklers","foci","tower shields","crest shields","targes","shields",
        "bow","crossbow","ring","amulet","belt","quiver","helmet","wand","staff","sceptre","scepters","spear",
        "dagger","quarterstaff","focus","body armour","body armors","shield"
    ]
    static func accepts(_ text: String) -> Bool {
        guard text.utf16.count <= 12000,
              text.range(of: #"[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]|\d{10}"#, options: .regularExpression) == nil else { return false }
        let lines = text.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        let namePattern = #"^[\p{L}\p{M}\d][\p{L}\p{M}\d ',’·.()\-]{0,69}$"#
        guard lines.count >= 5, !lines.contains(where: { $0.utf16.count > 600 }),
              let separator = lines.firstIndex(of: "--------"), (3...4).contains(separator),
              lines[2..<separator].allSatisfy({ $0.range(of: namePattern, options: .regularExpression) != nil }),
              lines[(separator+1)...].contains(where: { !$0.isEmpty && $0 != "--------" }) else { return false }
        let fields = lines.prefix(2).map { line in
            line.split(separator: ":", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces).lowercased() }
        }
        guard fields.allSatisfy({ $0.count == 2 }) else { return false }
        let item = fields[0], rarity = fields[1]
        if item[0] == "item class" {
            let normalized = item[1].replacingOccurrences(of: #"^(one|two)[ -]handed "#, with: "$1 hand ", options: .regularExpression)
            return english.contains(normalized) && rarity[0] == "rarity" &&
                   ["normal","magic","rare","unique"].contains(rarity[1])
        }
        return ["아이템종류","아이템유형","아이템분류","아이템클래스"].contains(item[0].replacingOccurrences(of: " ", with: "")) &&
               korean.contains(item[1]) && ["등급","희귀도","아이템희귀도"].contains(rarity[0].replacingOccurrences(of: " ", with: "")) &&
               ["일반","마법","희귀","고유"].contains(rarity[1])
    }
}

private final class GearPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    init(title: String, body: String, tone: String, headingText: String) {
        let accent: NSColor = tone == "good" ? .systemMint : tone == "warn" ? .systemOrange : .systemTeal
        let area = (NSScreen.main ?? NSScreen.screens.first)?.visibleFrame ?? NSRect(x: 0, y: 0, width: 800, height: 600)
        let width = min(394, area.width - 40)
        func label(_ text: String, font: NSFont, color: NSColor, lines: Int) -> NSTextField {
            let field = NSTextField(wrappingLabelWithString: text)
            field.font = font
            field.textColor = color
            field.maximumNumberOfLines = lines
            field.lineBreakMode = .byWordWrapping
            let bounds = NSRect(x: 0, y: 0, width: width-36, height: 500)
            field.frame.size = NSSize(width: bounds.width, height: ceil(field.cell!.cellSize(forBounds: bounds).height)+2)
            return field
        }
        let heading = label(headingText, font: .systemFont(ofSize: 12, weight: .medium), color: accent, lines: 1)
        let name = label(title, font: .systemFont(ofSize: 17, weight: .semibold), color: .white, lines: 2)
        let detail = label(body, font: .systemFont(ofSize: 14), color: NSColor(white: 0.89, alpha: 1), lines: 7)
        let height = heading.frame.height + name.frame.height + detail.frame.height + 44
        let box = NSRect(x: area.maxX-width-20, y: area.maxY-height-20, width: width, height: height)
        super.init(contentRect: box, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        isReleasedWhenClosed = false
        isFloatingPanel = true
        level = .floating
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient, .ignoresCycle]
        hidesOnDeactivate = false
        canHide = false
        ignoresMouseEvents = true
        isExcludedFromWindowsMenu = true
        isOpaque = false
        hasShadow = true
        backgroundColor = .clear
        let card = NSView(frame: NSRect(origin: .zero, size: box.size))
        card.wantsLayer = true
        card.layer?.backgroundColor = NSColor(calibratedRed: 0.055, green: 0.083, blue: 0.105, alpha: 0.98).cgColor
        card.layer?.borderColor = accent.withAlphaComponent(0.56).cgColor
        card.layer?.borderWidth = 1
        card.layer?.cornerRadius = 13
        var y: CGFloat = 15
        for field in [detail, name, heading] {
            field.setFrameOrigin(NSPoint(x: 18, y: y))
            card.addSubview(field)
            y += field.frame.height + 7
        }
        contentView = card
    }
}

private final class GuideApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    private let service = Process()
    private let lifetime = Pipe()
    private var window: NSWindow!
    private var view: WKWebView!
    private var origin: URL?
    private var stopping = false
    private var finished = false
    private let gearShortcut = GearShortcut()
    private var gearPanel: GearPanel?
    private var gearChangeCount = 0
    private var gearRequest = 0
    private var language = ""
    private var strings: [String: String] = [:]
    private var appName: String { text("app") }

    private func text(_ id: String, key: String = "") -> String {
        let value = strings[id] ?? Bundle.main.localizedString(forKey: id, value: nil, table: "Native")
        return value.replacingOccurrences(of: "{key}", with: key)
    }

    // Only packaged locale codes may select a resource. Changing language
    // never registers a shortcut, reads the pasteboard or initiates printing.
    private func setLanguage(_ code: String) {
        guard language != code,
              let codes = Bundle.main.infoDictionary?["CFBundleLocalizations"] as? [String],
              codes.contains(code),
              let file = Bundle.main.resourceURL?.appendingPathComponent(code + ".lproj/Native.strings"),
              let data = try? Data(contentsOf: file),
              let labels = try? PropertyListDecoder().decode([String: String].self, from: data),
              labels["app"] != nil else { return }
        strings = labels
        language = code
        guard window != nil else { return }
        setupMenu()
        updateTitle()
        gearRequest &+= 1
        gearPanel?.orderOut(nil)
        gearPanel = nil
        publishShortcutStatus(gearShortcut.enabled ? shortcutMessage(gearShortcut.binding) : "")
    }

    private func updateTitle() {
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        window.title = appName + " " + version + " · PoE 2"
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        setLanguage(testing ? "ko" : (Bundle.main.preferredLocalizations.first ?? "ko"))
        setupMenu()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        // Keep the one-use gesture in an isolated content world. A page
        // script cannot forge it by posting a message or calling click().
        let gesture = """
        let expires = 0, command = '';
        document.addEventListener('click', event => {
            if (!event.isTrusted) return;
            command = event.target.closest?.('#quickGearToggle') ? 'quickGear' :
                event.target.closest?.('#volleySheet [data-volley-print]') ? 'printVolley' : '';
            expires = performance.now() + 1500;
        }, true);
        window.consumeAppGesture = name => {
            const allowed = command === name && performance.now() < expires;
            expires = 0;
            return allowed;
        };
        """
        config.userContentController.addUserScript(WKUserScript(source: gesture, injectionTime: .atDocumentStart,
                                                                forMainFrameOnly: true, in: .defaultClient))
        config.userContentController.add(self, name: "printVolley")
        config.userContentController.add(self, name: "quickGear")
        config.userContentController.add(self, name: "language")
        view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        let frame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 820)
        let size = NSSize(width: min(1360,frame.width-36), height: min(930,frame.height-64))
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size), styleMask: [.titled,.closable,.miniaturizable,.resizable], backing: .buffered, defer: false)
        updateTitle()
        window.minSize = NSSize(width: 730, height: 510)
        window.isReleasedWhenClosed = false
        window.appearance = NSAppearance(named: .darkAqua)
        window.contentView = view
        view.underPageBackgroundColor = NSColor(red: 0.04, green: 0.06, blue: 0.08, alpha: 1)
        window.center()
        if !testing {
            window.setFrameAutosaveName("GuideMainWindow")
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
        }
        let output = Pipe()
        service.executableURL = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/GuideServer")
        service.arguments = ["-no-open","-parent-pipe"] + (testing ? ["-temporary","-offline"] : [])
        service.standardInput = lifetime
        service.standardOutput = output
        service.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, !self.stopping else { return }
                if testing && !self.finished { self.fail(self.text("serviceStopped")) }
                else { NSApp.terminate(nil) }
            }
        }
        do { try service.run() }
        catch { fail(text("serviceFailed")); return }
        DispatchQueue.global().async {
            let first = output.fileHandleForReading.availableData
            let address = String(data: first, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
            DispatchQueue.main.async { [weak self] in
                guard let self = self, !self.stopping else { return }
                guard let address = address, let url = URL(string: address), url.scheme == "http",
                      url.host == "127.0.0.1", url.port != nil, url.path == "/" else {
                    self.fail(self.text("addressFailed")); return
                }
                self.origin = url
                self.view.load(URLRequest(url: url))
            }
        }
        if testing {
            DispatchQueue.main.asyncAfter(deadline: .now()+40) { [weak self] in
                self?.fail("화면 검사 시간 초과")
            }
        }
    }
    private func setupMenu() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let entry = NSMenuItem()
            let result = NSMenu(title: title)
            bar.addItem(entry)
            entry.submenu = result
            return result
        }
        let app = menu(appName)
        app.addItem(withTitle: text("hide"), action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: text("quit"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu(text("edit"))
        for (title, action, key) in [("undo","undo:","z"),("redo","redo:","Z"),("cut","cut:","x"),("copy","copy:","c"),("paste","paste:","v"),("selectAll","selectAll:","a")] {
            edit.addItem(withTitle: text(title), action: Selector(action), keyEquivalent: key)
        }
        let win = menu(text("window"))
        win.addItem(withTitle: text("minimize"), action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        win.addItem(withTitle: text("close"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        stopGearShortcut()
        view.configuration.userContentController.removeScriptMessageHandler(forName: "printVolley")
        view.configuration.userContentController.removeScriptMessageHandler(forName: "quickGear")
        view.configuration.userContentController.removeScriptMessageHandler(forName: "language")
        try? lifetime.fileHandleForWriting.close()
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let source = message.frameInfo.securityOrigin
        let name = message.name
        guard !stopping, let command = message.body as? String,
              message.webView === view, message.frameInfo.isMainFrame, let origin = origin, view.url == origin,
              source.protocol == origin.scheme, source.host == origin.host, source.port == origin.port else { return }
        if name == "language" {
            setLanguage(command)
            return
        }
        guard !testing, (name == "printVolley" && command == "print") ||
              (name == "quickGear" && (command == "disable" || GearBinding(rawValue: command) != nil)) else { return }
        view.callAsyncJavaScript("return window.consumeAppGesture(name)", arguments: ["name": name], in: nil, in: .defaultClient) { [weak self] result in
            guard let self = self, case .success(let allowed) = result, allowed as? Bool == true,
                  !self.stopping, self.view.url == origin, self.window.isKeyWindow,
                  self.window.attachedSheet == nil else { return }
            if name == "quickGear" {
                self.setGearShortcut(GearBinding(rawValue: command))
                return
            }
            let info = NSPrintInfo.shared.copy() as! NSPrintInfo
            info.jobDisposition = .spool
            info.horizontalPagination = .fit
            info.verticalPagination = .automatic
            info.isVerticallyCentered = false
            let operation = self.view.printOperation(with: info)
            operation.jobTitle = self.text("print")
            operation.showsPrintPanel = true
            operation.runModal(for: self.window, delegate: nil, didRun: nil, contextInfo: nil)
        }
    }
    private func stopGearShortcut() {
        gearShortcut.unregister()
        gearChangeCount = 0
        gearRequest &+= 1
        gearPanel?.orderOut(nil)
        gearPanel = nil
    }
    private func shortcutMessage(_ binding: GearBinding) -> String {
        let note = binding == .optionShiftG ? "" : " " + text("fnNote")
        return text("shortcutOn", key: binding.name) + note
    }
    private func setGearShortcut(_ binding: GearBinding?) {
        guard !testing, !stopping, let origin = origin, view.url == origin else { return }
        let message: String
        stopGearShortcut()
        if let binding = binding, gearShortcut.register(binding, action: { [weak self] in self?.checkCopiedGear() }) {
            // No text is read on enable. Do not retain a system-wide observer.
            gearChangeCount = NSPasteboard.general.changeCount
            message = shortcutMessage(binding)
        } else if let binding = binding {
            message = text("shortcutFailed", key: binding.name)
        } else {
            message = text("shortcutOff")
        }
        publishShortcutStatus(message)
    }
    private func publishShortcutStatus(_ message: String) {
        view.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('quickgear-status',{detail:{enabled,message}}))",
                                 arguments: ["enabled": gearShortcut.enabled, "message": message], in: nil, in: .page)
    }
    private func showGear(_ title: String, _ body: String, _ tone: String = "neutral") {
        guard !testing, !stopping, gearShortcut.enabled else { return }
        gearPanel?.orderOut(nil)
        let panel = GearPanel(title: String(title.prefix(72)), body: String(body.prefix(300)), tone: tone,
                              headingText: text("quickHeading", key: gearShortcut.binding.name))
        gearPanel = panel
        panel.orderFrontRegardless()
        DispatchQueue.main.asyncAfter(deadline: .now()+7.5) { [weak self, weak panel] in
            guard let self = self, let panel = panel, self.gearPanel === panel else { return }
            panel.orderOut(nil)
            self.gearPanel = nil
        }
    }
    private func checkCopiedGear() {
        guard !testing, !stopping, gearShortcut.enabled, let origin = origin, view.url == origin, !view.isLoading else { return }
        gearRequest &+= 1
        let request = gearRequest
        let clipboard = NSPasteboard.general
        let count = clipboard.changeCount
        guard count != gearChangeCount else {
            showGear(self.text("copyAgain"), self.text("copyHint", key: gearShortcut.binding.name))
            return
        }
        gearChangeCount = count
        guard let text = clipboard.string(forType: .string), clipboard.changeCount == count else {
            showGear(self.text("pasteFailed"), self.text("pasteHint"), "warn")
            return
        }
        guard GearText.accepts(text) else {
            showGear(self.text("itemFormat"), self.text("formatHint"), "warn")
            return
        }
        guard gearRequest == request, gearShortcut.enabled, view.url == origin else { return }
        view.callAsyncJavaScript("return window.quickGearEvaluate(text)", arguments: ["text": text], in: nil, in: .page) { [weak self] result in
            guard let self = self, self.gearRequest == request, self.gearShortcut.enabled, self.view.url == origin else { return }
            guard case .success(let value) = result, let fields = value as? [String: Any],
                  let title = fields["title"] as? String, !title.isEmpty,
                  let body = fields["body"] as? String, !body.isEmpty,
                  let tone = fields["tone"] as? String, ["good", "warn", "neutral"].contains(tone) else {
                self.showGear(self.text("checkFailed"), self.text("checkHint"), "warn")
                return
            }
            self.showGear(title, body, tone)
        }
    }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        stopGearShortcut()
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url == origin && action.targetFrame?.isMainFrame == true {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        if action.navigationType == .linkActivated, url.scheme == "https", let host = url.host,
           ["www.pathofexile.com","github.com","poe2db.tw","repoe-fork.github.io","creativecommons.org","timesaver.gg"].contains(host) {
            NSWorkspace.shared.open(url)
        }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { fail(text("pageFailed")) }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        stopGearShortcut()
        if !stopping { webView.reload() }
    }
    private func fail(_ message: String) {
        if stopping { return }
        stopping = true
        if testing {
            fputs(message+"\n",stderr)
            try? lifetime.fileHandleForWriting.close()
            exit(1)
        }
        let alert = NSAlert()
        alert.messageText = appName
        alert.informativeText = message
        alert.runModal()
        NSApp.terminate(nil)
    }
    // Built-in smoke check uses a temporary, offline profile in this app's WebView.
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard testing else { return }
        let bow = "아이템 종류: 활\n희귀도: 희귀\n연습 활\n--------\n물리 피해: 100-200\n치명타 명중 확률: 5%\n초당 공격 횟수: 1.5\n--------\n아이템 레벨: 75\n--------\n공격 속도 12% 증가"
        let boots = "Item Class: Boots\r\nRarity: Rare\r\nExample\r\n--------\r\nItem Level: 72\r\n--------\r\n25% increased Movement Speed"
        guard !gearShortcut.enabled, GearBinding(rawValue: "enable") == .optionShiftG,
              GearBinding(rawValue: "enable-F9")?.keyCode == UInt32(kVK_F9),
              GearBinding(rawValue: "enable-F10")?.keyCode == UInt32(kVK_F10),
              GearBinding(rawValue: "enable-F11") == nil,
              GearText.accepts(bow), GearText.accepts(boots),
              GearText.accepts(bow.replacingOccurrences(of: "종류", with: "분류").replacingOccurrences(of: "희귀도", with: "등급")),
              !GearText.accepts("plain text"), !GearText.accepts("prefix\n" + boots),
              !GearText.accepts(boots.replacingOccurrences(of: "Boots", with: "Currency")),
              !GearText.accepts(bow.replacingOccurrences(of: "--------", with: "---")),
              !GearText.accepts(bow + String(repeating: "가", count: 12001)) else {
            fail("장비 형식 검사 실패")
            return
        }
        let script = """
        const get = s => document.querySelector(s);
        for(let i=0; i<100 && !get('.hero'); i++) await new Promise(resolve=>setTimeout(resolve,100));
        const click = s => get(s).click();
        // WKWebView's native popup can ignore the specified height and inset.
        const checkSelect = (selector, minStart) => {
            const element = get(selector);
            const css = getComputedStyle(element);
            if (element.offsetHeight < 38 || parseFloat(css.paddingInlineStart) < minStart ||
                parseFloat(css.paddingInlineEnd) < 26 || css.backgroundImage === 'none' ||
                css.webkitAppearance !== 'none') throw Error('Select layout '+selector);
        };
        checkSelect('#language', 33);
        checkSelect('.lab-config select', 5);
        click('nav [data-page=planner]');
        checkSelect('#role', 10);
        click('nav [data-page=home]');
        if(!get('h1')?.textContent.includes('번개 화살')) throw Error(document.body.innerText.slice(0,100));
        click('.fd-menu [data-find-build=tags]');
        if(document.querySelectorAll('[data-fcategory]').length < 8 ||
           document.querySelectorAll('[data-ftag]').length < 79) throw Error('Missing tag controls');
        const tagSearch = get('#finderTagSearch');
        tagSearch.value = 'electrocution';
        tagSearch.dispatchEvent(new Event('input'));
        if(get('[data-ftag=electrocute]').hidden || !get('[data-ftag=shock]').hidden)
            throw Error('Bilingual tag search');
        click('[data-faction=clear-query]');
        click('[data-fcategory=activation]');
        click('[data-ftag=buff]');
        click('[data-fskill=Emergency_Reload]');
        if(!get('#fdPreview [data-kind=gem]')) throw Error('Buff tag');
        click('[data-faction=example]');
        click('[data-fcategory=combat]');
        click('[data-ftag=melee]');
        checkSelect('#finderRole', 5);
        if(get('#finderRole').value!=='Warrior' || get('#finderApply').disabled ||
            !get('#fdPreview .fd-recs details') || document.querySelectorAll('.fd-tags [aria-pressed=true]').length!==2)
            throw Error('Combined build finder');
        click('[data-faction=clear]');
        if(get('[data-ftag=impale]').hidden) click('[data-fcategory=status]');
        click('[data-ftag=impale]');
        click('[data-ftag=armour-break]');
        click('[data-fskill=High_Velocity_Rounds]');
        const reasons = get('#fdPreview').innerText;
        if(!get('#fdPreview [data-kind=support]') || !get('#fdPreview [data-kind=benefit]') ||
            !reasons.includes('꿰뚫기 보조') || !reasons.includes('완전히 파괴된') ||
            get('[data-fskill=Armour_Breaker]') || get('#finderApply').disabled)
            throw Error('Impale and Armour Break filters');
        click('#dialog [data-do=close]');
        await new Promise(resolve=>setTimeout(resolve,60));
        click('.lab-tabs [data-guide=efficiency]');
        checkSelect('#efA', 5);
        if(!get('#efVerdict').textContent.includes('B 우세') ||
           !get('[data-equal=localFlat]') || !get('[data-es-pick]') ||
           !get('.ef-axis b').textContent.includes('20')) throw Error('Efficiency example');
        get('#efAvalue').value = '20';
        get('#efAvalue').dispatchEvent(new Event('input'));
        if(!get('#efVerdict').textContent.includes('A 우세')) throw Error('Efficiency recomputation');
        click('#efGear');
        if(get('[data-dps=itemA]').value) throw Error('Practice weapon leaked into item A');
        click('.lab-tabs [data-guide=summary]');
        click('[data-do=volley]');
        if(document.querySelectorAll('#volleyAnalysis .gem-pick').length !== 5) throw Error('offline volley lesson');
        click('#volleyApply');
        for(let i=0; i<100 && !get('.allocation'); i++) await new Promise(resolve=>setTimeout(resolve,100));
        if(document.querySelectorAll('.all-steps button').length !== 113 || !get('.allocation').textContent.includes('일반 3 / 3개')) throw Error('volley passives');
        click('[data-branch=Ranger1]');
        if(document.querySelectorAll('.all-steps button').length !== 8 || !get('.allocation').textContent.includes('전직 2 / 2개')) throw Error('volley ascendancy');
        click('[data-do=leaveVolley]');
        if(!get('h1').textContent.includes('번개 화살')) throw Error('restore build');
        click('[data-do=gemSettings]');
        if(get('#gemAuto').checked || get('#gemProvider').options.length !== 4) throw Error('gem settings');
        get('#gemProvider').value='ollama';
        get('#gemProvider').dispatchEvent(new Event('change'));
        if(!get('#gemKeyLabel').hidden) throw Error('local model');
        get('#gemModel').value='offline-test';
        click('#gemSave');
        for(let i=0; i<50 && !get('#gemRun'); i++) await new Promise(resolve=>setTimeout(resolve,100));
        if(!get('#gemRun')) throw Error('gem cache lookup');
        click('[data-do=pick]');
        click('[data-family="석궁"]');
        if (document.querySelectorAll('#matches .gem-tile').length !== 25) throw Error('gem list');
        click('[data-do=close]');
        click('.shortcuts [data-plan=level]');
        if(!get('.milestone')) throw Error('planner');
        click('[data-plan=diagnosis]');
        click('#demo');
        if(!get('#findings').textContent.includes('초당 소모 27')) throw Error('diagnosis');
        click('[data-plan=acts]');
        click('[data-act="5"]');
        click('[data-reward=vial]');
        click('[data-plan=craft]');
        if(!get('#craftResult .step')) throw Error('craft');
        click('[data-plan=sim]');
        if(!get('#simulation')) throw Error('simulation');
        click('nav [data-page=compare]');
        click('[data-do=armour]');
        if(!get('.verdict')) throw Error('assessment');
        click('nav [data-page=tree]');
        if(!get('canvas')) throw Error('tree');
        click('[data-branch=Ranger1]');
        if(!get('[data-node="42416"]')) throw Error('ascendancy');
        click('.build-search summary');
        click('#toxicExample');
        for(let i=0; i<100 && !get('.allocation'); i++) await new Promise(resolve=>setTimeout(resolve,100));
        if(document.querySelectorAll('.all-steps button').length !== 113) throw Error('passive budget');
        click('[data-branch=Ranger1]');
        if(document.querySelectorAll('.all-steps button').length !== 8) throw Error('ascendancy budget');
        click('nav [data-page=home]');
        click('[data-do=pick]');
        click('[data-select=Spiral_Volley]');
        const setLab = (key,value) => {
            const input = get('#lab-'+key);
            input.value=value;
            input.dispatchEvent(new Event('change',{bubbles:true}));
        };
        setLab('branch','Ranger1');
        setLab('spirit',60);
        click('[data-guide=support]');
        if(!get('[data-choice=supportIds]')) throw Error('support choices');
        click('[data-guide=spirit]');
        if(!get('[value=Combat_Frenzy]')?.checked || !get('[value=Wind_Dancer]')?.checked) throw Error('spirit choices');
        click('[data-guide=gear]');
        if(typeof window.webkit?.messageHandlers?.quickGear?.postMessage !== 'function' ||
           typeof window.quickGearEvaluate !== 'function') throw Error('macOS gear bridge');
        for(const sample of gearSamples) {
            const result = window.quickGearEvaluate(sample);
            if(typeof result?.title !== 'string' || !result.title.trim() ||
               typeof result.body !== 'string' || !result.body.trim() ||
               !['good','warn','neutral'].includes(result.tone)) throw Error('quick gear local evaluation');
        }
        click('[data-gslot=장화]');
        if(!get('[data-gear-options]').textContent.includes('이동 속도')) throw Error('gear options');
        click('[data-guide=passive]');
        click('[data-lab-fill]');
        click('#applyLocal');
        for(let i=0; i<100 && !get('.allocation'); i++) await new Promise(resolve=>setTimeout(resolve,100));
        if(!get('[data-route-goal="21537"].included') || !get('[data-route-goal="23508"].included')) throw Error('local goals');
        click('[data-do=damage]');
        const setDps = (key,value) => {
            const input = get('[data-dps="'+key+'"]');
            input.value=value;
            input.dispatchEvent(new Event('input',{bubbles:true}));
        };
        get('#dpsLevel').value='20';
        get('#dpsLevel').dispatchEvent(new Event('change',{bubbles:true}));
        click('[data-cmd=example]');
        click('[data-dps=includeGems]');
        click('[data-dps=includeTree]');
        const total = () => Number(get('#dpsTotal').textContent.replace(/,/g,''));
        if (!(Math.abs(total()-486.675)<.006)) throw Error('DPS base hit');
        click('[data-dps-tab=conditions]');
        click('[data-dps=gate-frenzy-used]');
        click('[data-dps=gate-frenzy-per]');
        setDps('charges',3);
        setDps('gainRate',2.25);
        if (!(Math.abs(total()-1606.0275)<.01)) throw Error('DPS charge fraction');
        click('[data-dps=includeTree]');
        click('[data-dps=modelCharges]');
        click('[data-dps-tab=passives]');
        if(document.querySelectorAll('[data-dps-node]').length < 121) throw Error('passive marginal DPS');
        click('[data-dps-tab=gear]');
        if(!get('#dpsGear table')) throw Error('DPS equipment swap');
        click('[data-dps-tab=test]');
        setDps('measured',1500);
        click('[data-cmd=store]');
        if(!get('#dpsHistory tbody tr')) throw Error('DPS calibration');
        if(typeof window.webkit?.messageHandlers?.printVolley?.postMessage !== 'function' ||
           !get('#volleySheet [data-volley-print]')) throw Error('macOS print bridge');
        const sheetInput = (selector,value) => {
            const input = get('#volleySheet '+selector);
            if(!input) throw Error('missing worksheet field '+selector);
            input.value=value;
            input.dispatchEvent(new Event('input',{bubbles:true}));
        };
        sheetInput('#hit0','80 120');
        sheetInput('#hit1','300 340');
        sheetInput('#hit3','550\\n570');
        if(get('#volleySheet #ratio3')?.textContent.trim() !== '5.6배') throw Error('volley hit ratio');
        sheetInput('#runs .damage','1000');
        sheetInput('#runs .time','20');
        if(get('#volleySheet #actual')?.textContent.trim() !== '50') throw Error('volley measured DPS');
        click('[data-scenario=boss]');
        if(get('#lab-focus').value!=='boss'||get('[data-dps=itemA]').value) throw Error('DPS scenario separation');
        click('footer [data-do=updates]');
        if(!get('#updateInfo')) throw Error('updates');
        get('dialog').close();
        const changeLanguage = async code => {
            const select = get('#language');
            select.value = code;
            select.dispatchEvent(new Event('change'));
            for (let i=0; i<100 && select.disabled; i++) await new Promise(resolve=>setTimeout(resolve,40));
            if (document.documentElement.lang !== code) throw Error('WebKit language switch '+code);
        };
        await changeLanguage('en');
        checkSelect('#language', 33);
        if (get('.brand strong').textContent !== 'Exile Guide') throw Error('English menu');
        await changeLanguage('ko');
        if (get('.brand strong').textContent !== '유배자 길잡이') throw Error('Korean menu');
        click('nav [data-page=library]');
        click('[data-lib=unique]');
        checkSelect('#filter', 5);
        get('#query').value = 'Quill Rain';
        get('#query').dispatchEvent(new Event('input'));
        click('#library [data-detail=Quill_Rain]');
        click('.uq-effect summary');
        click('.uq-effect[open] [data-unique-gem=Spiral_Volley]');
        if (!get('#dialogTitle').textContent.includes('나선 사격 공세')) throw Error('Unique gem link');
        click('.uq-back');
        if (!get('.uq-effect[open]') || !get('.uq-item').innerText.includes('40% 감폭')) throw Error('Unique item details');
        get('dialog').close();
        await changeLanguage('en');
        if (!get('#library [data-detail=Quill_Rain]').innerText.includes('Quill Rain')) throw Error('English unique search');
        return 'macOS WebKit UI, build finder, stat efficiency, unique items, skill links and language switching OK';
        """
        webView.callAsyncJavaScript(script, arguments: ["gearSamples": [bow,boots]], in: nil, in: .page) { [weak self] result in
            switch result {
            case .success(let value):
                guard self?.language == "en", self?.window.title.hasPrefix("Exile Guide ") == true else {
                    self?.fail("Native language switch failed")
                    return
                }
                print(value as? String ?? "OK")
                self?.finished = true
                NSApp.terminate(nil)
            case .failure(let error): self?.fail(String(describing:error))
            }
        }
    }
}
let app = NSApplication.shared
private let delegate = GuideApp()
app.setActivationPolicy(testing ? .accessory : .regular)
app.delegate = delegate
app.run()
