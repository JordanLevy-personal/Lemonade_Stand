import Charts
import SwiftUI
import UIKit

enum ReportPanel: String, CaseIterable {
    case cash = "Cash", price = "Price & cost", profit = "Profit", reputation = "Rep"
    static let everything = join(allCases)
    private static func join(_ panels: [ReportPanel]) -> String { panels.map(\.rawValue).joined(separator:"|") }
    static func chosen(_ saved: String) -> [ReportPanel] {
        let names = saved.split(separator:"|").map(String.init)
        let panels = allCases.filter { names.contains($0.rawValue) }
        return panels.isEmpty ? allCases : panels
    }
    /// The last graph stays, so the report always has something to read.
    static func toggled(_ panel: ReportPanel, in saved: String) -> String {
        let shown = chosen(saved)
        let next = allCases.filter { $0 == panel ? !shown.contains($0) : shown.contains($0) }
        return next.isEmpty ? saved : join(next)
    }
}

/// Round steps that cover the numbers, so every gridline has a plain label.
func reportScale(_ values: [Double]) -> [Double] {
    let low = values.min() ?? 0, high = values.max() ?? 0
    let rough = max(high - low,0.1) / 3
    let size = pow(10,floor(log10(rough)))
    let step = size * ([1.0,2,5,10].first { $0 * size >= rough - 1e-9 } ?? 10)
    let first = Int((low / step + 1e-9).rounded(.down))
    let last = max(first + 1,Int((high / step - 1e-9).rounded(.up)))
    return (first...last).map { (Double($0) * step * 100).rounded() / 100 }
}

/// Graphs stacked over the same days. Each keeps its own single scale, and
/// one line reads them all.
struct ReportCharts: View {
    let report: RunReport
    let panels: [ReportPanel]
    @Binding var selection: Int?
    static let inks = [Color(rgb:0x04644f),Color(rgb:0xbd3054),Color(rgb:0x275bc6),Color(rgb:0x874803)]
    private static let dashes: [[CGFloat]] = [[],[5,3],[2,3],[8,3,2,3]]
    private var day: Int { selection ?? report.days }

    /// The same ink and dash as a stand's line.
    static func key(_ seat: Int) -> some View {
        Path { p in p.move(to:CGPoint(x:0,y:4)); p.addLine(to:CGPoint(x:22,y:4)) }
            .stroke(inks[seat],style:StrokeStyle(lineWidth:4,dash:dashes[seat])).frame(width:22,height:8).accessibilityHidden(true)
    }

    var body: some View {
        VStack(alignment:.leading,spacing:12) {
            ForEach(panels,id:\.self) { panel in
                VStack(alignment:.leading,spacing:9) {
                    (Text(title(panel)).font(face(15,.heavy)) + Text(" " + note(panel)).font(face(14,.medium)))
                        .lineLimit(1).minimumScaleFactor(0.75)
                    chart(panel).frame(height:height(panel) + (panel == panels.last ? 18 : 0))
                }
            }
        }
        .accessibilityElement(children:.ignore)
        .accessibilityLabel("Market graphs, " + panels.map { title($0).lowercased() }.joined(separator:", "))
        .accessibilityValue(spoken)
        .accessibilityAdjustableAction { direction in
            selection = min(report.days,max(1,day + (direction == .increment ? 1 : -1)))
        }
    }

    private var spoken: String {
        let me = report.daysPlayed[day-1].me
        return "Day \(day), cash \(dollars(me.stand.cash)), profit \(delta(me.profit))"
    }
    private func title(_ panel: ReportPanel) -> String {
        switch panel {
        case .cash: "Cash"
        case .price: "Price and cost per cup"
        case .profit: "Profit"
        case .reputation: "Reputation"
        }
    }
    private func note(_ panel: ReportPanel) -> String {
        switch panel {
        case .cash: report.finish.stands.count > 1 ? "every stand" : "at closing"
        case .price: "the gap is your margin"
        case .profit: "each day, after waste and gear"
        case .reputation: "out of 100"
        }
    }
    private func height(_ panel: ReportPanel) -> CGFloat {
        switch panel {
        case .cash: 132
        case .price: 100
        default: 84
        }
    }
    private func scale(_ panel: ReportPanel) -> [Double] {
        let days = report.daysPlayed
        switch panel {
        case .cash: return reportScale([0] + days.flatMap { $0.stands.map(\.stand.cash) })
        case .price:
            let open = days.map(\.me).filter { $0.plan.cups > 0 }
            return reportScale(open.isEmpty ? [0] : open.flatMap { [$0.averagePrice!,$0.quote.unitCost] })
        case .profit: return reportScale([0] + days.map(\.me.profit))
        case .reputation: return [0,50,100]
        }
    }
    private func label(_ n: Double, _ panel: ReportPanel) -> String {
        if panel == .reputation { return String(Int(n)) }
        return (n < 0 ? "−$" : "$") + (n == n.rounded() ? String(Int(abs(n))) : String(format:"%.2f",abs(n)))
    }

