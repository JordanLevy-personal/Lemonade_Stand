import SwiftUI

struct MarketOutlook: View {
    let report: Market.Forecast
    let loss: [String:Int]
    // With events about, nobody can promise how many people will come.
    let usual: Bool
    @State private var expanded = false

    var body: some View {
        let likely = report.likely
        Button { expanded.toggle() } label: {
            HStack {
                Label("Tomorrow · \(report.odds[likely,default:0])% \(weatherName(likely).lowercased())",systemImage:weatherSymbol(likely))
                Spacer()
                Image(systemName:expanded ? "chevron.down" : "chevron.right").foregroundStyle(Color.lemon)
            }.frame(minHeight:44).contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityValue(expanded ? "Expanded" : "Collapsed")
        if expanded {
            VStack(alignment:.leading,spacing:6) {
                Text("\(usual ? "Usually " : "")\(report.visitors) visitors if \(weatherName(likely).lowercased()). Heat spoils more lemons overnight.")
                    .fixedSize(horizontal:false,vertical:true)
                ForEach(report.odds.keys.sorted { report.odds[$0,default:0] > report.odds[$1,default:0] ||
                    (report.odds[$0] == report.odds[$1] && $0 < $1) }, id:\.self) { key in
                    HStack {
                        Label(weatherName(key),systemImage:weatherSymbol(key))
                        Spacer(minLength:2)
                        Text("\(report.odds[key,default:0])%").foregroundStyle(Color.lemon)
                        Spacer(minLength:2)
                        Text("\(loss[key,default:0])% lemon loss")
                    }.lineLimit(1).minimumScaleFactor(0.8)
                }
            }.padding(.bottom,8)
        }
    }
}

struct SplitPitcher: View {
    @ObservedObject var store: Store
    let g: Game
    private var options: [String] { ["classic","strawberry","mint"].filter { $0 != g.plan.flavor } }
    private func toggle() {
        let flavor = options.max { g.market.demand[$0,default:0] < g.market.demand[$1,default:0] }!
        let cups = max(1,Int((Double(g.plan.cups)/3).rounded()))
        store.edit { $0.second = $0.second == nil ? Plan.Split(flavor:flavor,cups:cups) : nil }
    }
    var body: some View {
        Divider()
        HStack {
            Text("Second pitcher").font(face(17,.heavy))
            Spacer()
            Button(g.plan.second != nil ? "Use one flavor" : g.plan.cups < 2 ? "Stock 2+ cups" : "Split batch",action:toggle)
                .buttonStyle(Press()).disabled(g.plan.cups < 2)
        }
        if let second = g.plan.second {
            HStack(spacing:8) {
                ForEach(options,id:\.self) { flavor in
                    Button { store.edit { $0.second?.flavor = flavor } } label: {
                        HStack(spacing:4) {
                            pitcherArt(flavor).resizable().scaledToFit().frame(height:26)
                            Text(flavor.capitalized)
                        }.frame(maxWidth:.infinity)
                    }.buttonStyle(Press(active:second.flavor == flavor)).accessibilityLabel("Second pitcher " + flavor)
                        .accessibilityAddTraits(second.flavor == flavor ? .isSelected : [])
                }
            }
            Text("Same mix and price").font(face(14,.medium))
            HStack {
                Text("\(g.plan.cups-second.cups) \(g.plan.flavor)")
                Spacer()
                Text("\(second.cups) \(second.flavor)")
            }
            if g.plan.cups > 2 {
                Slider(value:Binding(get:{ Double(second.cups) },set:{ n in
                    store.edit { $0.second?.cups = Int(n.rounded()) }
                }),in:1...Double(g.plan.cups - 1),step:1)
                    .accessibilityLabel("Second pitcher cups").accessibilityValue("\(second.cups) of \(g.plan.cups)")
            }
        }
    }
}
