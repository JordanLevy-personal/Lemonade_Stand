import SwiftUI
#if os(iOS)
import UIKit
#else
import AppKit
#endif

extension Color {
    init(rgb: Int) {
        self.init(red: Double((rgb >> 16) & 255)/255, green: Double((rgb >> 8) & 255)/255, blue: Double(rgb & 255)/255)
    }
    static let pine = Color(rgb:0x114a40), darkPine = Color(rgb:0x073932)
    static let lemon = Color(rgb:0xffd04a), cream = Color(rgb:0xfffae9)
    static let mintWash = Color(rgb:0xdbf2da), berry = Color(rgb:0xcf424e)
}
func resource(_ name: String) -> Image {
    let url = Bundle.main.url(forResource:name, withExtension:"png")!
    #if os(iOS)
    let art = UIImage(contentsOfFile:url.path)!
    return Image(uiImage:art.preparingForDisplay() ?? art)
    #else
    return Image(nsImage:NSImage(contentsOf:url)!)
    #endif
}

private let park = resource("park")
private let pitchers = Dictionary(uniqueKeysWithValues:["classic","strawberry","mint","empty"].map { ($0,resource("pitcher-"+$0)) })
func pitcherArt(_ flavor: String) -> Image { pitchers[flavor] ?? pitchers["empty"]! }
private let carts = (0...3).map { resource("cart\($0)") }

private let owners = ["You","Pip","Bea","Sol"]
private let portraits = Dictionary(uniqueKeysWithValues:owners.map { ($0, resource("owner-"+$0)) })
private let greetings = Dictionary(uniqueKeysWithValues:owners.map { ($0, resource("owner-"+$0+"-serve")) })

func sellerPortrait(_ name: String) -> Image {
    portraits[name] ?? portraits["You"]!
}

// Keep the pose attached to the original 445 × 514 cart coordinates. The
// transparent window masks the seller behind the cups, awning and register.
private func staffedCart(_ ctx: inout GraphicsContext, box: CGRect, seat: Int, name: String,
                         time: Double, serving: Bool, drinks: [String]) {
    let unit = box.height / 514
    let lift = sin(time * 2.6 + Double(seat) * 2) * 2.2
    let portrait = CGRect(x:box.minX + 162*unit,y:box.minY + (106+lift)*unit,
                          width:180*unit,height:180*unit)
    ctx.draw(serving ? (greetings[name] ?? sellerPortrait(name)) : sellerPortrait(name),in:portrait)
    ctx.draw(carts[seat],in:box)
    for (i,drink) in drinks.enumerated() {
        let origin = box.minX + (130-78*Double(drinks.count-1-i))*unit
        ctx.draw(pitcherArt(drink),in:CGRect(x:origin,y:box.minY+176*unit,width:92*unit,height:102*unit))
    }
}

private func bubble(_ ctx: inout GraphicsContext, point: CGPoint, text: String, mood: String) {
    let happy = mood == "happy" || mood == "delight"
    let ink = happy ? Color.darkPine : Color(rgb:0x823228)
    let w = Double(text.count) * 8.2 + 32
    let rect = CGRect(x:point.x-w/2, y:point.y-38, width:w, height:34)
    var shape = Path(roundedRect:rect, cornerRadius:15)
    shape.move(to:CGPoint(x:point.x-7,y:rect.maxY-2))
    shape.addLine(to: CGPoint(x:point.x-3,y:rect.maxY+9))
    shape.addLine(to: CGPoint(x:point.x+7,y:rect.maxY-2))
    shape.closeSubpath()
    ctx.fill(shape.offsetBy(dx:0,dy:3),with:.color(ink.opacity(0.35)))
    ctx.fill(shape,with:.color(happy ? .white : Color(rgb:0xffedcf)))
    ctx.draw(Text(text).font(.system(size:15,weight:.heavy,design:.rounded)).foregroundColor(ink),at: CGPoint(x:point.x,y:rect.midY))
}

private func drawPeople(_ ctx: inout GraphicsContext, size: CGSize, people: [Pedestrian], height: Double, reduced: Bool) {
    var tags = [(CGPoint,String,String)]()
    for p in people {
        let scale = height / 128 * (0.9 + (p.depth - 0.75) * 0.68)
        let x = p.x * size.width
        let y = p.depth * size.height
        var local = ctx
        local.translateBy(x:x, y:y)
        local.scaleBy(x:scale*p.direction, y:scale)
        local.fill(Path(ellipseIn:CGRect(x:-35,y:-5,width:70,height:9)),with:.color(Color(rgb:0x773719).opacity(0.19)))
        let phase = x * p.direction * .pi * 2 / (72 * scale)
        drawWalker(&local, id:p.id, stride:phase, walking:reduced ? 0 : p.walking,
                   mood:p.mood, drink:p.cup, sip:p.sip, flyer:p.flyer, bib:p.wear == "bib" ? p.direction : nil)
        if let words = p.words, x > 12, x < size.width - 12 {
            let tagX = min(max(x + p.direction * 10, 75), size.width - 75)
            var tagY = y - 132 * scale
            while tags.contains(where:{ abs($0.0.x - tagX) < 139 && abs($0.0.y - tagY) < 47 }) { tagY -= 47 }
            tags.append((CGPoint(x:tagX, y:max(46,tagY)),words,p.mood))
        }
    }
    for tag in tags { bubble(&ctx, point:tag.0, text:tag.1, mood:tag.2) }
}