    private func chart(_ panel: ReportPanel) -> some View {
        let ticks = scale(panel)
        let lastPanel = panel == panels.last
        let days = report.days == 7 ? Array(1...7) : report.days == 14 ? [1,3,5,7,9,11,14] : [1,5,10,15,20,25,30]
        return Chart {
            marks(panel)
            RuleMark(x:.value("Selected day",day))
                .lineStyle(StrokeStyle(lineWidth:1,dash:[3,2])).foregroundStyle(Color(rgb:0x826344))
        }
        .chartLegend(.hidden)
        .chartYScale(domain:ticks.first!...ticks.last!)
        .chartXScale(domain:1...report.days,range:.plotDimension(startPadding:14,endPadding:14))
        .chartXAxis {
            AxisMarks(values:days) { tick in
                if lastPanel, let day = tick.as(Int.self) {
                    AxisValueLabel(centered:false,anchor:.top,collisionResolution:.disabled,horizontalSpacing:0) {
                        Text("\(day)").foregroundStyle(Color.darkPine).font(face(12))
                    }
                }
            }
        }
        .chartYAxis {
            AxisMarks(position:.leading,values:ticks) { tick in
                AxisGridLine().foregroundStyle(Color.pine.opacity(0.18))
                if let n = tick.as(Double.self) {
                    // One width for every graph keeps their days in line.
                    AxisValueLabel(centered:false) {
                        Text(label(n,panel)).font(face(11)).foregroundStyle(Color.pine)
                            .lineLimit(1).minimumScaleFactor(0.7).frame(width:40,alignment:.trailing)
                    }
                }
            }
        }
        .chartOverlay { proxy in
            GeometryReader { geo in
                if let plot = proxy.plotFrame {
                    let left = geo[plot].minX
                    DayScrubber { x in
                        guard let n: Double = proxy.value(atX:x - left) else { return }
                        let next = min(report.days,max(1,Int(n.rounded())))
                        if next != day { selection = next }
                    }
                }
            }
        }
    }

    @ChartContentBuilder private func marks(_ panel: ReportPanel) -> some ChartContent {
        switch panel {
        case .cash: everyone(\.stand.cash)
        case .reputation: everyone(\.stand.reputation)
        case .profit:
            RuleMark(y:.value("Even",0)).lineStyle(StrokeStyle(lineWidth:1)).foregroundStyle(Color(rgb:0x826344))
            ForEach(report.daysPlayed,id:\.market.day) { d in
                BarMark(x:.value("Day",d.market.day),y:.value("Profit",d.me.profit),width:.fixed(report.days > 14 ? 7 : report.days > 7 ? 13 : 22))
                    .foregroundStyle(d.me.profit < 0 ? Color(rgb:0xb02b43) : Self.inks[0]).opacity(d.market.day == day ? 1 : 0.55)
            }
        case .price:
            ForEach(report.daysPlayed.filter { $0.me.plan.cups > 0 },id:\.market.day) { d in
                let price = d.me.averagePrice!, cost = d.me.quote.unitCost
                AreaMark(x:.value("Day",d.market.day),yStart:.value("Cost",min(price,cost)),yEnd:.value("Price",max(price,cost)))
                    .foregroundStyle(Self.inks[0].opacity(0.16))
                LineMark(x:.value("Day",d.market.day),y:.value("Dollars",cost),series:.value("Line","Cost"))
                    .foregroundStyle(Self.inks[3]).lineStyle(StrokeStyle(lineWidth:2,dash:[5,3]))
                LineMark(x:.value("Day",d.market.day),y:.value("Dollars",price),series:.value("Line","Price"))
                    .foregroundStyle(Self.inks[0]).lineStyle(StrokeStyle(lineWidth:3))
                PointMark(x:.value("Day",d.market.day),y:.value("Dollars",price)).foregroundStyle(Self.inks[0]).symbolSize(d.market.day == day ? 60 : 14)
                PointMark(x:.value("Day",d.market.day),y:.value("Dollars",cost)).foregroundStyle(Self.inks[3]).symbolSize(d.market.day == day ? 44 : 10)
            }
        }
    }

    // Draw your line last, on top of the others.
    private func everyone(_ value: KeyPath<RunReport.Result,Double>) -> some ChartContent {
        ForEach(Array(report.finish.stands.indices.reversed()),id:\.self) { seat in
            ForEach(report.daysPlayed,id:\.market.day) { d in
                LineMark(x:.value("Day",d.market.day),y:.value("Value",d.stands[seat][keyPath:value]),series:.value("Stand",seat))
                    .foregroundStyle(Self.inks[seat])
                    .lineStyle(StrokeStyle(lineWidth:seat == 0 ? 3.2 : 1.9,lineJoin:.round,dash:Self.dashes[seat]))
            }
            PointMark(x:.value("Day",day),y:.value("Value",report.daysPlayed[day-1].stands[seat][keyPath:value]))
                .foregroundStyle(Self.inks[seat]).symbolSize(seat == 0 ? 60 : 30)
        }
    }
}

/// Reads sideways drags and taps, and leaves vertical swipes to the page. The
/// graphs fill most of a phone, so they can't be allowed to block scrolling.
private struct DayScrubber: UIViewRepresentable {
    let read: (CGFloat) -> Void
    final class Reader: NSObject, UIGestureRecognizerDelegate {
        var read: (CGFloat) -> Void = { _ in }
        @objc func moved(_ gesture: UIGestureRecognizer) { read(gesture.location(in:gesture.view).x) }
        func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
            guard let pan = gesture as? UIPanGestureRecognizer else { return true }
            let speed = pan.velocity(in:pan.view)
            return abs(speed.x) > abs(speed.y)
        }
    }
    func makeCoordinator() -> Reader { Reader() }
    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        let reader = context.coordinator
        let pan = UIPanGestureRecognizer(target:reader,action:#selector(Reader.moved))
        pan.delegate = reader
        view.addGestureRecognizer(pan)
        view.addGestureRecognizer(UITapGestureRecognizer(target:reader,action:#selector(Reader.moved)))
        return view
    }
    func updateUIView(_ view: UIView, context: Context) { context.coordinator.read = read }
}
