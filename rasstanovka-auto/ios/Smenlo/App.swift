import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    private var screen: SmenloViewController?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let start = (options?[.url] as? URL).flatMap(Self.inviteCode)
        let controller = SmenloViewController(invite: start)
        screen = controller
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = controller
        window.makeKeyAndVisible()
        self.window = window
        return true
    }

    func application(_ app: UIApplication, open url: URL,
                     options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        guard let code = Self.inviteCode(url) else { return false }
        screen?.openInvite(code)
        return true
    }

    static func inviteCode(_ url: URL) -> String? {
        guard url.scheme?.lowercased() == "rasstanovkaautodemo", url.host?.lowercased() == "invite",
              url.user == nil, url.password == nil, url.port == nil,
              url.query == nil, url.fragment == nil else { return nil }
        let parts = url.path.split(separator: "/")
        guard parts.count == 1 else { return nil }
        let code = String(parts[0]).lowercased()
        return code.range(of: "^[a-f0-9]{32}$", options: .regularExpression) == nil ? nil : code
    }
}

final class BundledSite: NSObject, WKURLSchemeHandler {
    static let scheme = "rasstanovkaauto"
    static let host = "localhost"

    static func allow(_ url: URL?) -> Bool {
        url?.scheme == scheme && url?.host == host && url?.user == nil && url?.password == nil && url?.port == nil
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let fail = { task.didFailWithError(URLError(.fileDoesNotExist)) }
        guard let url = task.request.url, Self.allow(url),
              task.request.httpMethod == nil || task.request.httpMethod == "GET" else { fail(); return }
        let raw = url.path == "/" || url.path.isEmpty ? "index.html" : String(url.path.dropFirst())
        let segments = raw.split(separator: "/", omittingEmptySubsequences: false)
        guard !segments.isEmpty, segments.allSatisfy({
            !$0.isEmpty && $0 != "." && $0 != ".." &&
            $0.range(of: "^[a-zA-Z0-9_.-]+$", options: .regularExpression) != nil
        }), let webFolder = Bundle.main.resourceURL?.appendingPathComponent("Web", isDirectory: true)
        else { fail(); return }
        let file = webFolder.appendingPathComponent(raw, isDirectory: false)
        let types = ["html":"text/html","js":"text/javascript","mjs":"text/javascript","css":"text/css","png":"image/png"]
        let ext = file.pathExtension.lowercased()
        guard let mime = types[ext], let data = try? Data(contentsOf: file) else { fail(); return }
        let encoding: String? = ext == "png" ? nil : "utf-8"
        task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count, textEncodingName: encoding))
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class WeakBridge: NSObject, WKScriptMessageHandler {
    weak var target: SmenloViewController?
    init(_ target: SmenloViewController) { self.target = target }
    func userContentController(_ content: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.receive(message)
    }
}

final class SmenloViewController: UIViewController, WKNavigationDelegate {
    private var web: WKWebView!
    private var pending: String?
    private var loaded = false
    private var dark = false
    private var shareURL: URL?

    init(invite: String?) { pending = invite; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { return nil }
    override var preferredStatusBarStyle: UIStatusBarStyle { dark ? .lightContent : .darkContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        setTheme(false)
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundledSite(), forURLScheme: BundledSite.scheme)
        config.websiteDataStore = .default()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        let bridge = """
        (() => {
          const send = (kind, value) => window.webkit.messageHandlers.smenlo.postMessage({kind,value});
          Object.defineProperty(window, 'Device', {value:Object.freeze({
            copy: value => send('copy', String(value)),
            exportCSV: value => send('csv', String(value))
          })});
          const watch = () => {
            const root = document.querySelector('#root');
            if (!root) return;
            let previous;
            const update = () => {
              const dark = root.querySelector('.app')?.classList.contains('dark') === true;
              if (dark !== previous) { previous = dark; send('theme', dark ? 'dark' : 'light'); }
            };
            new MutationObserver(update).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
            update();
          };
          document.addEventListener('DOMContentLoaded', watch, {once:true});
        })();
        """
        config.userContentController.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.add(WeakBridge(self), name: "smenlo")
        web = WKWebView(frame: .zero, configuration: config)
        web.translatesAutoresizingMaskIntoConstraints = false
        web.navigationDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.keyboardDismissMode = .interactive
        web.scrollView.alwaysBounceHorizontal = false
        web.scrollView.showsHorizontalScrollIndicator = false
        web.isOpaque = false
        web.backgroundColor = .clear
        view.addSubview(web)
        view.keyboardLayoutGuide.followsUndockedKeyboard = false
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor)
        ])
        loadPage()
    }

    private func loadPage(extra: String? = nil) {
        var url = URLComponents()
        url.scheme = BundledSite.scheme
        url.host = BundledSite.host
        url.path = "/"
        url.fragment = extra ?? pending
        pending = nil
        loaded = false
        guard let address = url.url else { return }
        web.load(URLRequest(url: address))
    }

    func openInvite(_ code: String) {
        guard loaded else { pending = code; return }
        web.evaluateJavaScript("if (typeof window.inviteLink === 'function') { window.inviteLink('#\(code)'); true } else { false }") { [weak self] value, _ in
            if (value as? Bool) != true { self?.loadPage(extra: code) }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = true
        if let code = pending { pending = nil; openInvite(code) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(BundledSite.allow(action.request.url) && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loadPage() }

    fileprivate func receive(_ message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, BundledSite.allow(message.frameInfo.request.url),
              let body = message.body as? [String:String], let value = body["value"] else { return }
        switch body["kind"] {
        case "copy":
            guard value.utf8.count <= 256, let url = URL(string: value),
                  AppDelegate.inviteCode(url) != nil else { return }
            UIPasteboard.general.string = value
        case "csv":
            guard !value.isEmpty, value.utf8.count <= 2_000_000 else { return }
            presentCSV(value)
        case "theme":
            if value == "light" || value == "dark" { setTheme(value == "dark") }
        default: break
        }
    }

    private func setTheme(_ enabled: Bool) {
        dark = enabled
        view.backgroundColor = enabled ? UIColor(red: 23/255, green: 27/255, blue: 33/255, alpha: 1) :
            UIColor(red: 243/255, green: 240/255, blue: 231/255, alpha: 1)
        setNeedsStatusBarAppearanceUpdate()
    }

    private func presentCSV(_ value: String) {
        guard presentedViewController == nil, shareURL == nil else { return }
        let base = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: base, withIntermediateDirectories: false)
            let file = base.appendingPathComponent("Расстановка-Авто.csv")
            try ("\u{FEFF}" + value).write(to: file, atomically: true, encoding: .utf8)
            shareURL = file
            let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in
                try? FileManager.default.removeItem(at: base)
                self?.shareURL = nil
            }
            present(sheet, animated: true)
        } catch {
            try? FileManager.default.removeItem(at: base)
            let alert = UIAlertController(title: "Не удалось экспортировать CSV", message: nil, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "ОК", style: .default))
            present(alert, animated: true)
        }
    }
}