private func drawBoat(_ ctx: inout GraphicsContext, width w: Double, time: Double, waterY: Double) {
    let boat = (time * 8).truncatingRemainder(dividingBy:w+80) - 40
    var sail = Path()
    sail.move(to:CGPoint(x:boat-16,y:waterY-5))
    sail.addLine(to:CGPoint(x:boat-2,y:waterY-29))
    sail.addLine(to:CGPoint(x:boat-2,y:waterY-5))
    sail.closeSubpath()
    ctx.fill(sail,with:.color(.cream))
    ctx.fill(Path(roundedRect:CGRect(x:boat-20,y:waterY-3,width:32,height:5),cornerRadius:3),with:.color(.berry))
}

private func drawRain(_ ctx: inout GraphicsContext, size: CGSize, time: Double, opacity: Double = 1) {
    let w = size.width, h = size.height
    ctx.fill(Path(CGRect(origin:.zero,size:size)),with:.color(Color(rgb:0x223c6a).opacity(0.19*opacity)))
    var rain = Path()
    for i in 0..<160 {
        let y = (Double(i*137) + time * 300).truncatingRemainder(dividingBy:h+20)
        let x = Double(i*73).truncatingRemainder(dividingBy:w+100) - y*0.15
        rain.move(to:CGPoint(x:x,y:y))
        rain.addLine(to:CGPoint(x:x+2,y:y-11))
    }
    ctx.stroke(rain,with:.color(.white.opacity(0.47*opacity)),lineWidth:1.4)
}

private func drawLake(_ ctx: inout GraphicsContext, size: CGSize, time: Double, light: Daylight, service: Bool) {
    let w = size.width, h = size.height
    let artHeight = h * (service ? 0.77 : 1.02)
    light.sky(&ctx,size:size,horizon:artHeight*0.56,time:time)
    ctx.fill(Path(CGRect(x:0,y:artHeight*0.85,width:w,height:h-artHeight*0.85)),with:.color(Color(rgb:0xf2cc93)))
    ctx.draw(park, in:CGRect(x:0,y:0,width:w,height:artHeight))
    let waterY = artHeight * 0.594
    for i in 0..<13 {
        let x = Double(i) * w/13 + 10 * sin(time*0.82 + Double(i))
        ctx.fill(Path(roundedRect:CGRect(x:x,y:waterY+Double(i%3)*4,width:14 + Double(i%4)*6,height:2),cornerRadius:1),with:.color(.white.opacity(0.45)))
    }
    drawBoat(&ctx,width:w,time:time,waterY:waterY)
    if service {
        for i in 0...2 {
            let y = artHeight*0.97 + Double(i)*h*0.105
            ctx.fill(Path(CGRect(x:0,y:y,width:w,height:2)),with:.color(Color(rgb:0xe6b579)))
            for j in 0...6 {
                let x = (Double(j) + (i % 2 == 0 ? 0.1 : 0.64)) * w/6
                ctx.fill(Path(CGRect(x:x,y:y,width:2,height:h*0.105)),with:.color(Color(rgb:0xe6b579)))
            }
        }
    }
    light.finish(&ctx,size:size,edge:artHeight*0.85,time:time)
    if light.weather == "raining" { drawRain(&ctx,size:size,time:time) }
}

private func cart(_ ctx: inout GraphicsContext, x: Double, ground: Double, height: Double, seat: Int, sign: String?, name: String = "You", time: Double = 0, serving: Bool = false, drinks: [String] = []) {
    let width = height*0.865
    let box = CGRect(x:x-width/2,y:ground-height,width:width,height:height)
    ctx.fill(Path(ellipseIn:CGRect(x:x-width*0.61,y:ground-height*0.054,width:width*1.22,height:height*0.08)),with:.color(.brown.opacity(0.26)))
    staffedCart(&ctx,box:box,seat:seat,name:name,time:time,serving:serving,drinks:drinks)
    if let sign {
        let w = max(105,Double(sign.count)*8.8 + 28)
        let rect = CGRect(x:x-w/2,y:box.minY-34,width:w,height:30)
        ctx.fill(Path(roundedRect:rect.offsetBy(dx:0,dy:3),cornerRadius:9),with:.color(.black.opacity(0.18)))
        ctx.fill(Path(roundedRect:rect,cornerRadius:9),with:.color(.darkPine))
        ctx.draw(Text(sign).font(.system(size:15,weight:.heavy,design:.rounded)).foregroundColor(seat == 0 ? .lemon : .white),at:CGPoint(x:x,y:rect.midY))
    }
}

struct ParkView: View {
    let game: Game?
    var street: Promenade? = nil
    var time: Double = 0
    var still: Double? = nil
    @Environment(\.accessibilityReduceMotion) private var reduced
    #if os(iOS)
    @Environment(\.phoneLandscape) private var landscape
    @Environment(\.phoneEdges) private var edges
    #endif

    var body: some View {
        TimelineView(.animation(minimumInterval:1/30, paused: reduced || street != nil || still != nil)) { tick in
            let t = street == nil ? (still ?? (reduced ? 5 : tick.date.timeIntervalSinceReferenceDate)) : time
            Canvas { ctx, size in
                #if os(iOS)
                renderPhone(&ctx, size, t)
                #else
                render(&ctx, size, t)
                #endif
            }
        }.clipped()
    }

    private func daylight(_ t: Double) -> Daylight {
        Daylight(game:game,progress:street?.progress(at:t) ?? (game?.receipt == true ? 1 : game == nil ? 0.62 : 0),rain:shower(t))
    }
    // It keeps raining on the receipt once a shower has set in.
    private func shower(_ t: Double) -> Double {
        street?.rain(at:t) ?? (game?.receipt == true && game?.closed?.shower != nil ? 1 : 0)
    }

