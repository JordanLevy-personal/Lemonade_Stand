import AVFoundation
import SwiftUI

enum Track: String, CaseIterable, Decodable {
    case cuecraft = "Loose Change"
    case sound = "Penny Pier"
    case rain = "Rain Check"
    case heat = "High Tide"
    case festival = "Berry Parade"
    case outing = "Freewheel"
    var source: String { self == .cuecraft ? "Cuecraft" : "Sound" }
    var file: String { rawValue.replacingOccurrences(of: " ", with: "-") }
    var ext: String { self == .sound || self == .cuecraft ? "m4a" : "mp3" }
}

@MainActor
final class SoundDesk: ObservableObject {
    private let defaults: UserDefaults
    private let engine = AVAudioEngine()
    private var players: [String:AVAudioPlayerNode] = [:]
    private var gains: [Track:Float] = [:]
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
    @Published private(set) var favorite: Track?
    @Published private(set) var suggested: Track = .sound
    var track: Track { favorite ?? suggested }
    var running: Bool { engine.isRunning && players[track.file]?.isPlaying == true }

    init(defaults: UserDefaults) {
        self.defaults = defaults
        music = defaults.object(forKey: "music") as? Double ?? 0.32
        effects = defaults.object(forKey: "effects") as? Double ?? 0.58
        muted = defaults.bool(forKey: "mute")
        // A track saved by an earlier build was an explicit selection.
        favorite = Track(rawValue: defaults.string(forKey: "song") ?? "")
        do {
            guard let url = Bundle.main.url(forResource:"mix", withExtension:"json") else {
                throw GameError("Missing soundtrack mix.")
            }
            let trims = try JSONDecoder().decode([String:Float].self, from:Data(contentsOf:url))
            for song in Track.allCases {
                guard let db = trims[song.rawValue], db <= 0 else {
                    throw GameError("Check the mix for " + song.rawValue)
                }
                gains[song] = pow(10, db / 20)
                try load(song.file, ext:song.ext)
            }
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
        let node = AVAudioPlayerNode()
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: format)
        players[name] = node
        if ext == "wav" { buffers[name] = try decode(file) }
    }
    private func decode(_ file: AVAudioFile) throws -> AVAudioPCMBuffer {
        guard let frames = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)) else {
            throw GameError("Couldn’t load " + file.url.lastPathComponent)
        }
        try file.read(into: frames)
        return frames
    }
    // The node retains the scheduled loop. Release the previous loop at the
    // end of the fade instead of mixing every song silently all day.
    private func cue() throws {
        guard let player = players[track.file], !player.isPlaying else { return }
        guard let url = Bundle.main.url(forResource: track.file, withExtension: track.ext) else {
            throw GameError("Missing " + track.rawValue)
        }
        let others = Track.allCases.compactMap { players[$0.file] }.filter { $0.isPlaying }
        for old in others.sorted(by:{ $0.volume > $1.volume }).dropFirst() { old.stop() }
        let loop = try decode(AVAudioFile(forReading:url))
        player.volume = 0
        player.scheduleBuffer(loop, at:nil, options:.loops)
        player.play()
    }
    func start() {
        suspended = false
        guard !engine.isRunning else { return }
        do {
            try engine.start()
            issue = loadingIssue
            try cue()
            levels()
        } catch { issue = error.localizedDescription }
    }
    private func restart() {
        guard !suspended else { return }
        for player in players.values { player.stop() }
        engine.stop()
        start()
    }
    func suspend() {
        suspended = true
        engine.pause()
    }
    func suggest(_ next: Track) {
        guard suggested != next else { return }
        suggested = next
        if favorite == nil && !suspended { switchMusic() }
    }
    func choose(_ next: Track?) {
        favorite = next
        defaults.set(next?.rawValue, forKey: "song")
        switchMusic()
    }
    private func switchMusic() {
        if !engine.isRunning { start(); return }
        do {
            try cue()
            issue = loadingIssue
            levels(duration:0.85)
        } catch { issue = error.localizedDescription }
    }
    private func levels(duration: Double = 0.32) {
        engine.mainMixerNode.outputVolume = muted ? 0 : 1
        fade?.invalidate()
        let previous = Track.allCases.map { players[$0.file]?.volume ?? 0 }
        let target = Float(music) * (gains[track] ?? 0)
        let startTime = ProcessInfo.processInfo.systemUptime
        fade = Timer.scheduledTimer(withTimeInterval: 1.0/60, repeats: true) { [weak self] timer in
            MainActor.assumeIsolated {
                guard let self else { timer.invalidate(); return }
                let u = Float(min(1, (ProcessInfo.processInfo.systemUptime - startTime) / duration))
                for (i,song) in Track.allCases.enumerated() {
                    self.players[song.file]?.volume = previous[i] * (1 - u) + (song == self.track ? target * u : 0)
                    if u >= 1 && song != self.track { self.players[song.file]?.stop() }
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
    var playingVolume: Float { players[track.file]?.volume ?? 0 }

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
