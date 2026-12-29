import SwiftUI

extension Color {
    init(rgb: Int) {
        self.init(red: Double((rgb >> 16) & 255)/255, green: Double((rgb >> 8) & 255)/255, blue: Double(rgb & 255)/255)
    }
    static let pine = Color(rgb:0x114a40), darkPine = Color(rgb:0x073932)
    static let lemon = Color(rgb:0xffd04a), cream = Color(rgb:0xfffae9)
    static let mintWash = Color(rgb:0xdbf2da), berry = Color(rgb:0xcf424e)
}
func resource(_ name: String) -> NSImage {
    NSImage(contentsOf: Bundle.main.url(forResource:name, withExtension:"png")!)!
}

private let park = resource("park")
private let carts = (0...3).map { resource("cart\($0)") }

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
                   mood:p.mood, drink:p.cup, sip:p.sip)
        if let words = p.words, x > 12, x < size.width - 12 {
            let tagX = min(max(x + p.direction * 10, 75), size.width - 75)
            var tagY = y - 132 * scale
            while tags.contains(where:{ abs($0.0.x - tagX) < 139 && abs($0.0.y - tagY) < 47 }) { tagY -= 47 }
            tags.append((CGPoint(x:tagX, y:max(46,tagY)),words,p.mood))
        }
    }
    for tag in tags { bubble(&ctx, point:tag.0, text:tag.1, mood:tag.2) }
}

private func drawLake(_ ctx: inout GraphicsContext, size: CGSize, time: Double, weather: String, sunset: Bool, service: Bool) {
    let w = size.width, h = size.height
    let artHeight = h * (service ? 0.77 : 1.02)
    let overcast = weather == "cloudy" || weather == "raining"
    let colors: [Color] = sunset ? [Color(rgb:0xff997a),Color(rgb:0xffed98)] :
        (overcast ? [Color(rgb:0x94b2c7), Color(rgb:0xe2efef)] : [Color(rgb:0x6dd3f7),Color(rgb:0xddfff7)])
    ctx.fill(Path(CGRect(origin:.zero, size:size)),with:.linearGradient(Gradient(colors:colors),startPoint:.zero,endPoint:CGPoint(x:0,y:artHeight*0.6)))
    let sy = artHeight * 0.23, sx = w * 0.82
    if !overcast || sunset {
        for i in 0..<3 {
            let r = artHeight * (0.138 - Double(i)*0.026)
            ctx.fill(Path(ellipseIn:CGRect(x:sx-r,y:sy-r,width:r*2,height:r*2)),
                     with:.color(i == 2 ? Color(rgb:0xffdf66) : .white.opacity(0.24)))
        }
    }
    for i in 0..<3 {
        let x = (w * (0.13 + Double(i)*0.36) + time * (4 + Double(i))).truncatingRemainder(dividingBy:w+200) - 100
        let y = artHeight * (i == 1 ? 0.14 : 0.25)
        for j in 0..<4 {
            let r = [18.0,29,21,13][j] * artHeight/310
            ctx.fill(Path(ellipseIn:CGRect(x:x+Double(j)*r*0.55+Double(j)*12,y:y-r,width:r*2,height:r*1.65)),with:.color(.white.opacity(0.55)))
        }
    }
    ctx.fill(Path(CGRect(x:0,y:artHeight*0.85,width:w,height:h-artHeight*0.85)),with:.color(Color(rgb:0xf2cc93)))
    ctx.draw(Image(nsImage:park), in:CGRect(x:0,y:0,width:w,height:artHeight))
    let waterY = artHeight * 0.594
    for i in 0..<13 {
        let x = Double(i) * w/13 + 10 * sin(time*0.82 + Double(i))
        ctx.fill(Path(roundedRect:CGRect(x:x,y:waterY+Double(i%3)*4,width:14 + Double(i%4)*6,height:2),cornerRadius:1),with:.color(.white.opacity(0.45)))
    }
    let boat = (time * 8).truncatingRemainder(dividingBy:w+80) - 40
    var sail = Path()
    sail.move(to:CGPoint(x:boat-16,y:waterY-5))
    sail.addLine(to:CGPoint(x:boat-2,y:waterY-29))
    sail.addLine(to:CGPoint(x:boat-2,y:waterY-5))
    sail.closeSubpath()
    ctx.fill(sail,with:.color(.cream))
    ctx.fill(Path(roundedRect:CGRect(x:boat-20,y:waterY-3,width:32,height:5),cornerRadius:3),with:.color(.berry))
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
    if weather == "raining" {
        ctx.fill(Path(CGRect(origin:.zero,size:size)),with:.color(Color(rgb:0x223c6a).opacity(0.19)))
        var rain = Path()
        for i in 0..<160 {
            let y = (Double(i*137) + time * 300).truncatingRemainder(dividingBy:h+20)
            let x = Double(i*73).truncatingRemainder(dividingBy:w+100) - y*0.15
            rain.move(to:CGPoint(x:x,y:y))
            rain.addLine(to:CGPoint(x:x+2,y:y-11))
        }
        ctx.stroke(rain,with:.color(.white.opacity(0.47)),lineWidth:1.4)
    }
}

private func cart(_ ctx: inout GraphicsContext, x: Double, ground: Double, height: Double, seat: Int, sign: String?) {
    let width = height*0.865
    let box = CGRect(x:x-width/2,y:ground-height,width:width,height:height)
    ctx.fill(Path(ellipseIn:CGRect(x:x-width*0.61,y:ground-height*0.054,width:width*1.22,height:height*0.08)),with:.color(.brown.opacity(0.26)))
    ctx.draw(Image(nsImage:carts[seat]),in:box)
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

    var body: some View {
        TimelineView(.animation(minimumInterval:1/30, paused: reduced || street != nil || still != nil)) { tick in
            let t = street == nil ? (still ?? (reduced ? 5 : tick.date.timeIntervalSinceReferenceDate)) : time
            Canvas { ctx, size in render(&ctx, size, t) }
        }.clipped()
    }

    private func render(_ ctx: inout GraphicsContext, _ size: CGSize, _ t: Double) {
        let w = size.width, h = size.height
        let live = street != nil
        drawLake(&ctx,size:size,time:reduced ? 0 : t,weather:game?.market.weather ?? "sunny",sunset:!live && game?.receipt == true,service:live)
        if let game {
            for i in game.stands.indices {
                let x = station(i,count:game.stands.count) * w
                let plan = game.closed?.results[i].plan ?? (i == 0 ? game.plan : nil)
                let price = plan.map { $0.cups > 0 ? dollars($0.price) : "Closed" } ?? "Setting up"
                let depleted = live && (plan?.cups ?? 0) > 0 && street?.sold(at:t, seat:i) == plan?.cups
                let sign = game.stands[i].name + "  " + (depleted ? "Sold out" : price)
                let height = min((live ? 0.53 : 0.67)*h, 0.237*w, h * 0.88 - 38)
                cart(&ctx,x:x,ground:h*(live ? 0.696 : 0.88),height:height,seat:i,sign:sign)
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
                    let value = "+" + dollars(game?.plan.price ?? 0)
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
                let id = (game?.market.day ?? 0) + [0,4,6,1][k]
                people.append(Pedestrian(id:id,x:x,depth:0.89+0.024*Double(k),direction:dir,walking:1,mood:"happy",cup:k==1 ? "strawberry" : nil))
            }
            drawPeople(&ctx,size:size,people:people,height:min(129,h * (game == nil ? 0.362 : 0.435)),reduced:reduced)
        }
    }
}