    private func drinks(_ game: Game, _ seat: Int, _ t: Double) -> [String] {
        guard let plan = game.closed?.results[seat].sale ?? (seat == 0 ? game.plan : nil) else { return [] }
        return plan.menu.map { batch in
            let sold = street?.sold(at:t,seat:seat,flavor:batch.flavor) ??
                game.closed.map { $0.results[seat].sales?[batch.flavor] ?? (plan.second == nil ? $0.results[seat].sold : 0) } ?? 0
            return sold >= batch.cups ? "empty" : batch.flavor
        }
    }

    private func render(_ ctx: inout GraphicsContext, _ size: CGSize, _ t: Double) {
        let w = size.width, h = size.height
        let live = street != nil
        drawLake(&ctx,size:size,time:reduced ? 0 : t,light:daylight(t),service:live)
        if let game {
            for i in game.stands.indices {
                let x = station(i,count:game.stands.count) * w
                let plan = game.closed?.results[i].sale ?? (i == 0 ? game.plan : nil)
                let price = plan.map { $0.cups > 0 ? dollars($0.price) : "Closed" } ?? "Setting up"
                let depleted = live && (plan?.cups ?? 0) > 0 && street?.sold(at:t, seat:i) == plan?.cups
                let sign = game.stands[i].name + "  " + (depleted ? "Sold out" : price)
                let height = min((live ? 0.53 : 0.67)*h, 0.237*w, h * 0.88 - 38)
                cart(&ctx,x:x,ground:h*(live ? 0.696 : 0.88),height:height,seat:i,sign:sign,
                     name:game.stands[i].portrait,time:reduced ? 0 : t,serving:!reduced && street?.serving(at:t,seat:i) == true,drinks:drinks(game,i,t))
            }
        } else {
            cart(&ctx,x:w*0.694,ground:h*0.888,height:min(w*0.29,h*0.826),seat:0,sign:nil)
        }
        if let street {
            let people = street.crowd(at:t)
            if reduced {
                if let walk = street.walks.last(where:{ $0.handoff <= t }), var p = walk.at(walk.handoff+0.8) {
                    p.x = walk.target; p.words = walk.words
                    drawPeople(&ctx,size:size,people:[p],height:min(152,h*0.28),reduced:true)
                }
            } else {
                drawPeople(&ctx,size:size,people:people,height:min(152,h*0.28),reduced:false)
                for walk in street.walks where walk.visit.winner == 0 {
                    let age = t - walk.handoff
                    if age < 0 || age > 0.9 { continue }
                    let point = CGPoint(x:w * station(0,count:game?.stands.count ?? 1) + 42, y:h * 0.46 - age * 50)
                    let value = "+" + dollars(walk.visit.paid ?? game?.plan.price ?? 0)
                    var coin = ctx
                    coin.opacity = min(1, (0.9-age)*4)
                    coin.fill(Path(roundedRect:CGRect(x:point.x-37,y:point.y-15,width:74,height:30),cornerRadius:15),with:.color(.pine))
                    coin.draw(Text(value).font(face(16,.heavy)).foregroundColor(.lemon),at:point)
                }
            }
        } else {
            var people = [Pedestrian]()
            for k in 0..<4 {
                let dir = k % 2 == 0 ? 1.0 : -1.0
                let travel = (t * 0.077 + [0,0.34,0.57,0.93][k]).truncatingRemainder(dividingBy:1.2)-0.1
                let x = dir == 1 ? travel : 1-travel
                let id = (game?.market.day ?? 0) + [8,13,5,10][k]
                people.append(Pedestrian(id:id,x:x,depth:0.89+0.024*Double(k),direction:dir,walking:1,mood:"happy",cup:k==1 ? "strawberry" : nil))
            }
            drawPeople(&ctx,size:size,people:people,height:min(129,h * (game == nil ? 0.362 : 0.435)),reduced:reduced)
        }
    }
}

#if os(iOS)
// Keep the simulation's street fractions in either orientation. A narrow
// phone can use two terraces, while a wide phone has one long promenade.
private struct Stage {
    let w, h: Double
    let inset, offset: Double
    let count: Int
    let live: Bool
    let wide, terraced: Bool
    let signHeight, spread, cartHeight, front, back: Double
    let gap: Double // From the rear pavement to the front row's signs.
    var cartWidth: Double { cartHeight * 0.865 }
    var people: Double { min(136, cartHeight * 0.68) }

