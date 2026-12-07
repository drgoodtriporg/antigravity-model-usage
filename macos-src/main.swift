import Cocoa
import WebKit

final class FloatingHUDPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, NSWindowDelegate {
    private var statusItem: NSStatusItem!
    private var hudPanel: FloatingHUDPanel!
    private var hudWebView: WKWebView!
    private var dashboardWindow: NSWindow?
    private var dashboardWebView: WKWebView?

    private var serverProcess: Process?
    private var serverPort: Int = 0
    private var serverToken: String = ""
    private var pollTimer: Timer?
    private var hoverTimer: Timer?

    private var dragOrigin: NSPoint = .zero
    private var isDraggingHUD: Bool = false
    private var isHUDExpanded: Bool = false
    private var lastInsideTimestamp: TimeInterval = 0

    private var dockRight: Bool = true
    private var anchorEdgeX: CGFloat = 0
    private var anchorTopY: CGFloat = 0
    private var currentWidth: CGFloat = 190
    private var currentHeight: CGFloat = 58

    private let defaults = UserDefaults.standard
    private let kShowHud = "orbit.showFloatingHUD"
    private let kOnlyAIApps = "orbit.onlyWhenAIActive"
    private let kSavedEdgeX = "orbit.hudEdgeX.v1"
    private let kSavedTopY = "orbit.hudTopY.v1"
    private let kSavedDockRight = "orbit.hudDockRight.v1"

    private var showHudMenuItem: NSMenuItem!
    private var showTasksMenuItem: NSMenuItem!
    private var onlyAIMenuItem: NSMenuItem!
    private var loginMenuItem: NSMenuItem!
    private var showTasksInHud: Bool = true

    private let launchAgentLabel = "dev.orbit.usage-hud"
    private var launchAgentPath: String {
        NSHomeDirectory() + "/Library/LaunchAgents/\(launchAgentLabel).plist"
    }

    private let aiAppKeywords = [
        "antigravity", "codex", "claude", "cursor", "terminal",
        "iterm", "warp", "ghostty", "code", "orbit usage hud"
    ]

    func applicationDidFinishLaunching(_ notification: Notification) {
        if let bundleId = Bundle.main.bundleIdentifier {
            for app in NSRunningApplication.runningApplications(withBundleIdentifier: bundleId) {
                if app.processIdentifier != ProcessInfo.processInfo.processIdentifier {
                    app.terminate()
                }
            }
        }

        if defaults.object(forKey: kShowHud) == nil {
            defaults.set(true, forKey: kShowHud)
        }

        setupMenuBar()
        setupFloatingHUD()
        observeActiveAppChanges()
        startGlobalHoverMonitor()
        startBackendBridge()
    }

    func applicationWillTerminate(_ notification: Notification) {
        pollTimer?.invalidate()
        hoverTimer?.invalidate()
        if let proc = serverProcess, proc.isRunning {
            proc.terminate()
        }
    }

    private func setupMenuBar() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let btn = statusItem.button {
            btn.title = "◉ ORBIT…"
            btn.font = NSFont.monospacedSystemFont(ofSize: 11.5, weight: .medium)
        }

        let menu = NSMenu()

