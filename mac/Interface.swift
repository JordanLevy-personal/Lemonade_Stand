import SwiftUI

func dollars(_ n: Double) -> String { (n < -0.001 ? "−" : "") + String(format:"$%.2f",abs(n)) }
func delta(_ n: Double) -> String { (n > 0.001 ? "+" : "") + dollars(n) }
func amount(_ n: Double) -> String { String(format: n == round(n) ? "%.0f" : "%.1f",n) }
func face(_ n: CGFloat, _ weight: Font.Weight = .bold) -> Font {
    .system(size:n,weight:weight,design:.rounded)
}

struct Press: ButtonStyle {
    var primary = false
    var active = false
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        let fill: Color = primary ? .lemon : active ? .pine : .mintWash
        let edge: Color = primary ? Color(rgb:0xc37c18) : active ? .darkPine : Color(rgb:0x99c6af)
        return configuration.label
            .font(face(primary ? 18 : 14,.heavy))
            .foregroundStyle(active && !primary ? Color.white : .darkPine)
            .padding(.horizontal,primary ? 22 : 12)
            .frame(minHeight:primary ? 43 : 31)
            .background {
                RoundedRectangle(cornerRadius:primary ? 14 : 10).fill(fill)
                    .shadow(color:edge,radius:0,y:configuration.isPressed ? 0 : (primary ? 4 : 2))
            }
            .offset(y:configuration.isPressed ? 2 : 0)
            .opacity(enabled ? 1 : 0.5)
            .contentShape(Rectangle())
    }
}

struct Choice: ButtonStyle {
    var selected: Bool
    @Environment(\.isEnabled) var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.horizontal,13).padding(.vertical,9)
            .frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.leading)
            .background {
                RoundedRectangle(cornerRadius:14).fill(selected ? Color.mintWash : Color(rgb:0xfffef6))
                    .shadow(color:(selected ? Color.pine : Color(rgb:0xc8ae70)).opacity(0.35),radius:0,y:2)
            }
            .overlay(RoundedRectangle(cornerRadius:14).stroke(selected ? Color(rgb:0x188064) : Color(rgb:0xe8dcb7),lineWidth:2))
            .opacity(enabled ? 1 : 0.6)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .contentShape(Rectangle())
    }
}

extension View {
    func counterPaper() -> some View {
        padding(.horizontal,22).padding(.vertical,15)
            .background(Color.cream,in:RoundedRectangle(cornerRadius:18))
            .padding(.horizontal,12).padding(.top,10)
    }
}

struct SoundControls: View {
    @ObservedObject var desk: SoundDesk
    @State private var settings = false
    var body: some View {
        HStack(spacing:15) {
            Button {
                desk.choose(desk.track == .cuecraft ? .sound : .cuecraft)
            } label: {
                HStack(spacing:8) {
                    Image(systemName: "music.note")
                    Text(desk.track.rawValue).font(face(14,.heavy))
                    Text(desk.track.source).foregroundStyle(Color.mintWash.opacity(0.83))
                    Image(systemName:"forward.end.fill")
                }
            }.help("Switch soundtracks").accessibilityLabel("Switch soundtrack")
            Button { desk.muted.toggle() } label: {
                Image(systemName:desk.muted ? "speaker.slash.fill" : "speaker.wave.2.fill").frame(width:23)
            }.keyboardShortcut("m",modifiers:[.command,.shift]).help("Mute all sound")
            Button { settings.toggle() } label: {
                Image(systemName:desk.issue == nil ? "slider.horizontal.3" : "exclamationmark.triangle.fill")
            }.help("Sound settings").popover(isPresented:$settings,arrowEdge:.bottom) {
                VStack(alignment:.leading,spacing:16) {
                    Text("Soundtrack").font(face(20,.heavy))
                    ForEach(Track.allCases,id:\.self) { track in
                        Button {
                            desk.choose(track)
                        } label: {
                            HStack {
                                Image(systemName: track == desk.track ? "checkmark.circle.fill" : "circle")
                                Text(track.rawValue).font(face(16))
                                Spacer()
                                Text(track.source).font(face(13,.medium))
                            }
                        }.buttonStyle(.plain)
                    }
                    Slider(value:$desk.music, in:0...0.72) { Text("Music").frame(width:60,alignment:.leading) }
                    Slider(value:$desk.effects, in:0...1, onEditingChanged:{ editing in
                        if !editing { desk.effect("coin") }
                    }) { Text("Effects").frame(width:60,alignment:.leading) }
                    Toggle("Mute all sound",isOn:$desk.muted)
                    if let issue = desk.issue { Text(issue).foregroundStyle(Color.berry) }
                }.padding(20).frame(width:320).foregroundStyle(Color.darkPine).background(Color.cream)
            }
        }.font(face(14)).foregroundStyle(.white).buttonStyle(.plain)
    }
}