    init(_ size: CGSize, count: Int, live: Bool, landscape: Bool, leading: Double, longestName: Int) {
        w = size.width
        h = size.height
        self.count = count
        self.live = live
        wide = live && landscape
        // Noon leaves some phones too little street for two rows.
        terraced = live && !wide && count > 2 && h >= 200
        // The water and passing walkers fill the glass. Reserve just enough
        // room for the first seller and speech bubbles beside the camera.
        inset = wide ? leading : 0
        offset = max(0,inset - w * (count == 4 ? 0.045 : 0.08))
        let pitch = count == 1 ? w : (w-offset) * (station(1,count:count) - station(0,count:count))
        // People's names in a room run longer than the solo rivals'. Give a long
        // name its own line above the price.
        signHeight = (wide && pitch < Double(max(122,longestName * 9 + 92))) || (!wide && !terraced && count > 2) ? 36 : 26
        // A short street spends its spare air before it shrinks the carts.
        let air = min(1,max(0,(h - 210) / 110))
        gap = 8 + 10 * air
        if wide {
            // Leave room for the floating sale above the sign and a full
            // stride in front of the cart, including the foreground shadow.
            front = h * 0.71
            spread = max(0,h - front - 33)
            cartHeight = max(1,min((pitch - 8) / 0.865,front - signHeight - 48))
            back = front
        } else if terraced {
            spread = min(32, h * 0.065)
            front = h - 22 - spread
            // Top margin + sign + cart, twice, with the rear pavement between.
            let clear = front - 2 * (signHeight + 2) - gap - (4 + 10 * air) - spread
            cartHeight = max(44, min(w * (count == 4 ? 0.355 : 0.38), clear / 2))
            back = front - cartHeight - signHeight - gap - spread
        } else if live {
            spread = max(30, min(170, h * 0.27))
            front = h - 24 - spread
            let fit = count > 2 ? (pitch - 8) / 0.865 : w * (count == 1 ? 0.56 : 0.41)
            cartHeight = min(fit, front - signHeight - 14)
            back = front
        } else {
            spread = h * 0.08
            front = h * 0.86
            let spacing = count == 1 ? 0.56 : station(1,count:count) - station(0,count:count)
            cartHeight = max(30, min(w * spacing * 0.96 / 0.865, front - signHeight - 10))
            back = front
        }
    }
    func rear(_ seat: Int) -> Bool { terraced && seat % 2 == 1 }
    func ground(_ seat: Int) -> Double { rear(seat) ? back : front }
    func x(_ seat: Int) -> Double { offset + station(seat,count:count) * (w-offset) }
    var edge: Double { back - max(8, cartHeight * 0.08) }
    // The widest a sign can be beside equally wide neighbors in its row,
    // including the signs held inside the edges of the screen.
    func signWidth(_ seat: Int) -> Double {
        let row = (0..<count).filter { rear($0) == rear(seat) }.map(x).sorted()
        var width = w - 8
        for (a,b) in zip(row,row.dropFirst()) { width = min(width,b - a - 4) }
        if row.count > 1 { width = min(width,(w - 8 - row[row.count-2]) * 2/3,(row[1] - 8) * 2/3,(w - 12)/2) }
        return width
    }
}

private struct Figure {
    let person: Pedestrian
    let foot: CGPoint
    let scale: Double

    func draw(_ ctx: inout GraphicsContext, reduced: Bool) {
        var local = ctx
        local.translateBy(x:foot.x, y:foot.y)
        local.scaleBy(x:scale*person.direction, y:scale)
        local.fill(Path(ellipseIn:CGRect(x:-35,y:-5,width:70,height:9)),with:.color(Color(rgb:0x773719).opacity(0.19)))
        drawWalker(&local, id:person.id, stride:foot.x * person.direction * .pi * 2 / (72 * scale),
                   walking:reduced ? 0 : person.walking, mood:person.mood, drink:person.cup, sip:person.sip, flyer:person.flyer,
                   bib:person.wear == "bib" ? person.direction : nil)
    }
}

// Event art, in the units it was drawn in. Everything stands on the ground at
// the middle of its bottom edge.
private let props = Dictionary(uniqueKeysWithValues:["wheel","legs","fair","carnival","run","works","bus"].map { ($0,resource("prop-"+$0)) })
/// The small picture beside the news. A shower has none.
func eventArt(_ event: String) -> Image? { props[event] }

private func drawProp(_ ctx: GraphicsContext, _ name: String, _ width: Double, _ height: Double) {
    ctx.draw(props[name]!,in:CGRect(x:-width/2,y:-height,width:width,height:height))
}

// What an event brought to the park. The wheel turns apart from its legs, so
// the cabins look right at any angle.
private func drawScenery(_ ctx: inout GraphicsContext, event: String, x: Double, ground: Double, scale: Double, time: Double) {
    var local = ctx
    local.translateBy(x:x,y:ground)
    local.scaleBy(x:scale,y:scale)
    switch event {
    case "fair":
        local.scaleBy(x:0.86,y:0.86)
        drawProp(local,"legs",180,220)
        local.translateBy(x:0,y:-130)
        local.rotate(by:.radians((time / 48).truncatingRemainder(dividingBy:1) * 2 * .pi))
        local.translateBy(x:0,y:90)
        drawProp(local,"wheel",180,180)
    case "carnival": drawProp(local,"carnival",230,176)
    case "run": drawProp(local,"run",250,150)
    case "works": drawProp(local,"works",270,150)
    default: break
    }
}

// The tour bus pulls in behind the carts, lets everybody off and drives on.
private func drawBus(_ ctx: inout GraphicsContext, age: Double, width: Double, ground: Double, scale: Double, reduced: Bool) {
    guard age >= 0, age <= 9 else { return }
    let arriving = 1 - pow(1 - min(1,age/1.3),3), leaving = max(0,(age-6.5)/2.5)
    let across = max(0.9,0.55 + 150*scale/width)
    var local = ctx
    local.translateBy(x:width * (reduced ? 0.5 : 0.5 - across*(1-arriving) + across*leaving*leaving),y:ground)
    local.scaleBy(x:scale,y:scale)
    local.fill(Path(ellipseIn:CGRect(x:-150,y:-9,width:300,height:16)),with:.color(.brown.opacity(0.26)))
    drawProp(local,"bus",300,142)
}

