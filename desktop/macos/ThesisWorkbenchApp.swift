import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var serverProcess: Process?
    private let port = 4321

    func applicationDidFinishLaunching(_ notification: Notification) {
        startLocalServer()

        let rect = NSRect(x: 0, y: 0, width: 1380, height: 880)
        window = NSWindow(
            contentRect: rect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Thesis Workbench — Local Dissertation Verification"
        window.center()

        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        webView = WKWebView(frame: rect, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.uiDelegate = self
        webView.navigationDelegate = self
        window.contentView = webView
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        loadWhenReady(attempts: 40)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let proc = serverProcess, proc.isRunning {
            proc.terminate()
        }
    }

    private func findNodeBinary() -> String {
        let candidates = [
            "/opt/homebrew/bin/node",
            "/usr/local/bin/node",
            "/usr/bin/node",
        ]
        for path in candidates where FileManager.default.isExecutableFile(atPath: path) {
            return path
        }
        return "/usr/bin/env"
    }

    private func findWorkbenchScript() -> String {
        if let envScript = ProcessInfo.processInfo.environment["THESIS_WORKBENCH_BIN"],
           FileManager.default.fileExists(atPath: envScript) {
            return envScript
        }
        let infoPath = Bundle.main.object(forInfoDictionaryKey: "ThesisWorkbenchScript") as? String
        if let infoPath = infoPath, FileManager.default.fileExists(atPath: infoPath) {
            return infoPath
        }
        let homeScript = (NSHomeDirectory() as NSString)
            .appendingPathComponent("ThesisWorkbench/thesis-workbench/bin/thesis-workbench.mjs")
        return homeScript
    }

    private func startLocalServer() {
        let scriptPath = findWorkbenchScript()
        guard FileManager.default.fileExists(atPath: scriptPath) else {
            return
        }
        let nodeBin = findNodeBinary()
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: nodeBin)
        if nodeBin == "/usr/bin/env" {
            proc.arguments = ["node", scriptPath, "app", "--port", "\(port)"]
        } else {
            proc.arguments = [scriptPath, "app", "--port", "\(port)"]
        }
        var env = ProcessInfo.processInfo.environment
        let extraPath = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
        env["PATH"] = extraPath + ":" + (env["PATH"] ?? "")
        proc.environment = env
        proc.standardOutput = FileHandle.nullDevice
        proc.standardError = FileHandle.nullDevice
        do {
            try proc.run()
            serverProcess = proc
        } catch {
            NSLog("Thesis Workbench failed to start Node server: \(error)")
        }
    }

    private func loadWhenReady(attempts: Int) {
        guard let url = URL(string: "http://127.0.0.1:\(port)/api/hub/projects") else { return }
        var req = URLRequest(url: url)
        req.timeoutInterval = 0.5
        URLSession.shared.dataTask(with: req) { [weak self] _, response, _ in
            guard let self = self else { return }
            if let http = response as? HTTPURLResponse, http.statusCode == 200 {
                DispatchQueue.main.async {
                    if let home = URL(string: "http://127.0.0.1:\(self.port)/") {
                        self.webView.load(URLRequest(url: home))
                    }
                }
            } else if attempts > 0 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
                    self.loadWhenReady(attempts: attempts - 1)
                }
            } else {
                DispatchQueue.main.async {
                    self.webView.loadHTMLString(
                        "<html><body style='font-family:-apple-system;padding:40px;'><h2>Could not start local Thesis Workbench server</h2><p>Make sure Node.js 22+ is installed from <a href='https://nodejs.org'>nodejs.org</a>.</p></body></html>",
                        baseURL: nil
                    )
                }
            }
        }.resume()
    }

    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
