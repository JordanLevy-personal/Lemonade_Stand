import AVFoundation
import SwiftUI

enum Track: String, CaseIterable {
    case cuecraft = "Loose Change"
    case sound = "Penny Pier"
    var source: String { self == .cuecraft ? "Cuecraft" : "Sound" }
    var file: String { rawValue.replacingOccurrences(of: " ", with: "-") }
}

@MainActor
final class SoundDesk: ObservableObject {
    private let defaults: UserDefaults
    private let engine = AVAudioEngine()
    private var players: [String:AVAudioPlayerNode] = [:]
    private var buffers: [String:AVAudioPCMBuffer] = [:]
    private var observer: NSObjectProtocol?
    private var lastCoin = -1.0
    private var fade: Timer?
    private var suspended = true
    private var loadingIssue: String?
    @Published var issue: String?
    @Published var music: Double { didSet { defaults.set(music, forKey: "music"); levels() } }
    @Published var effects: Double { didSet { defaults.set(effects, forKey: "effects") } }
    @Published var muted: Bool { didSet { defaults.set(muted, forKey: "mute"); levels() } }
    @Published private(set) var track: Track
    var running: Bool { engine.isRunning && players[track.file]?.isPlaying == true }

    init(defaults: UserDefaults) {
        self.defaults = defaults
        music = defaults.object(forKey: "music") as? Double ?? 0.32
        effects = defaults.object(forKey: "effects") as? Double ?? 0.58
        muted = defaults.bool(forKey: "mute")
        track = Track(rawValue: defaults.string(forKey: "song") ?? "") ?? .cuecraft
        do {
            for name in Track.allCases.map(\.file) { try load(name, ext: "m4a") }
            for name in ["select","coin","pour","pop","paper"] { try load(name, ext: "wav") }
        } catch {
            loadingIssue = error.localizedDescription
            issue = loadingIssue
        }
        observer = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.restart() }
        }
    }
    private func load(_ name: String, ext: String) throws {
        guard let url = Bundle.main.url(forResource: name, withExtension: ext) else { throw GameError("Missing " + name) }
        let file = try AVAudioFile(forReading: url)
        let format = file.processingFormat
        guard let frames = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(file.length)) else {
            throw GameError("Couldn’t load " + name)
        }
        try file.read(into: frames)
        let node = AVAudioPlayerNode()
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: format)
        players[name] = node
        buffers[name] = frames
    }
    func start() {
        suspended = false
        guard !engine.isRunning else { return }
        do {
            try engine.start()
            issue = loadingIssue
            for song in Track.allCases {
                guard let player = players[song.file], let clip = buffers[song.file] else { continue }
                player.stop()
                player.volume = 0
                player.scheduleBuffer(clip, at: nil, options: .loops)
                player.play()
            }
            levels()
        } catch { issue = error.localizedDescription }
    }
    private func restart() {
        guard !suspended else { return }
        engine.stop()
        start()
    }
    func suspend() {
        suspended = true
        engine.pause()
    }
    func choose(_ next: Track) {
        track = next
        defaults.set(next.rawValue, forKey: "song")
        if !engine.isRunning { start() }
        levels()
    }
    private func levels() {
        engine.mainMixerNode.outputVolume = muted ? 0 : 1
        fade?.invalidate()
        let previous = Track.allCases.map { players[$0.file]?.volume ?? 0 }
        let startTime = ProcessInfo.processInfo.systemUptime
        fade = Timer.scheduledTimer(withTimeInterval: 1.0/60, repeats: true) { [weak self] timer in
            MainActor.assumeIsolated {
                guard let self else { timer.invalidate(); return }
                let u = Float(min(1, (ProcessInfo.processInfo.systemUptime - startTime) / 0.32))
                for (i,song) in Track.allCases.enumerated() {
                    let target: Float = song == self.track ? Float(self.music) : 0
                    self.players[song.file]?.volume = previous[i] * (1 - u) + target * u
                }
                if u >= 1 { timer.invalidate() }
            }
        }
    }
    func effect(_ key: String) {
        guard !muted, effects > 0, engine.isRunning,
              let player = players[key], let clip = buffers[key] else { return }
        if key == "coin" {
            let now = ProcessInfo.processInfo.systemUptime
            guard now - lastCoin >= 0.38 else { return }
            lastCoin = now
        }
        player.volume = Float(effects)
        player.scheduleBuffer(clip, at: nil, options: .interrupts)
        if !player.isPlaying { player.play() }
    }

    #if PLAYTEST
    func recordMix(to url: URL) throws {
        let node = engine.mainMixerNode
        let format = node.outputFormat(forBus: 0)
        var settings = format.settings
        settings[AVLinearPCMIsNonInterleaved] = false
        let file = try AVAudioFile(forWriting:url, settings:settings)
        node.installTap(onBus: 0, bufferSize: 2048, format: format) { buffer, _ in
            try? file.write(from: buffer)
        }
    }
    func endRecording() { engine.mainMixerNode.removeTap(onBus: 0) }
    #endif
}
