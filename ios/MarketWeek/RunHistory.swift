import SwiftUI

extension RunReport {
    func matches(_ score: Score) -> Bool {
        setup == score.config && me.cash == score.cash && me.reputation == score.rep
            && sold == score.sales && daysPlayed.compactMap { $0.me.pick } == score.picks
            && abs(satisfaction - score.satisfaction) < 0.000001
            && bestRival.map { ((me.cash - $0.cash) * 100).rounded() / 100 } == score.margin
    }

    // Legacy scores have no file ID. Work backwards in save order, consuming
    // each complete matching ledger once. Leave summary-only scores intact.
    static func archiveIndex(folder: URL, scores: [Score]) async -> [Int:URL] {
        guard !scores.isEmpty else { return [:] }
        let keys: Set<URLResourceKey> = [.creationDateKey]
        let files = (try? FileManager.default.contentsOfDirectory(at:folder,includingPropertiesForKeys:Array(keys))) ?? []
        let ordered = files.filter { $0.pathExtension == "json" }.map { file in
            (file,(try? file.resourceValues(forKeys:keys).creationDate) ?? Date.distantPast)
        }.sorted { $0.1 > $1.1 }
        var matches: [Int:URL] = [:]
        for (file,_) in ordered {
            if Task.isCancelled || matches.count == scores.count { break }
            guard let data = try? Data(contentsOf:file), let report = try? read(data),
                  let index = scores.indices.last(where:{ matches[$0] == nil && report.matches(scores[$0]) })
            else { continue }
            matches[index] = file
        }
        return matches
    }
}

struct RunHistory: View {
    private struct Selection: Identifiable {
        let id: Int
        let report: RunReport
    }
    @ObservedObject var store: Store
    @State private var archives: [Int:URL] = [:]
    @State private var preview: RunReport?
    @State private var previewDay: Int?
    @State private var selection: Selection?
    @State private var unavailable = false
    private var scores: [Score] { store.snapshot?.records ?? [] }
    private var current: Int? { store.game?.completed == true ? scores.indices.last : nil }
    private var setup: Setup { store.home ? store.setup : store.game?.config ?? store.setup }

    var body: some View {
        let same = scores.indices.reversed().filter { scores[$0].config.matches(setup) }
        let other = scores.indices.reversed().filter { !scores[$0].config.matches(setup) }
        VStack(alignment:.leading,spacing:14) {
            Text("Market #\(String(setup.seed)) · \(setup.days) days").font(face(20,.heavy))
            if same.isEmpty {
                Text("No finishes with these settings yet.")
            } else {
                if same.count == 1, let preview {
                    cashPreview(preview)
                }
                let high = same.map { scores[$0].cash }.max() ?? 0
                ForEach(same,id:\.self) { i in entry(i,high:high,compare:same.count > 1) }
            }
            if !other.isEmpty {
                Text("Other markets").font(face(20,.heavy)).padding(.top,6)
                ForEach(other,id:\.self) { i in entry(i,high:nil) }
            }
        }
        .task {
            var saved = scores
            if let current { saved.remove(at:current) }
            let folder = store.saveURL.deletingLastPathComponent().appendingPathComponent("MarketWeek-History")
            archives = await RunReport.archiveIndex(folder:folder,scores:saved)
            if same.count == 1, let first = same.first { preview = try? load(first) }
        }
        .fullScreenCover(item:$selection) { item in
            ReportPage(report:item.report,catalog:store.catalog) {
                Button("Back to runs") { selection = nil }.buttonStyle(Press(primary:true))
            } extras: { EmptyView() }
            .preferredColorScheme(.dark)
        }
        .alert("This ledger couldn’t be opened.",isPresented:$unavailable) {
            Button("OK") {}
        }
    }

    private func load(_ index: Int) throws -> RunReport {
        if current == index { return try store.finalReport() }
        guard let url = archives[index] else { throw GameError("No archived ledger.") }
        return try RunReport.read(Data(contentsOf:url))
    }

    private func cashPreview(_ run: RunReport) -> some View {
        let day = run.daysPlayed[(previewDay ?? run.days)-1]
        return VStack(alignment:.leading,spacing:10) {
            Text("Cash after day \(day.market.day)").font(face(17,.heavy))
            ReportCharts(report:run,panels:[.cash],seat:0,selection:$previewDay)
            LazyVGrid(columns:[GridItem(.adaptive(minimum:136))],alignment:.leading) {
                ForEach(day.stands.indices,id:\.self) { i in
                    let stand = day.stands[i].stand
                    HStack(spacing:6) {
                        ReportCharts.key(i)
                        Text("\(stand.name) \(dollars(stand.cash))").foregroundStyle(ReportCharts.inks[i])
                    }.font(face(15,.heavy))
                }
            }
            Text("Replay this market with different picks to compare your finishes.")
        }
    }

    private func entry(_ i: Int, high: Double?, compare: Bool = false) -> some View {
        let score = scores[i]
        let name = store.catalog.variants[score.config.variant]?.name ?? score.config.variant
        return VStack(alignment:.leading,spacing:8) {
            Divider()
            if high == nil {
                Text("Market #\(String(score.config.seed)) · \(score.config.days) days")
            }
            HStack {
                Text("Run \(i+1) · \(name)")
                Spacer()
                Text(dollars(score.cash))
            }.font(face(18,.heavy))
            if compare, let high, high > 0 {
                ProgressView(value:max(0,score.cash),total:high).tint(Color.pine)
            }
            HStack {
                Text("\(score.sales) sold · \(Int(score.rep)) rep")
                Spacer()
                if let margin = score.margin {
                    Text(margin == 0 ? "Tied on cash" : dollars(abs(margin)) + (margin > 0 ? " ahead" : " behind"))
                } else { Text("Solo") }
            }
            if !score.picks.isEmpty {
                Text(score.picks.map { store.catalog.perks[$0]?.name ?? $0 }.joined(separator:" · ")).font(face(14,.medium))
            }
            if current == i || archives[i] != nil {
                Button {
                    do {
                        selection = Selection(id:i,report:try load(i))
                    } catch { unavailable = true }
                } label: {
                    Label("View graphs and results",systemImage:"chart.xyaxis.line")
                }.buttonStyle(Press())
            }
        }
    }
}