struct RootView: View {
    @ObservedObject var store: Store
    var still: Double? = nil
    @State private var sheet: String?
    var body: some View {
        VStack(spacing:0) {
            HStack(spacing:18) {
                if store.home {
                    Label("Lemonade Stand",systemImage:"sun.max.fill").foregroundStyle(Color.lemon).font(face(18,.heavy))
                } else if let game = store.game {
                    Button { store.returnHome() } label: {
                        Label("Market Week",systemImage:"chevron.left").font(face(16,.heavy))
                    }.buttonStyle(.plain)
                    Text("#\(game.config.seed)   ·   " + (store.catalog.variants[game.config.variant]?.name ?? ""))
                        .foregroundStyle(Color.mintWash)
                    if !game.ledger.isEmpty && !store.playing {
                        Button { sheet = "Ledger" } label: { Label("Ledger",systemImage:"book.closed") }.buttonStyle(.plain)
                    }
                }
                Spacer()
                SoundControls(desk:store.audio)
            }.font(face(14)).foregroundStyle(.white).padding(.horizontal,22).frame(height:46).background(Color.darkPine)
            if let g = store.game, !store.home {
                if store.playing, let day = g.closed {
                    Service(store:store,g:g,day:day,street:Promenade(day),still:still)
                } else {
                    ParkView(game:g,still:still).frame(minHeight:145,maxHeight:.infinity)
                    Forecast(game:g)
                    if let day = g.closed {
                        Receipt(store:store,g:g,day:day)
                    } else {
                        Counter(store:store,g:g,shop:{sheet = "Supplies"})
                    }
                }
            } else {
                Welcome(store:store,still:still,showScores:{sheet="Scores"})
            }
        }.foregroundStyle(Color.pine).font(face(14,.semibold)).monospacedDigit()
            .background(Color.pine).tint(Color.pine).preferredColorScheme(.light)
            .frame(minWidth:935,minHeight:720)
            .sheet(isPresented:Binding(get:{sheet != nil},set:{if !$0 { sheet = nil }})) {
                DetailPanel(store:store,kind:sheet ?? "",dismiss:{sheet=nil})
            }
            .alert("Market Week",isPresented:Binding(get:{store.error != nil},set:{if !$0 { store.error=nil }})) {
                Button("OK") { store.error=nil }
            } message: { Text(store.error ?? "") }
    }
}

