import AVFoundation
import SwiftUI
import UIKit

// Changing the device's audio route can block. Serialize those changes away
// from the UI, including when the player quickly locks and unlocks the phone.
private actor PhoneAudioSession {
    static let shared = PhoneAudioSession()
    private let session = AVAudioSession.sharedInstance()

    func activate() throws {
        // Respect Silent mode and allow other music to keep playing.
        if session.category != .ambient { try session.setCategory(.ambient) }
        try session.setActive(true)
    }

    func deactivate() {
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }
}

@main
struct MarketWeekPhone: App {
    @StateObject private var store = Store(folder: URL.applicationSupportDirectory)
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            PhoneHome(store: store)
                .task(id: phase) {
                    if phase == .active {
                        do {
                            try await PhoneAudioSession.shared.activate()
                            if !Task.isCancelled && !store.classic { store.audio.start() }
                        } catch {
                            if !Task.isCancelled { store.audio.issue = error.localizedDescription }
                        }
                    } else if phase == .background {
                        store.audio.suspend()
                        await PhoneAudioSession.shared.deactivate()
                    }
                }
                .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { note in
                    if let kind = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                       kind == AVAudioSession.InterruptionType.ended.rawValue && phase == .active && !store.classic {
                        store.audio.start()
                    }
                }
        }
    }
}

enum PhoneSheet: String, Identifiable {
    case menu = "Market menu"
    case music = "Sound"
    case ledger = "Daily ledger"
    case scores = "Compare runs"
    case investments = "Gear & scouting"
    case shop = "Shopping list"
    var id: String { rawValue }
}

private struct PhoneLandscapeKey: EnvironmentKey {
    static let defaultValue = false
}
private struct PhoneEdgesKey: EnvironmentKey {
    static let defaultValue = EdgeInsets()
}

extension EnvironmentValues {
    var phoneEdges: EdgeInsets {
        get { self[PhoneEdgesKey.self] }
        set { self[PhoneEdgesKey.self] = newValue }
    }
    var phoneLandscape: Bool {
        get { self[PhoneLandscapeKey.self] }
        set { self[PhoneLandscapeKey.self] = newValue }
    }
}

// The system reports equal horizontal safe areas even though the camera is
// on just one edge. Read the scene orientation, including a direct half turn.
// Device attitude alone can change while rotation lock keeps the UI still.
private struct CameraEdge: UIViewControllerRepresentable {
    @Binding var trailing: Bool?
    final class Reader: UIViewController {
        var report: ((Bool) -> Void)?
        func refresh() {
            guard let scene = view.window?.windowScene else { return }
            let orientation: UIInterfaceOrientation
            if #available(iOS 26, *) { orientation = scene.effectiveGeometry.interfaceOrientation }
            else { orientation = scene.interfaceOrientation }
            if orientation.isLandscape { report?(orientation == .landscapeLeft) }
        }
        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            refresh()
        }
        override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
            super.viewWillTransition(to:size, with:coordinator)
            coordinator.animate(alongsideTransition:nil) { [weak self] _ in self?.refresh() }
        }
    }
    func makeUIViewController(context: Context) -> Reader {
        let reader = Reader()
        reader.report = { trailing = $0 }
        return reader
    }
    func updateUIViewController(_ controller: Reader, context: Context) {}
}

/// The solo market, or a room beside it.
private struct PhoneHome: View {
    @ObservedObject var store: Store
    @State private var online: OnlineStore?
    @Environment(\.scenePhase) private var phase
    var body: some View {
        Group {
            if let online {
                PhoneRoot(store: online) {
                    online.quit()
                    self.online = nil
                    if let game = store.game { store.audio.suggest(game.soundtrack) }
                }
            } else {
                PhoneRoot(store: store) { online = OnlineStore(sharing: store) }
            }
        }
        .onAppear {
            // Closing the app in the middle of a game reopens on that game.
            if online == nil && OnlineStore.seated() != nil { online = OnlineStore(sharing: store) }
        }
        .onChange(of: phase) { _, phase in
            if phase == .active { online?.wake() }
        }
    }
}

struct PhoneRoot: View {
    @Environment(\.verticalSizeClass) private var verticalSize
    @ObservedObject var store: Store
    /// Go to the rooms, or back from them.
    let cross: () -> Void
    @State private var sheet: PhoneSheet?
    @State private var finalReceipt = false
    @State private var cameraOnRight: Bool?
    private var onStreet: Bool { store.playing || store.game?.noon != nil }
    var body: some View {
        let wide = verticalSize == .compact
        GeometryReader { geo in
            let safe = geo.safeAreaInsets
            let edges = EdgeInsets(top:0,
                leading:!wide ? 0 : cameraOnRight == true ? min(16,safe.leading) : safe.leading,
                bottom:0,
                trailing:!wide ? 0 : cameraOnRight == false ? min(16,safe.trailing) : safe.trailing)
            // The street runs to the edges and insets its own controls.
            content
                .padding(onStreet ? EdgeInsets() : edges)
                .environment(\.phoneEdges,edges)
                .ignoresSafeArea(.container,edges:wide ? .horizontal : [])
        }
        .background(CameraEdge(trailing:$cameraOnRight).allowsHitTesting(false))
        .environment(\.phoneLandscape,wide)
        .background((store.home && wide ? Color.cream : Color.darkPine).ignoresSafeArea())
    }