// The tree from park.svg, kept as separate artwork so a narrow frame never
// slices or squashes it. Supports only the commands used by those paths.
private func outline(_ data: String) -> Path {
    var path = Path(), here = CGPoint.zero
    var command: Character = "M", number = "", values = [Double]()
    func point(_ i: Int, _ relative: Bool) -> CGPoint {
        CGPoint(x:values[i] + (relative ? here.x : 0), y:values[i+1] + (relative ? here.y : 0))
    }
    func flush() {
        guard let value = Double(number) else { return }
        number = ""
        values.append(value)
        let relative = command.isLowercase
        switch (command, values.count) {
        case ("M",2):
            here = point(0,false); path.move(to:here)
        case ("L",2), ("l",2):
            here = point(0,relative); path.addLine(to:here)
        case ("q",4):
            let end = point(2,true)
            path.addQuadCurve(to:end,control:point(0,true)); here = end
        case ("c",6):
            let end = point(4,true)
            path.addCurve(to:end,control1:point(0,true),control2:point(2,true)); here = end
        default: return
        }
        values = []
    }
    for c in data {
        if c.isLetter {
            flush()
            command = c
            if c == "Z" { path.closeSubpath() }
        } else if c == "-" { flush(); number = "-" }
        else if c == " " { flush() }
        else { number.append(c) }
    }
    flush()
    return path
}

private let treeLayers: [(Path, Color)] = [
    ("M-9 0l5-75-27-31 6-4 22 20 1-47 8 3 1 37 26-25 5 6-30 37L14 0Z", 0x845435),
    ("M-4-24l4-42 4 48Z", 0xac6e39),
    ("M-60-77c-32-3-43-51-15-67-3-28 17-45 43-44 6-21 49-34 71-6 34-10 48 19 47 41 35 23 16 62-10 65-11 24-45 30-68 15-31 24-62 14-68-4Z", 0x328858),
    ("M-71-106c-33-10-18-54 1-55-1-18 15-32 39-27 7-33 55-35 71-6 40-9 59 45 32 58 2 30-31 46-55 34-23 17-42 11-50-3-12 15-32 14-38-1Z", 0x74b93e),
    ("M-70-155q2-39 38-33c9-28 51-39 71-6 13-6 34 3 34 21-25-6-29 8-38 11-8-15-27-12-37 1-20-9-29-3-38 13-2-15-22-13-30-7Z", 0xaed64c),
].map { (outline($0.0), Color(rgb:$0.1)) }

private func drawTree(_ ctx: inout GraphicsContext, x: Double, ground: Double, scale: Double, flip: Bool = false) {
    var local = ctx
    local.translateBy(x:x,y:ground)
    local.scaleBy(x:flip ? -scale : scale,y:scale)
    local.fill(Path(ellipseIn:CGRect(x:-52,y:-6,width:104,height:13)),with:.color(.darkPine.opacity(0.18)))
    for (path,color) in treeLayers { local.fill(path,with:.color(color)) }
    for (x,y) in [(-53.0,-128.0),(11,-147),(56,-116),(11,-96)] {
        let fruit = Path(ellipseIn:CGRect(x:x-6,y:y-8,width:12,height:16))
        local.fill(fruit,with:.color(Color(rgb:0xffdc34)))
        local.stroke(fruit,with:.color(Color(rgb:0xdf9b20)),lineWidth:1.5)
    }
}

private func drawBoards(_ ctx: inout GraphicsContext, width: Double, from top: Double, to bottom: Double) {
    let rect = CGRect(x:0,y:top,width:width,height:bottom-top)
    ctx.fill(Path(rect),with:.color(Color(rgb:0xf2cc93)))
    var y = top, gap = 14.0, row = 0
    var seams = Path()
    while y < bottom {
        let next = min(bottom,y+gap)
        seams.addRect(CGRect(x:0,y:y,width:width,height:1.5))
        for j in 0...4 {
            let x = (Double(j) + (row % 2 == 0 ? 0.18 : 0.67)) * width / 4
            seams.addRect(CGRect(x:x,y:y,width:1.5,height:next-y))
        }
        y = next; gap *= 1.22; row += 1
    }
    ctx.fill(seams,with:.color(Color(rgb:0xe2b075)))
    ctx.fill(Path(CGRect(x:0,y:top-2,width:width,height:5)),with:.color(Color(rgb:0xffe8b5)))
}

private func drawGarden(_ ctx: inout GraphicsContext, width: Double, from top: Double, to bottom: Double, path center: Double) {
    let rect = CGRect(x:0,y:top,width:width,height:bottom-top)
    ctx.fill(Path(rect),with:.linearGradient(Gradient(colors:[Color(rgb:0x79b93b),Color(rgb:0xa8d949)]),
        startPoint:CGPoint(x:0,y:top),endPoint:CGPoint(x:0,y:bottom)))
    ctx.fill(Path(CGRect(x:0,y:top,width:width,height:5)),with:.color(Color(rgb:0xc08c56)))
    var walk = Path()
    walk.move(to:CGPoint(x:center-17,y:top))
    walk.addLine(to:CGPoint(x:center+17,y:top))
    walk.addLine(to:CGPoint(x:center+30,y:bottom))
    walk.addLine(to:CGPoint(x:center-30,y:bottom))
    walk.closeSubpath()
    ctx.fill(walk,with:.color(Color(rgb:0xf2cc93)))
    ctx.stroke(walk,with:.color(Color(rgb:0xffe8b5)),lineWidth:3)
    for i in 0..<26 {
        let x = (Double(i) * 0.618).truncatingRemainder(dividingBy:1) * width
        let y = top + 16 + (Double(i*i) * 0.377).truncatingRemainder(dividingBy:1) * (bottom - top - 28)
        if abs(x-center) < 38 { continue }
        for k in 0..<3 {
            let a = Double(k) * 2.1
            ctx.fill(Path(ellipseIn:CGRect(x:x+cos(a)*2.6-2.2,y:y+sin(a)*2.6-2.2,width:4.4,height:4.4)),
                     with:.color(i % 3 == 0 ? .lemon : .cream))
        }
        ctx.fill(Path(ellipseIn:CGRect(x:x-1.5,y:y-1.5,width:3,height:3)),with:.color(Color(rgb:0xfc9e36)))
    }
}

