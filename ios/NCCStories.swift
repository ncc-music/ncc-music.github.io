import UIKit
import WebKit
import AVFoundation

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.overrideUserInterfaceStyle = .dark
        window.rootViewController = Editor()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

@MainActor
final class Editor: UIViewController, WKNavigationDelegate {
    private let home = URL(string: "https://ncc.ar/#sets")!
    private var web: WKWebView!
    private let stories = StoryBridge()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        if let url = stories.destination, UIApplication.shared.canOpenURL(url) {
            config.userContentController.addScriptMessageHandler(stories, contentWorld: .page, name: "nccStories")
        }
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: safe.topAnchor), web.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor), web.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        ])
        web.load(URLRequest(url: home))
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.scheme == "https", url.host == "ncc.ar",
              url.port == nil || url.port == 443 else { decisionHandler(.cancel); return }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        stories.reset()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        let alert = UIAlertController(title: "NCC", message: error.localizedDescription, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Reintentar", style: .default) { [weak self] _ in
            guard let self else { return }
            self.web.load(URLRequest(url: self.home))
        })
        present(alert, animated: true)
    }
}

@MainActor
final class StoryBridge: NSObject, WKScriptMessageHandlerWithReply {
    let destination = StoryTransfer.destination(Bundle.main.object(forInfoDictionaryKey: "NCCMetaAppID") as? String ?? "")
    private var transfer = StoryTransfer()
    private var opening = false
    private var generation = 0

    func reset() {
        transfer = StoryTransfer()
        generation += 1
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.securityOrigin
        guard !opening, message.frameInfo.isMainFrame, origin.protocol == "https",
              origin.host == "ncc.ar", [0, 443].contains(origin.port),
              let payload = message.body as? [String: Any], let destination,
              UIApplication.shared.applicationState == .active else { replyHandler(false, nil); return }
        guard payload["open"] as? Bool == true else {
            let accepted = transfer.append(payload)
            if !accepted { reset() }
            replyHandler(accepted, nil)
            return
        }
        guard let size = payload["size"] as? Int, let data = transfer.finish(size: size) else {
            replyHandler(false, nil)
            return
        }
        let current = generation
        opening = true
        Task {
            defer { opening = false }
            guard let video = try? await Self.storyVideo(data), current == generation,
                  UIApplication.shared.applicationState == .active,
                  UIApplication.shared.canOpenURL(destination) else { replyHandler(false, nil); return }
            UIPasteboard.general.setItems([["com.instagram.sharedSticker.backgroundVideo": video]],
                options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(300)])
            let opened = await UIApplication.shared.open(destination, options: [:])
            replyHandler(opened, nil)
        }
    }

    // Inspect the actual MP4. Only trim recorder padding, never shorten a longer selection.
    nonisolated static func storyVideo(_ data: Data) async throws -> Data? {
        let files = FileManager.default
        let input = files.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
        let output = files.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
        defer {
            try? files.removeItem(at: input)
            try? files.removeItem(at: output)
        }
        try data.write(to: input)
        let asset = AVURLAsset(url: input)
        guard let video = try await asset.loadTracks(withMediaType: .video).first,
              let audio = try await asset.loadTracks(withMediaType: .audio).first,
              let picture = try await video.load(.formatDescriptions).first,
              let sound = try await audio.load(.formatDescriptions).first,
              [kCMVideoCodecType_H264, kCMVideoCodecType_HEVC].contains(CMFormatDescriptionGetMediaSubType(picture)),
              CMFormatDescriptionGetMediaSubType(sound) == kAudioFormatMPEG4AAC else { return nil }
        let length = try await asset.load(.duration).seconds
        guard length > 0, length <= 20.5 else { return nil }
        if length <= 20 { return data }
        guard let export = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetPassthrough) else { return nil }
        export.outputURL = output
        export.outputFileType = .mp4
        export.timeRange = CMTimeRange(start: .zero, duration: CMTime(seconds: 19.95, preferredTimescale: 600))
        await export.export()
        guard export.status == .completed else { return nil }
        let trimmed = AVURLAsset(url: output)
        guard try await trimmed.load(.duration).seconds <= 20,
              try await !trimmed.loadTracks(withMediaType: .audio).isEmpty else { return nil }
        return try Data(contentsOf: output)
    }
}
