import SwiftUI
import WebKit

// Use the deployed client and its own persistent origin for the room protocol.
// The web page has no bridge to device files or native Market Week decisions.
struct Classic: View {
    @Environment(\.dismiss) private var dismiss
    @State private var failed = false
    @State private var loading = true
    @State private var retry = 0
    @State private var leaving = false
    var body: some View {
        VStack(spacing:0) {
            HStack {
                Button("Close") { leaving = true }
                    .frame(minWidth:56,minHeight:44)
                Spacer()
                Text("Classic · Online").font(face(16,.heavy))
                Spacer()
                if loading { ProgressView().tint(.white).frame(width:56) }
                else { Color.clear.frame(width:56,height:1) }
            }.padding(.horizontal,12).foregroundStyle(.white).background(Color.darkPine)
            if failed {
                ContentUnavailableView {
                    Label("Couldn’t reach the market", systemImage:"wifi.slash")
                } description: {
                    Text("Classic needs a connection. Your offline run is safe.")
                } actions: {
                    Button("Try again") { retry += 1; loading = true; failed = false }.buttonStyle(Press())
                    Button("Back to Market Week") { dismiss() }.buttonStyle(Press())
                }
            } else {
                RoomPage(loading:$loading,failed:$failed).id(retry)
            }
        }.background(Color.cream).preferredColorScheme(.light)
        .confirmationDialog("Leave Classic? This disconnects any live room.", isPresented:$leaving,titleVisibility:.visible) {
            Button("Leave Classic",role:.destructive) { dismiss() }
            Button("Stay",role:.cancel) {}
        }
    }
}

private struct RoomPage: UIViewRepresentable {
    @Binding var loading: Bool
    @Binding var failed: Bool

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        let view = WKWebView(frame:.zero,configuration:config)
        view.navigationDelegate = context.coordinator
        view.load(URLRequest(url:URL(string:"https://jordanlevy.xyz/games/lemonade-stand/play/")!))
        return view
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.navigationDelegate = nil
        view.stopLoading()
    }
    final class Coordinator: NSObject, WKNavigationDelegate {
        let page: RoomPage
        init(_ page: RoomPage) { self.page = page }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { page.loading = false }
        private func failure() { page.failed = true; page.loading = false }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { failure() }
        }
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failure() }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { failure() }
        func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                     decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            if response.isForMainFrame, let http = response.response as? HTTPURLResponse, http.statusCode >= 400 {
                decisionHandler(.cancel)
                failure()
            } else { decisionHandler(.allow) }
        }
    }
}