    private var content: some View {
        VStack(spacing: 0) {
            if let online = store.online { RoomStatus(store: online) }
            if let online = store.online, online.game == nil || online.room == nil || online.room?.phase == "lobby" {
                topBar
                PhoneOnline(store: online, exit: cross)
            } else if store.online == nil && (store.home || store.game == nil) {
                topBar
                PhoneWelcome(store: store)
            } else if let g = store.game {
                if let day = g.closed {
                    if onStreet {
                        PhoneService(store: store, g: g, day: day, covered: sheet != nil) { sheet = .menu }
                    } else if g.completed && !finalReceipt {
                        PhoneFinale(store: store, receipt: { finalReceipt = true }, show: { sheet = $0 })
                    } else {
                        PhoneReceipt(store: store, g: g, day: day, menu: { sheet = .menu }) { finalReceipt = false }
                    }
                } else if let online = store.online, let room = online.room, room.order != nil {
                    PhoneLocked(store: online, g: g, room: room) { sheet = .menu }
                } else {
                    PhoneCounter(store: store, g: g, menu: { sheet = .menu }) { sheet = .shop }
                }
            }
        }
        .font(face(15, .semibold)).monospacedDigit()
        .foregroundStyle(Color.darkPine).tint(Color.pine)
        .background(Color.darkPine.ignoresSafeArea())
        .environment(\.colorScheme, .light)
        .preferredColorScheme(.dark)
        .onChange(of: store.home) { _, home in
            if home { finalReceipt = false }
        }
        .onChange(of: store.online?.room?.code) { _, _ in finalReceipt = false }
        .fullScreenCover(isPresented:$store.classic,onDismiss:{ store.audio.start() }) { Classic() }
        .sheet(item: $sheet) { item in
            PhonePanel(store: store, item: item).preferredColorScheme(.light)
        }
        .alert("Market Week", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })) {
            Button("OK") { store.error = nil }
        } message: { Text(store.error ?? "") }
    }

    private var topBar: some View {
        HStack(spacing: 1) {
            if store.online != nil {
                Text("Play online").font(face(18,.heavy)).foregroundStyle(Color.lemon)
                    .padding(.leading,8).accessibilityAddTraits(.isHeader)
            } else {
                Button(action: cross) {
                    Label("Play online", systemImage:"person.2.fill")
                        .font(face(16,.heavy)).foregroundStyle(Color.lemon)
                        .frame(minHeight:44).padding(.horizontal,8)
                }.accessibilityHint("Live Market Week rooms for two to four people")
                Button("Classic") {
                    store.audio.suspend()
                    store.classic = true
                }
                .font(face(15,.semibold)).frame(minHeight:44).padding(.horizontal,8)
                .accessibilityHint("Original web game with single player and multiplayer rooms")
            }
            Spacer()
            if !(store.snapshot?.records.isEmpty ?? true) {
                Button { sheet = .scores } label: {
                    Image(systemName: "trophy.fill").frame(width: 44, height: 44)
                }.accessibilityLabel("Compare runs")
            }
            SoundButtons(audio: store.audio, show: { sheet = .music })
        }
        .padding(.horizontal, 9).frame(height: 46)
        .foregroundStyle(.white).buttonStyle(.plain)
        .background(Color.darkPine)
    }
}

private struct SoundButtons: View {
    @ObservedObject var audio: SoundDesk
    let show: () -> Void
    var body: some View {
        Button(action: show) {
            Image(systemName: audio.issue == nil ? "music.note.list" : "exclamationmark.triangle.fill")
                .frame(width: 44, height: 44)
        }.accessibilityLabel("Sound and music").accessibilityValue(audio.track.rawValue)
        Button { audio.muted.toggle() } label: {
            Image(systemName: audio.muted ? "speaker.slash.fill" : "speaker.wave.2.fill")
                .frame(width: 44, height: 44)
        }.accessibilityLabel(audio.muted ? "Unmute" : "Mute sound")
    }
}

struct MarketMenuButton: View {
    let show: () -> Void
    var body: some View {
        Button(action: show) {
            Image(systemName: "line.3.horizontal")
                .font(face(18, .heavy)).frame(width: 44, height: 44)
                .foregroundStyle(Color.cream)
                .background(Color.darkPine, in: Circle())
        }.buttonStyle(.plain).accessibilityLabel("Market menu")
    }
}