struct Welcome: View {
    @ObservedObject var store: Store
    let still: Double?
    let showScores: () -> Void
    @State var replace = false
    @State var number = ""
    let rivals = [("bargain","Pip","Low prices and big batches",0),("premium","Bea","Premium fruit and mint",2),("seasonal","Sol","Follows the daily favorite",5)]
    var body: some View {
        VStack(spacing:0) {
            GeometryReader { geo in
                ZStack {
                    ParkView(game:nil,still:still)
                    VStack(spacing:-16) {
                        Text("Market").font(face(79,.black))
                        Text("Week").font(face(81,.black))
                    }.lineSpacing(0).tracking(-3).foregroundStyle(Color.lemon)
                        .shadow(color:.darkPine,radius:0,x:3,y:4)
                        .shadow(color:.darkPine,radius:0,x:-3,y:3)
                        .shadow(color:.darkPine,radius:0,x:0,y:-3)
                        .shadow(color:.cream,radius:0,x:0,y:4)
                        .rotationEffect(.degrees(-5))
                        .scaleEffect(min(1.36,geo.size.height/349))
                        .position(x:geo.size.width*0.306,y:geo.size.height*0.31)
                }
            }.frame(minHeight:200)
            VStack(alignment:.leading,spacing:13) {
                HStack {
                    Text("Your run").font(face(22,.heavy))
                    ForEach([7,14,30],id:\.self) { n in
                        Button("\(n) days") { store.setup.days=n; store.audio.effect("select") }
                            .buttonStyle(Press(active:store.setup.days==n))
                    }
                    Spacer()
                    Text("Market #").help("Use the same number, length, and rivals to replay conditions.")
                    TextField("Number",text:$number).frame(width:98).textFieldStyle(.roundedBorder)
                        .onAppear { number = String(store.setup.seed) }
                        .onChange(of:number) { _,n in store.setup.seed = Int(n) ?? 0 }
                    Button { number = String(Int.random(in:1...999999)); store.audio.effect("select") }
                        label:{ Label("Shuffle",systemImage:"shuffle") }.buttonStyle(Press())
                }
                HStack(spacing:13) {
                    ForEach(["classic","draft","invest"],id:\.self) { key in
                        let chosen = store.setup.variant == key
                        let info = store.catalog.variants[key]!
                        Button { store.setup.variant=key; store.audio.effect("select") } label: {
                            VStack(alignment:.leading,spacing:4) {
                                HStack {
                                    Text(info.name).font(face(18,.heavy))
                                    Spacer()
                                    Image(systemName:chosen ? "checkmark.circle.fill" : "circle")
                                }
                                Text(info.description)
                            }
                        }.buttonStyle(Choice(selected:chosen))
                    }
                }.frame(height:72)
                HStack {
                    Text("Computer rivals").font(face(22,.heavy))
                    Spacer()
                    Text(store.setup.rivals.isEmpty ? "Solo practice" : "Deselect all to play alone.")
                }
                HStack(spacing:13) {
                    ForEach(rivals.indices,id:\.self) { i in
                        let rival = rivals[i]
                        let selected = store.setup.rivals.contains(rival.0)
                        Button {
                            store.setup.rivals = rivals.map{$0.0}.filter { $0 == rival.0 ? !selected : store.setup.rivals.contains($0) }
                            store.audio.effect("pop")
                        } label: {
                            HStack(spacing:8) {
                                Canvas { ctx,size in
                                    ctx.translateBy(x:20,y:size.height-1)
                                    ctx.scaleBy(x:0.47,y:0.47)
                                    drawWalker(&ctx,id:rival.3,stride:0,walking:0,mood:"happy",drink:nil,sip:0)
                                }.frame(width:39,height:64)
                                VStack(alignment:.leading,spacing:5) {
                                    HStack {
                                        Text(rival.1).font(face(18,.heavy))
                                        Spacer()
                                        Image(systemName:selected ? "checkmark.square.fill" : "square")
                                    }
                                    Text(rival.2).font(face(13,.semibold))
                                }
                            }
                        }.buttonStyle(Choice(selected:selected))
                    }
                }.frame(height:83)
            }.counterPaper()
            HStack(spacing:13) {
                let valid = (1...4294967295).contains(store.setup.seed)
                Text(valid ? (store.setup.rivals.isEmpty ? "Set your best cash total." : "Most cash wins. Reputation breaks a tie.") : "Enter a market number from 1 to 4294967295.")
                    .foregroundStyle(.white).font(face(15))
                Spacer()
                if let last = store.game {
                    Button(last.completed ? "Last receipt" : "Resume #\(last.config.seed)") { store.home = false }.buttonStyle(Press())
                }
                if !(store.snapshot?.records.isEmpty ?? true) { Button("Scores",action:showScores).buttonStyle(Press()) }
                Button(store.game?.completed == true && store.game?.config.matches(store.setup) == true ? "Replay market" : "Start run") {
                    if store.game?.completed == false { replace = true }
                    else { store.start() }
                }.disabled(!valid).buttonStyle(Press(primary:true))
            }.padding(.horizontal,24).frame(height:78)
        }.confirmationDialog("Replace the unfinished run?",isPresented:$replace,titleVisibility:.visible) {
            Button("Replace run", role:.destructive) { store.start() }
            Button("Cancel", role:.cancel) {}
        } message: { Text("Completed scores are kept. The unfinished market will be lost.") }
    }
}

struct Forecast: View {
    let game: Game
    var body: some View {
        HStack(spacing:18) {
            Text("Day \(game.market.day) of \(game.config.days)").font(face(19,.heavy)).foregroundStyle(Color.lemon)
            Text("\(game.weathertype)  ·  \(game.market.visitors) visitors")
            Text(game.market.headline).font(face(16,.heavy))
            Spacer()
            Text("Rep \(Int(game.stands[0].reputation)) / 100")
            Text(dollars(game.stands[0].cash)).font(face(20,.heavy)).foregroundStyle(Color.lemon)
        }.foregroundStyle(.white).padding(.horizontal,25).frame(height:42)
    }
}