private func drawShore(_ ctx: inout GraphicsContext, size: CGSize, edge: Double, time: Double, light: Daylight) {
    let w = size.width
    // Keep the original 215...600 horizontal crop between the baked trees.
    // Anchor the path to the terrace without cropping the sky in landscape.
    let unit = w / 385
    let vertical = min(unit,edge/235)
    let top = edge - 264 * vertical
    light.sky(&ctx,size:size,horizon:top + 177*vertical,time:time)
    ctx.draw(park,in:CGRect(x:-215*unit,y:top,width:800*unit,height:320*vertical))
    let waterY = top + 187 * vertical
    for i in 0..<8 {
        let x = Double(i) * w/8 + 7 * sin(time*0.82 + Double(i))
        ctx.fill(Path(roundedRect:CGRect(x:x,y:waterY+Double(i%3)*4,width:10+Double(i%4)*5,height:2),cornerRadius:1),with:.color(.white.opacity(0.5)))
    }
    drawBoat(&ctx,width:w,time:time,waterY:waterY)
}

private func phoneCart(_ ctx: inout GraphicsContext, x: Double, ground: Double, height: Double, seat: Int, name: String = "You", time: Double = 0, serving: Bool = false, drinks: [String] = []) {
    let width = height * 0.865
    ctx.fill(Path(ellipseIn:CGRect(x:x-width*0.56,y:ground-height*0.054,width:width*1.12,height:height*0.08)),with:.color(.brown.opacity(0.26)))
    staffedCart(&ctx,box:CGRect(x:x-width/2,y:ground-height,width:width,height:height),seat:seat,name:name,time:time,serving:serving,drinks:drinks)
}

private func phoneSign(_ ctx: inout GraphicsContext, stage: Stage, seat: Int, name: String, status: String, depleted: Bool) -> CGRect {
    let stacked = stage.signHeight > 30
    let ink: Color = depleted ? .white : seat == 0 ? .lemon : .white
    let padding: Double = stacked ? 12 : 18
    func lettering(_ words: String, _ size: Double) -> GraphicsContext.ResolvedText {
        ctx.resolve(Text(words).font(.system(size:size,weight:.heavy,design:.rounded)).foregroundColor(ink))
    }
    let words = stacked ? name + "\n" + status : name + "  " + status
    let bounds = CGSize(width:400,height:60)
    var size: Double = stacked ? 12 : 14
    var label = lettering(words,size)
    let room = stage.signWidth(seat) - padding
    let natural = label.measure(in:bounds).width
    if natural > room {
        size *= room / natural
        label = lettering(words,size)
    }
    let width = label.measure(in:bounds).width + padding
    let x = min(max(stage.x(seat),width/2+4),stage.w-width/2-4)
    let rect = CGRect(x:x-width/2,y:stage.ground(seat)-stage.cartHeight-stage.signHeight-4,width:width,height:stage.signHeight)
    ctx.fill(Path(roundedRect:rect.offsetBy(dx:0,dy:2),cornerRadius:8),with:.color(.black.opacity(0.18)))
    ctx.fill(Path(roundedRect:rect,cornerRadius:8),with:.color(depleted ? .berry : .darkPine))
    if stacked {
        for (i,line) in [name,status].enumerated() {
            ctx.draw(lettering(line,size),
                     at:CGPoint(x:x,y:rect.minY+11+Double(i)*14))
        }
    } else { ctx.draw(label,at:CGPoint(x:x,y:rect.midY)) }
    return rect
}

// Nearest free positions first. Cart signs and older remarks keep their place.
private let bubbleOffsets: [CGPoint] = stride(from:-96.0,through:24,by:6).flatMap { y in
    stride(from:-84.0,through:84,by:12).map { CGPoint(x:$0,y:y) }
}.sorted { hypot($0.x,$0.y*1.2) < hypot($1.x,$1.y*1.2) }

