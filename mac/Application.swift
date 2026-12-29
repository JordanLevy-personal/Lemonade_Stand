import SwiftUI
#if !PLAYTEST
@main
struct MarketWeekApp: App {
    @StateObject private var store = Store(folder:URL.applicationSupportDirectory.appendingPathComponent("Market Week",isDirectory:true))
    @Environment(\.scenePhase) private var scenePhase
    var body: some Scene {
        Window("Market Week",id:"market") {
            RootView(store:store)
                .onAppear { store.audio.start() }
                .onDisappear { store.audio.suspend() }
                .onChange(of:scenePhase) { _,phase in
                    if phase == .background { store.audio.suspend() }
                    else if phase == .active { store.audio.start() }
                }
        }
        .windowResizability(.contentMinSize)
        .defaultSize(width:1070,height:795)
        .commands {
            CommandMenu("Music") {
                Button("Automatic · Weather & Events") { store.audio.choose(nil) }
                ForEach(Track.allCases,id:\.self) { t in
                    Button(t.rawValue + " — " + t.source) { store.audio.choose(t) }
                }
                Divider()
                Button("Toggle sound") { store.audio.muted.toggle() }
            }
        }
    }
}
#endif
