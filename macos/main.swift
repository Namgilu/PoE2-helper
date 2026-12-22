import Cocoa
import WebKit

private let appName = "유배자 길잡이"
private let testing = CommandLine.arguments.contains("--self-test")

private final class GuideApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    private let service = Process()
    private let lifetime = Pipe()
    private var window: NSWindow!
    private var view: WKWebView!
    private var origin: URL?
    private var stopping = false
    private var finished = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMenu()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        // Keep the one-use gesture in an isolated content world. A page
        // script cannot forge it by posting a message or calling click().
        let gesture = """
        let expires = 0;
        document.addEventListener('click', event => {
            expires = event.isTrusted && event.target.closest?.('#volleySheet [data-volley-print]')
                ? performance.now() + 1500 : 0;
        }, true);
        window.consumePrintGesture = () => {
            const allowed = performance.now() < expires;
            expires = 0;
            return allowed;
        };
        """
        config.userContentController.addUserScript(WKUserScript(source: gesture, injectionTime: .atDocumentStart,
                                                                forMainFrameOnly: true, in: .defaultClient))
        config.userContentController.add(self, name: "printVolley")
        view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        let frame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 820)
        let size = NSSize(width: min(1360,frame.width-36), height: min(930,frame.height-64))
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size), styleMask: [.titled,.closable,.miniaturizable,.resizable], backing: .buffered, defer: false)
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
        window.title = appName + " " + version + " · PoE 2"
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
                if testing && !self.finished { self.fail("서비스가 일찍 종료됐습니다.") }
                else { NSApp.terminate(nil) }
            }
        }
        do { try service.run() }
        catch { fail("앱 안의 로컬 서비스를 시작할 수 없습니다."); return }
        DispatchQueue.global().async {
            let first = output.fileHandleForReading.availableData
            let address = String(data: first, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines)
            DispatchQueue.main.async { [weak self] in
                guard let self = self, !self.stopping else { return }
                guard let address = address, let url = URL(string: address), url.scheme == "http",
                      url.host == "127.0.0.1", url.port != nil, url.path == "/" else {
                    self.fail("로컬 주소를 열 수 없습니다."); return
                }
                self.origin = url
                self.view.load(URLRequest(url: url))
            }
        }
        if testing {
            DispatchQueue.main.asyncAfter(deadline: .now()+22) { [weak self] in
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
        app.addItem(withTitle: appName+" 가리기", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: appName+" 종료", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("편집")
        for (title, action, key) in [("실행 취소","undo:","z"),("다시 실행","redo:","Z"),("오려두기","cut:","x"),("복사","copy:","c"),("붙여넣기","paste:","v"),("모두 선택","selectAll:","a")] {
            edit.addItem(withTitle: title, action: Selector(action), keyEquivalent: key)
        }
        let win = menu("윈도우")
        win.addItem(withTitle: "최소화", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        win.addItem(withTitle: "닫기", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        view.configuration.userContentController.removeScriptMessageHandler(forName: "printVolley")
        try? lifetime.fileHandleForWriting.close()
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let source = message.frameInfo.securityOrigin
        guard !testing, !stopping, message.name == "printVolley", message.body as? String == "print",
              message.webView === view, message.frameInfo.isMainFrame, let origin = origin, view.url == origin,
              source.protocol == origin.scheme, source.host == origin.host, source.port == origin.port else { return }
        view.callAsyncJavaScript("return window.consumePrintGesture()", arguments: [:], in: nil, in: .defaultClient) { [weak self] result in
            guard let self = self, case .success(let allowed) = result, allowed as? Bool == true,
                  !self.stopping, self.view.url == origin, self.window.isKeyWindow,
                  self.window.attachedSheet == nil else { return }
            let info = NSPrintInfo.shared.copy() as! NSPrintInfo
            info.jobDisposition = .spool
            info.horizontalPagination = .fit
            info.verticalPagination = .automatic
            info.isVerticallyCentered = false
            let operation = self.view.printOperation(with: info)
            operation.jobTitle = "나선 사격 공세 실측 기록"
            operation.showsPrintPanel = true
            operation.runModal(for: self.window, delegate: nil, didRun: nil, contextInfo: nil)
        }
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
        if (error as NSError).code != NSURLErrorCancelled { fail("로컬 화면을 열 수 없습니다. 앱을 다시 실행해 주세요.") }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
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
        let script = """
        const get = s => document.querySelector(s);
        for(let i=0; i<100 && !get('.hero'); i++) await new Promise(resolve=>setTimeout(resolve,100));
        const click = s => get(s).click();
        if(!get('h1')?.textContent.includes('번개 화살')) throw Error(document.body.innerText.slice(0,100));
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
        return 'macOS WebKit UI OK';
        """
        webView.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { [weak self] result in
            switch result {
            case .success(let value):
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