private func phoneBubbles(_ ctx: inout GraphicsContext, stage: Stage, figures: [Figure], signs: [CGRect]) {
    var taken = signs
    for seat in 0..<stage.count {
        let h = stage.cartHeight
        taken.append(CGRect(x:stage.x(seat)-h*0.31,y:stage.ground(seat)-h*0.8,width:h*0.55,height:h*0.34))
    }
    if stage.wide {
        // On one boardwalk a passing customer's head can be directly under
        // somebody else's remark. Keep faces clear as the two lanes cross.
        for f in figures {
            taken.append(CGRect(x:f.foot.x-34*f.scale,y:f.foot.y-133*f.scale,
                                width:68*f.scale,height:137*f.scale))
        }
    }
    for figure in figures {
        let p = figure.person
        guard let words = p.words, figure.foot.x > 8, figure.foot.x < stage.w - 8 else { continue }
        let happy = p.mood == "happy" || p.mood == "delight"
        let ink = happy ? Color.darkPine : Color(rgb:0x823228)
        let label = ctx.resolve(Text(words).font(face(stage.wide ? 13 : 14,.heavy)).foregroundColor(ink))
        let width = label.measure(in:CGSize(width:220,height:40)).width + (stage.wide ? 16 : 20)
        let height = stage.wide ? 24.0 : 28
        let head = CGPoint(x:figure.foot.x + p.direction * 6,y:figure.foot.y - (stage.wide ? 133 : 118) * figure.scale)
        func box(_ offset: CGPoint) -> CGRect {
            let x = min(max(head.x + offset.x,stage.inset+width/2+4),stage.w-width/2-4)
            return CGRect(x:x-width/2,y:max(4,head.y+offset.y-height-7),width:width,height:height)
        }
        let free = bubbleOffsets.lazy.map(box).first { spot in
            !taken.contains { $0.insetBy(dx:-3,dy:-3).intersects(spot) }
        }
        if stage.wide && free == nil { continue }
        let rect = free ?? box(.zero)
        taken.append(stage.wide ? rect.insetBy(dx:0,dy:-5) : rect)
        var shape = Path(roundedRect:rect,cornerRadius:13)
        if head.y > rect.maxY {
            let root = min(max(head.x,rect.minX+16),rect.maxX-16)
            shape.move(to:CGPoint(x:root-6,y:rect.maxY-2))
            shape.addLine(to:CGPoint(x:root + min(8,max(-8,head.x-root)),y:min(head.y,rect.maxY+9)))
            shape.addLine(to:CGPoint(x:root+6,y:rect.maxY-2))
            shape.closeSubpath()
        }
        ctx.fill(shape.offsetBy(dx:0,dy:2),with:.color(ink.opacity(0.35)))
        ctx.fill(shape,with:.color(happy ? .white : Color(rgb:0xffedcf)))
        ctx.draw(label,at:CGPoint(x:rect.midX,y:rect.midY))
    }
}

private extension ParkView {
    func renderPhone(_ ctx: inout GraphicsContext, _ size: CGSize, _ t: Double) {
        guard size.width > 1, size.height > 1 else { return }
        let motion = reduced ? 0 : t
        if let game {
            let rain = game.market.weather == "raining" ? 1 : shower(t)
            let stage = Stage(size,count:game.stands.count,live:street != nil,landscape:landscape,leading:edges.leading,
                              longestName:game.stands.map(\.name.count).max() ?? 0)
            let light = daylight(t)
            drawShore(&ctx,size:size,edge:stage.edge,time:motion,light:light)
            trees(&ctx,stage)
            if let event = game.market.event { scenery(&ctx,stage,event,motion) }
            if stage.terraced {
                let pavement = stage.back + stage.gap + stage.spread
                let lower = stage.front - max(8,stage.cartHeight*0.08)
                drawBoards(&ctx,width:stage.w,from:stage.edge,to:pavement)
                drawGarden(&ctx,width:stage.w,from:pavement,to:lower,path:stage.w*station(1,count:stage.count))
                drawBoards(&ctx,width:stage.w,from:lower,to:stage.h)
            } else {
                drawBoards(&ctx,width:stage.w,from:stage.edge,to:stage.h)
            }
            light.finish(&ctx,size:size,edge:stage.edge,time:motion)
            if let street { service(&ctx,stage,game,street,t,rain:rain) }
            else {
                for i in game.stands.indices {
                    phoneCart(&ctx,x:stage.x(i),ground:stage.front,height:stage.cartHeight,seat:i,name:game.stands[i].portrait,time:motion,drinks:drinks(game,i,t))
                }
                strollers(&ctx,size,t,height:min(110,stage.h*0.42))
                if rain > 0 { drawRain(&ctx,size:size,time:motion,opacity:rain) }
                for i in game.stands.indices { _ = sign(&ctx,stage,game,i,nil,t) }
            }
        } else {
            let ground = size.height * 0.88
            let height = min(size.width * 0.44,ground - 8)
            let edge = ground - 16
            drawShore(&ctx,size:size,edge:edge,time:motion,light:daylight(t))
            drawTree(&ctx,x:size.width*0.12,ground:edge+2,scale:size.height*0.0017)
            drawBoards(&ctx,width:size.width,from:edge,to:size.height)
            phoneCart(&ctx,x:size.width-height*0.5-6,ground:ground,height:height,seat:0,time:motion)
            strollers(&ctx,size,t,height:min(104,size.height*0.45))
        }
    }

    func trees(_ ctx: inout GraphicsContext, _ stage: Stage) {
        // Tree art is about 210 units wide and 214 high. Fit all of it.
        let width = stage.wide ? 0.23 : stage.terraced ? 0.29 : stage.live ? 0.36 : 0.42
        let scale = min(stage.w * width / 210,(stage.edge - 6) / 216)
        let inset = 107 * scale + 3
        drawTree(&ctx,x:inset,ground:stage.edge+2,scale:scale)
        if !(stage.terraced && stage.count == 4) {
            drawTree(&ctx,x:stage.w-inset,ground:stage.edge+2,scale:scale*0.92,flip:true)
        }
    }

    // Between two carts of the row in front of it, where there is one.
    func scenery(_ ctx: inout GraphicsContext, _ stage: Stage, _ event: String, _ time: Double) {
        let x = stage.terraced ? (stage.count == 4 ? 0.61 : 0.25) : [0,0.24,0.5,0.36,0.5][stage.count]
        drawScenery(&ctx,event:event,x:stage.offset + x*(stage.w-stage.offset),ground:stage.edge+2,
                    scale:min(1,(stage.edge-8)/200,stage.w*0.5/270),time:time)
    }