        let openItem = NSMenuItem(title: "Open ORBIT Usage Dashboard", action: #selector(openDashboard), keyEquivalent: "d")
        openItem.target = self
        menu.addItem(openItem)

        menu.addItem(.separator())

        showHudMenuItem = NSMenuItem(title: "Show Floating Desktop Capsule", action: #selector(toggleShowHUD), keyEquivalent: "h")
        showHudMenuItem.target = self
        showHudMenuItem.state = defaults.bool(forKey: kShowHud) ? .on : .off
        menu.addItem(showHudMenuItem)

        showTasksMenuItem = NSMenuItem(title: "Show Active Agent Tasks in Capsule", action: #selector(toggleShowTasks), keyEquivalent: "")
        showTasksMenuItem.target = self
        showTasksMenuItem.state = .on
        menu.addItem(showTasksMenuItem)

        onlyAIMenuItem = NSMenuItem(title: "Only Show Capsule When AI Tools Focused", action: #selector(toggleOnlyAIApps), keyEquivalent: "")
        onlyAIMenuItem.target = self
        onlyAIMenuItem.state = defaults.bool(forKey: kOnlyAIApps) ? .on : .off
        menu.addItem(onlyAIMenuItem)

        let resetPosItem = NSMenuItem(title: "Reset Capsule Position (Top Right)", action: #selector(resetHUDPosition), keyEquivalent: "")
        resetPosItem.target = self
        menu.addItem(resetPosItem)

        menu.addItem(.separator())

        loginMenuItem = NSMenuItem(title: "Launch at Login", action: #selector(toggleLaunchAtLogin), keyEquivalent: "")
        loginMenuItem.target = self
        loginMenuItem.state = FileManager.default.fileExists(atPath: launchAgentPath) ? .on : .off
        menu.addItem(loginMenuItem)

        let refreshItem = NSMenuItem(title: "Sync Quotas Now", action: #selector(manualRefresh), keyEquivalent: "r")
        refreshItem.target = self
        menu.addItem(refreshItem)

        menu.addItem(.separator())

        let quitItem = NSMenuItem(title: "Quit Orbit Usage HUD", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
    }

    private func setupFloatingHUD() {
        let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        if defaults.object(forKey: kSavedEdgeX) != nil && defaults.object(forKey: kSavedTopY) != nil {
            dockRight = defaults.bool(forKey: kSavedDockRight)
            anchorEdgeX = CGFloat(defaults.double(forKey: kSavedEdgeX))
            anchorTopY = CGFloat(defaults.double(forKey: kSavedTopY))
        } else {
            dockRight = true
            anchorEdgeX = screen.maxX - 12
            anchorTopY = screen.maxY - 10
        }

        let initialX = dockRight ? (anchorEdgeX - currentWidth) : anchorEdgeX
        let initialRect = NSRect(
            x: initialX,
            y: anchorTopY - currentHeight,
            width: currentWidth,
            height: currentHeight
        )

        hudPanel = FloatingHUDPanel(
            contentRect: initialRect,
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        hudPanel.level = .floating
        hudPanel.isOpaque = false
        hudPanel.backgroundColor = .clear
        hudPanel.hasShadow = false
        hudPanel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        hudPanel.isMovableByWindowBackground = false
        hudPanel.ignoresMouseEvents = false

        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "hud")

        hudWebView = WKWebView(frame: hudPanel.contentView!.bounds, configuration: config)
        hudWebView.autoresizingMask = [.width, .height]
        hudWebView.setValue(false, forKey: "drawsBackground")
        hudPanel.contentView?.addSubview(hudWebView)

        updateHUDVisibility()
    }

    private func startGlobalHoverMonitor() {
        let timer = Timer(timeInterval: 0.05, repeats: true) { [weak self] _ in
            self?.checkGlobalHover()
        }
        RunLoop.main.add(timer, forMode: .common)
        hoverTimer = timer
    }

    private func checkGlobalHover() {
        guard hudPanel.isVisible, !isDraggingHUD, serverPort > 0 else { return }
        let mouse = NSEvent.mouseLocation
        let hitRect = isHUDExpanded
            ? hudPanel.frame.insetBy(dx: -4, dy: -4)
            : hudPanel.frame.insetBy(dx: 4, dy: 4)
        let inside = hitRect.contains(mouse)
        let now = Date.timeIntervalSinceReferenceDate

        if inside {
            lastInsideTimestamp = now
            if !isHUDExpanded {
                isHUDExpanded = true
                hudWebView.evaluateJavaScript("window.__setExpanded && window.__setExpanded(true);", completionHandler: nil)
            }
        } else if isHUDExpanded {
            if now - lastInsideTimestamp > 0.20 {
                isHUDExpanded = false
                hudWebView.evaluateJavaScript("window.__setExpanded && window.__setExpanded(false);", completionHandler: nil)
            }
        }
    }

    private func resolveStartScript() -> String? {
        let installed = NSHomeDirectory() + "/.gemini/config/plugins/orbit-usage/bin/start.sh"
        if FileManager.default.fileExists(atPath: installed) {
            return installed
        }
        if let resPath = Bundle.main.resourcePath {
            let bundled = resPath + "/plugin/bin/start.sh"
            if FileManager.default.fileExists(atPath: bundled) {
                return bundled
            }
        }
        return nil
    }

    private func startBackendBridge() {
        guard let scriptPath = resolveStartScript() else {
            statusItem.button?.title = "◉ Plugin Missing"
            return
        }

        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/bin/sh")
        proc.arguments = [scriptPath, "--hud-server"]

        let stdoutPipe = Pipe()
        proc.standardOutput = stdoutPipe
        proc.standardError = FileHandle.nullDevice

        do {
            try proc.run()
            serverProcess = proc
        } catch {
            statusItem.button?.title = "◉ Bridge Error"
            return
        }

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let handle = stdoutPipe.fileHandleForReading
            var buffer = Data()
            while true {
                let chunk = handle.availableData
                if chunk.isEmpty { break }
                buffer.append(chunk)
                if let nlIdx = buffer.firstIndex(of: 10) {
                    let lineData = buffer.subdata(in: 0..<nlIdx)
                    if let obj = try? JSONSerialization.jsonObject(with: lineData) as? [String: Any],
                       let port = obj["port"] as? Int,
                       let token = obj["token"] as? String {
                        DispatchQueue.main.async {
                            self?.onBridgeReady(port: port, token: token)
                        }
                    }
                    break
                }
            }
        }
    }

    private func onBridgeReady(port: Int, token: String) {
        serverPort = port
        serverToken = token

        if let url = URL(string: "http://127.0.0.1:\(port)/hud?token=\(token)") {
            hudWebView.load(URLRequest(url: url))
        }

        fetchMenuBarStats()
        pollTimer = Timer.scheduledTimer(withTimeInterval: 8.0, repeats: true) { [weak self] _ in
            self?.fetchMenuBarStats()
        }
    }

    private func fetchMenuBarStats() {
        guard serverPort > 0,
              let url = URL(string: "http://127.0.0.1:\(serverPort)/api/stats?token=\(serverToken)&range=24h")
        else { return }

        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let data = data,
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let text = obj["menuBarText"] as? String
            else { return }

            DispatchQueue.main.async {
                self?.statusItem.button?.title = "◉ \(text)"
                if let tasks = obj["tasks"] as? [String: Any],
                   let show = tasks["showInHud"] as? Bool {
                    self?.showTasksInHud = show
                    self?.showTasksMenuItem.state = show ? .on : .off
                }
            }
        }.resume()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }

        switch type {
        case "resize":
            let w = CGFloat((body["width"] as? Double) ?? 190)
            let h = CGFloat((body["height"] as? Double) ?? 58)
            resizeHUDKeepingAnchor(width: w, height: h)

        case "dragStart":
            isDraggingHUD = true
            dragOrigin = hudPanel.frame.origin

        case "dragMove":
            let dx = CGFloat((body["dx"] as? Double) ?? 0)
            let dy = CGFloat((body["dy"] as? Double) ?? 0)
            var nextOrigin = NSPoint(x: dragOrigin.x + dx, y: dragOrigin.y - dy)
            let screen = (hudPanel.screen ?? NSScreen.main)?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
            nextOrigin.x = max(screen.minX, min(screen.maxX - hudPanel.frame.width, nextOrigin.x))
            nextOrigin.y = max(screen.minY, min(screen.maxY - hudPanel.frame.height, nextOrigin.y))
            hudPanel.setFrameOrigin(nextOrigin)

            let midX = nextOrigin.x + hudPanel.frame.width / 2
            dockRight = midX >= screen.midX
            anchorEdgeX = dockRight ? (nextOrigin.x + hudPanel.frame.width) : nextOrigin.x
            anchorTopY = nextOrigin.y + hudPanel.frame.height
            defaults.set(dockRight, forKey: kSavedDockRight)
            defaults.set(Double(anchorEdgeX), forKey: kSavedEdgeX)
            defaults.set(Double(anchorTopY), forKey: kSavedTopY)
            syncDockSideToJS()

        case "dragEnd":
            isDraggingHUD = false
            lastInsideTimestamp = Date.timeIntervalSinceReferenceDate

        case "openDashboard":
            openDashboard()

        case "syncMenuBar":
            fetchMenuBarStats()

        default:
            break
        }
    }

    private func syncDockSideToJS() {
        let side = dockRight ? "right" : "left"
        hudWebView.evaluateJavaScript("window.__setDockSide && window.__setDockSide('\(side)');", completionHandler: nil)
    }

    private func resizeHUDKeepingAnchor(width: CGFloat, height: CGFloat) {
        currentWidth = width
        currentHeight = height
        syncDockSideToJS()

        let screen = (hudPanel.screen ?? NSScreen.main)?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        var x = dockRight ? (anchorEdgeX - width) : anchorEdgeX
        x = max(screen.minX + 2, min(screen.maxX - width - 2, x))

        var y = anchorTopY - height
        if y < screen.minY + 4 {
            y = screen.minY + 4
        }

        let targetFrame = NSRect(x: x, y: y, width: width, height: height)
        hudPanel.setFrame(targetFrame, display: true, animate: false)
    }

    @objc private func openDashboard() {
        guard serverPort > 0,
              let url = URL(string: "http://127.0.0.1:\(serverPort)/dashboard?token=\(serverToken)")
        else { return }

        if dashboardWindow == nil {
            let win = NSWindow(
                contentRect: NSRect(x: 0, y: 0, width: 1120, height: 780),
                styleMask: [.titled, .closable, .miniaturizable, .resizable],
                backing: .buffered,
                defer: false
            )
            win.title = "ORBIT // AI Agent Model Usage & API Cost Telemetry"
            win.appearance = NSAppearance(named: .darkAqua)
            win.backgroundColor = NSColor(red: 0.055, green: 0.067, blue: 0.090, alpha: 1.0)
            win.isReleasedWhenClosed = false
            win.delegate = self
            win.center()

            let web = WKWebView(frame: win.contentView!.bounds)
            web.autoresizingMask = [.width, .height]
            web.setValue(false, forKey: "drawsBackground")
            win.contentView?.addSubview(web)

            dashboardWindow = win
            dashboardWebView = web
            web.load(URLRequest(url: url))
        } else {
            dashboardWebView?.evaluateJavaScript("window.__dashRefresh && window.__dashRefresh();", completionHandler: nil)
        }

        dashboardWindow?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func windowWillClose(_ notification: Notification) {
        manualRefresh()
    }

    private func observeActiveAppChanges() {
        NSWorkspace.shared.notificationCenter.addObserver(
            self,
            selector: #selector(onActiveAppChanged),
            name: NSWorkspace.didActivateApplicationNotification,
            object: nil
        )
    }

    @objc private func onActiveAppChanged() {
        updateHUDVisibility()
    }

    private func updateHUDVisibility() {
        let shouldShow = defaults.bool(forKey: kShowHud)
        if !shouldShow {
            hudPanel.orderOut(nil)
            return
        }
        if defaults.bool(forKey: kOnlyAIApps) {
            let frontName = (NSWorkspace.shared.frontmostApplication?.localizedName ?? "").lowercased()
            let matches = aiAppKeywords.contains { frontName.contains($0) }
            if matches {
                hudPanel.orderFrontRegardless()
            } else {
                hudPanel.orderOut(nil)
            }
        } else {
            hudPanel.orderFrontRegardless()
        }
    }

    @objc private func toggleShowHUD() {
        let next = !defaults.bool(forKey: kShowHud)
        defaults.set(next, forKey: kShowHud)
        showHudMenuItem.state = next ? .on : .off
        updateHUDVisibility()
    }

    @objc private func toggleShowTasks() {
        guard serverPort > 0,
              let url = URL(string: "http://127.0.0.1:\(serverPort)/api/settings?token=\(serverToken)")
        else { return }
        let next = !showTasksInHud
        showTasksInHud = next
        showTasksMenuItem.state = next ? .on : .off
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["hud": ["showTasksInHud": next]])
        URLSession.shared.dataTask(with: req) { [weak self] _, _, _ in
            DispatchQueue.main.async {
                self?.manualRefresh()
            }
        }.resume()
    }

    @objc private func toggleOnlyAIApps() {
        let next = !defaults.bool(forKey: kOnlyAIApps)
        defaults.set(next, forKey: kOnlyAIApps)
        onlyAIMenuItem.state = next ? .on : .off
        updateHUDVisibility()
    }

    @objc private func resetHUDPosition() {
        let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        dockRight = true
        anchorEdgeX = screen.maxX - 12
        anchorTopY = screen.maxY - 10
        defaults.set(dockRight, forKey: kSavedDockRight)
        defaults.set(Double(anchorEdgeX), forKey: kSavedEdgeX)
        defaults.set(Double(anchorTopY), forKey: kSavedTopY)
        resizeHUDKeepingAnchor(width: currentWidth, height: currentHeight)
        hudPanel.orderFrontRegardless()
    }

    @objc private func toggleLaunchAtLogin() {
        let fm = FileManager.default
        if fm.fileExists(atPath: launchAgentPath) {
            try? fm.removeItem(atPath: launchAgentPath)
            loginMenuItem.state = .off
        } else {
            let exePath = Bundle.main.executablePath ?? ""
            let dir = (launchAgentPath as NSString).deletingLastPathComponent
            try? fm.createDirectory(atPath: dir, withIntermediateDirectories: true)
            let plist = """
            <?xml version="1.0" encoding="UTF-8"?>
            <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
            <plist version="1.0">
            <dict>
                <key>Label</key>
                <string>\(launchAgentLabel)</string>
                <key>ProgramArguments</key>
                <array>
                    <string>\(exePath)</string>
                </array>
                <key>RunAtLoad</key>
                <true/>
            </dict>
            </plist>
            """
            try? plist.write(toFile: launchAgentPath, atomically: true, encoding: .utf8)
            loginMenuItem.state = .on
        }
    }

    @objc private func manualRefresh() {
        fetchMenuBarStats()
        hudWebView.evaluateJavaScript("window.__hudRefresh && window.__hudRefresh();", completionHandler: nil)
    }

    @objc private func quitApp() {
        NSApp.terminate(nil)
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