    func sign(_ ctx: inout GraphicsContext, _ stage: Stage, _ game: Game, _ seat: Int, _ street: Promenade?, _ t: Double) -> CGRect {
        let plan = game.closed?.results[seat].sale ?? (seat == 0 ? game.plan : nil)
        let price = plan.map { $0.cups > 0 ? dollars($0.price) : "Closed" } ?? "Setting up"
        let depleted = (plan?.cups ?? 0) > 0 && (street?.sold(at:t,seat:seat) ?? game.closed?.results[seat].sold) == plan?.cups
        return phoneSign(&ctx,stage:stage,seat:seat,name:game.stands[seat].name,status:depleted ? "Sold out" : price,depleted:depleted)
    }

    func service(_ ctx: inout GraphicsContext, _ stage: Stage, _ game: Game, _ street: Promenade, _ t: Double, rain: Double) {
        if let turn = street.turn, turn.kind == "bus" {
            drawBus(&ctx,age:t-turn.time,width:stage.w,ground:stage.edge+6,scale:stage.people/128*(stage.terraced ? 1.1 : 1.5),reduced:reduced)
        }
        var figures = [(rear: Bool, figure: Figure)]()
        let visible = reduced ? street.walks.last { $0.handoff <= t }.map { [$0] } ?? [] : street.walks
        for walk in visible {
            guard var p = walk.at(reduced ? walk.handoff + 0.8 : t) else { continue }
            let seat = walk.seat
            // A cart on the other boardwalk isn't next to this customer.
            // Keep the disappointed glance, but reserve the speech bubble for
            // the stand they can visibly walk past.
            if !reduced, t < walk.handoff, let missed = walk.visit.outOfStock.first,
               stage.rear(missed) != stage.rear(seat) { p.words = nil }
            // Buyers stop beside a phone cart, instead of covering its middle.
            // Ease in and out with the same approach used by Walk's depth.
            let age = reduced ? 0.8 : t - walk.handoff
            let near = max(0,min(1,1 + min(age,walk.pause-age)/1.1))
            let shift = max(0,min(stage.w*0.07,stage.cartWidth*0.32-stage.w*0.048))
            let dock = stage.x(seat) - station(seat,count:stage.count)*stage.w
            let x = p.x * stage.w + (dock - walk.direction * shift) * near * near * (3 - 2 * near)
            if reduced { p.words = walk.words }
            let depth = max(0,min(1,(p.depth-0.78)/0.19))
            let y = stage.ground(seat) + 12 + depth * stage.spread
            figures.append((stage.rear(seat),Figure(person:p,foot:CGPoint(x:x,y:y),
                scale:stage.people/128*(0.92+depth*0.13)*(p.wear == "kid" ? 0.76 : 1))))
        }
        for rear in [true,false] {
            for i in game.stands.indices where stage.rear(i) == rear {
                phoneCart(&ctx,x:stage.x(i),ground:stage.ground(i),height:stage.cartHeight,seat:i,
                          name:game.stands[i].portrait,time:reduced ? 0 : t,serving:!reduced && street.serving(at:t,seat:i),drinks:drinks(game,i,t))
            }
            for item in figures.filter({ $0.rear == rear }).sorted(by:{ $0.figure.foot.y < $1.figure.foot.y }) {
                item.figure.draw(&ctx,reduced:reduced)
            }
        }
        if rain > 0 { drawRain(&ctx,size:CGSize(width:stage.w,height:stage.h),time:reduced ? 0 : t,opacity:rain) }
        // Signs and speech stay above the rain and every walker.
        var signs = game.stands.indices.map { sign(&ctx,stage,game,$0,street,t) }
        if stage.wide && !reduced {
            signs.append(CGRect(x:stage.x(0)-34,y:signs[0].minY-44,width:68,height:44))
        }
        phoneBubbles(&ctx,stage:stage,figures:figures.map(\.figure),signs:signs)
        guard !reduced else { return }
        for walk in street.walks where walk.visit.winner == 0 {
            let age = t - walk.handoff
            if age < 0 || age > 0.9 { continue }
            let x = stage.wide ? stage.x(0) : min(max(stage.x(0) + walk.direction * stage.cartWidth * 0.3,40),stage.w-40)
            let y = stage.wide ? signs[0].minY - 19 - age * 8 : stage.ground(0) - stage.cartHeight * 0.42 - age * 40
            var coin = ctx
            coin.opacity = min(1,(0.9-age)*4)
            coin.fill(Path(roundedRect:CGRect(x:x-34,y:y-14,width:68,height:28),cornerRadius:14),with:.color(.pine))
            coin.draw(Text("+" + dollars(walk.visit.paid ?? game.plan.price)).font(face(15,.heavy)).foregroundColor(.lemon),at:CGPoint(x:x,y:y))
        }
    }

    func strollers(_ ctx: inout GraphicsContext, _ size: CGSize, _ t: Double, height: Double) {
        for k in 0..<4 {
            let direction = k % 2 == 0 ? 1.0 : -1.0
            let travel = (t * 0.077 + [0,0.34,0.57,0.93][k]).truncatingRemainder(dividingBy:1.3) - 0.15
            let person = Pedestrian(id:(game?.market.day ?? 0) + [8,13,5,10][k],x:direction == 1 ? travel : 1-travel,
                depth:0.9+0.022*Double(k),direction:direction,walking:1,mood:"happy",cup:k == 1 ? "strawberry" : nil)
            Figure(person:person,foot:CGPoint(x:person.x*size.width,y:person.depth*size.height),
                   scale:height/128*(0.94+0.04*Double(k))).draw(&ctx,reduced:reduced)
        }
    }
}
#endif
