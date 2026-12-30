import SwiftUI

// Artwork faces right. The origin stays on the pavement between the feet.
// Stride is a full left/right cycle in radians, independent of frame rate.
func drawWalker(_ ctx: inout GraphicsContext, id: Int, stride: Double, walking: Double,
                mood: String, drink: String?, sip: Double, flyer: Bool = false, bib: Double? = nil) {
    let n = Int(id.magnitude % UInt(wardrobe.count))
    let look = wardrobe[n]
    let movement = min(1, max(0, walking))
    let taste = drink == nil ? 0 : min(1, max(0, sip))
    let swing = cos(stride) * movement
    let lift = sin(stride) * sin(stride) * movement
    var canvas = ctx
    canvas.scaleBy(x: look.size, y: look.size)
    let pen = WalkerPen(ctx: canvas)
    let hip = CGPoint(x: 0, y: -46 + 2 * movement - 2.8 * lift)
    let body = pen.at(0, hip.y)
    let tilt: Double
    switch mood {
    case "delight": tilt = -0.13
    case "sad": tilt = 0.18
    case "unsure": tilt = 0.10
    default: tilt = 0
    }
    let angle = tilt * (1 - taste) + swing * 0.026 + taste * 0.11
    let head = body.at(2 + swing, -53 + 2 * tilt, angle)

    // Draw from the far side to the near side. The drink hand has a second
    // target so the wrist follows the drink all the way to the mouth.
    let far = CGPoint(x: 10 + swing * 16, y: -2 - abs(swing) * 4)
    body.arm(look, from: CGPoint(x: 6, y: -26), to: far, near: false)
    pen.leg(look, hip: hip, phase: stride + .pi, movement: movement, near: false)
    pen.leg(look, hip: hip, phase: stride, movement: movement, near: true)
    body.shirt(look, kind: n)
    // High on the chest, where an arm holding a cup leaves it in view. `bib` is
    // the way they face, because a mirrored walker still needs a readable number.
    if let bib { body.at(7, -22, 0.06).number(facing: bib) }
    head.face(look, kind: n, mood: mood, sipping: taste > 0.7)

    if let drink {
        // Straw tip is six points behind and 20 points above the hand.
        let mouth = CGPoint(x: 2 + swing + 13 * cos(angle) - 10 * sin(angle),
                            y: -53 + 2 * tilt + 13 * sin(angle) + 10 * cos(angle))
        let wrist = CGPoint(x: 21 - 1.2 * swing, y: -10 - 2 * lift)
        let hand = wrist.towards(CGPoint(x: mouth.x + 6, y: mouth.y + 20), taste)
        body.at(hand.x, hand.y).cup(drink)
        body.arm(look, from: CGPoint(x: -9, y: -26), to: hand, near: true)
    } else if flyer {
        // Held out in front, where the cup will be once they buy one.
        let hand = CGPoint(x: 21 - 1.2 * swing, y: -10 - 2 * lift)
        body.at(hand.x, hand.y, 0.16).sheet()
        body.arm(look, from: CGPoint(x: -9, y: -26), to: hand, near: true)
    } else {
        let hand = CGPoint(x: -3 - 21 * swing, y: 6 - 7 * abs(swing) - 3 * swing)
        body.arm(look, from: CGPoint(x: -9, y: -26), to: hand, near: true)
    }
}

private struct Outfit {
    let skin, hair, top, bottom, trim: Color
    let size: Double
    let shorts: Bool

    init(_ skin: Int, _ hair: Int, _ top: Int, _ bottom: Int, _ trim: Int,
         _ size: Double, shorts: Bool = false) {
        self.skin = dye(skin)
        self.hair = dye(hair)
        self.top = dye(top)
        self.bottom = dye(bottom)
        self.trim = dye(trim)
        self.size = size
        self.shorts = shorts
    }
}

private func dye(_ hex: Int) -> Color {
    Color(red: Double(hex >> 16) / 255, green: Double((hex >> 8) & 255) / 255, blue: Double(hex & 255) / 255)
}

private let ink = dye(0x432d38)
private let cream = dye(0xfff8e3)
private let lemon = dye(0xffcf42)
private let shade = ink.opacity(0.22)
private struct WalkerArt: Decodable {
    let kind: Int
    let colors: [Int]
    let size: Double
    let shorts: Bool
}
private let newWalkers: [WalkerArt] = {
    let url = Bundle.main.url(forResource:"wardrobe",withExtension:"json")!
    return try! JSONDecoder().decode([WalkerArt].self,from:Data(contentsOf:url))
}()
private let headwear = Dictionary(uniqueKeysWithValues:newWalkers.map { ($0.kind, resource("hat\($0.kind)")) })
private let wardrobe = [
    Outfit(0xffb683, 0x7a3934, 0x1ab9ab, 0x406a9e, 0x5a7aea, 0.86, shorts: true),
    Outfit(0x9b5035, 0x30263d, 0xff7656, 0x554279, 0x51e0bc, 0.98, shorts: true),
    Outfit(0xce825d, 0x994626, 0x6cc7bd, 0xa55899, 0x9c4e96, 0.93, shorts: true),
    Outfit(0xde8656, 0x6d352e, 0xff9140, 0x4780a6, 0xe96a3c, 0.97),
    Outfit(0xc47147, 0x35263b, 0xf76689, 0x8d427a, 0xffc93d, 0.80, shorts: true),
    Outfit(0xffc799, 0x342943, 0x4e75bc, 0x385e88, 0xff9657, 0.96),
    Outfit(0xf2a378, 0x532940, 0xe85d66, 0x267c88, 0xffcd51, 0.93),
    Outfit(0x824129, 0x302435, 0x739af5, 0x255c65, 0xff9b53, 0.98),
] + newWalkers.map { art in
    let c = art.colors
    return Outfit(c[0],c[1],c[2],c[3],c[4],art.size,shorts:art.shorts)
}
let walkerCount = wardrobe.count

private extension CGPoint {
    func towards(_ other: CGPoint, _ part: Double) -> CGPoint {
        CGPoint(x: x + (other.x - x) * part, y: y + (other.y - y) * part)
    }

    // Equal-length links between a fixed shoulder/hip and a moving wrist/ankle.
    func joint(to end: CGPoint, length: Double, bend: Double) -> CGPoint {
        let dx = end.x - x
        let dy = end.y - y
        let span = max(0.001, hypot(dx, dy))
        let flex = sqrt(max(0, length * length - span * span / 4)) * bend
        return CGPoint(x: x + dx / 2 + dy / span * flex, y: y + dy / 2 - dx / span * flex)
    }
}

private struct WalkerPen {
    let ctx: GraphicsContext

    func at(_ x: Double, _ y: Double, _ radians: Double = 0) -> WalkerPen {
        var copy = ctx
        copy.translateBy(x: x, y: y)
        copy.rotate(by: .radians(radians))
        return WalkerPen(ctx: copy)
    }

    func paint(_ path: Path, _ color: Color, _ width: Double = 1.9) {
        ctx.fill(path, with: .color(color))
        if width > 0 { line(path, ink, width) }
    }

    func line(_ path: Path, _ color: Color, _ width: Double) {
        ctx.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round))
    }

    func oval(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ color: Color, _ border: Double = 0) {
        paint(Path(ellipseIn: CGRect(x: x - w / 2, y: y - h / 2, width: w, height: h)), color, border)
    }

    func shape(_ color: Color, _ width: Double = 1.9, _ draw: (inout Path) -> Void) {
        var path = Path()
        draw(&path)
        path.closeSubpath()
        paint(path, color, width)
    }

    func arc(_ a: Double, _ b: Double, _ cx: Double, _ cy: Double, _ x: Double, _ y: Double,
             _ color: Color = ink, _ width: Double = 2) {
        var p = Path()
        p.start(a, b)
        p.curve(cx, cy, x, y)
        line(p, color, width)
    }

    func limb(_ a: CGPoint, _ b: CGPoint, _ c: CGPoint, _ color: Color, _ width: Double, dark: Bool) {
        var p = Path()
        p.move(to: a)
        p.addLine(to: b)
        p.addLine(to: c)
        line(p, ink, width + 3.6)
        line(p, color, width)
        if dark { line(p, shade, width) }
    }

    func leg(_ look: Outfit, hip: CGPoint, phase: Double, movement: Double, near: Bool) {
        // One foot is always planted. During recovery the shoe rolls up
        // behind the knee, then levels out just before the next contact.
        let t = phase / .pi - 2 * floor(phase / (2 * .pi))
        let lift = t <= 1 ? 0 : -sin(t * .pi)
        let reach = t <= 1 ? 1 - 2 * t : cos(t * .pi)
        let rear = near ? -1.0 : 1.0
        let root = CGPoint(x: rear * 3.5, y: hip.y)
        let foot = CGPoint(x: 18 * movement * reach + 6 * rear * (1 - movement),
                           y: -6.5 - 10 * lift * movement)
        let knee = root.joint(to: foot, length: 20 + 1.3 * movement, bend: 1)
        limb(root, knee, foot, look.shorts ? look.skin : look.bottom, look.shorts ? 8.5 : 11, dark: !near)
        if look.shorts {
            let hem = root.towards(knee, 0.52)
            limb(root, root, hem, look.bottom, 12, dark: !near)
        }
        let shoe = at(foot.x, foot.y, lift * movement * (0.22 - 0.38 * reach))
        shoe.shape(look.trim) { p in
            p.start(-6, -2); p.curve(0, 0, 4, -3); p.go(7, 0)
            p.curve(14, 0, 13, 6); p.go(-6, 6)
        }
        shoe.arc(-5, 4, 3, 4, 12, 4, cream, 2.2)
        shoe.arc(5, -1, 5, 0, 4, 1, cream, 1.8)
    }

    func arm(_ look: Outfit, from: CGPoint, to: CGPoint, near: Bool) {
        let elbow = from.joint(to: to, length: 17.6, bend: -1)
        if near { oval(to.x, to.y, 11.5, 11.5, ink) }
        limb(from, elbow, to, look.skin, 8, dark: !near)
        let sleeve = from.towards(elbow, 0.48)
        limb(from, from, sleeve, look.top, 12.5, dark: !near)
        if near {
            oval(to.x, to.y, 8, 8, look.skin)
        }
    }

    func shirt(_ look: Outfit, kind: Int) {
        let skirt = kind == 2 || kind == 4 || kind == 10
        oval(0, -34, 16, 16, look.skin, 1.7)
        if [4,7,9,12].contains(kind) {
            paint(Path(roundedRect: CGRect(x: -25, y: -30, width: 14, height: 32), cornerRadius: 6), look.trim)
            arc(-21, -14, -20, -13, -17, -14, cream, 3)
        }
        shape(look.top) { p in
            p.start(-17, 0); p.go(-14, -23); p.curve(-13, -34, 1, -34)
            p.curve(13, -34, 15, -18); p.go(16, -6)
            if skirt {
                p.go(23, 13); p.curve(0, 21, -22, 13)
            } else {
                p.go(17, 1); p.curve(0, 6, -17, 1)
            }
        }
        if skirt {
            arc(-19, 10, 0, 15, 20, 10, cream, 3)
            arc(-13, -6, 0, -3, 14, -6, look.trim, 4)
        } else if kind == 8 {
            for y in [-21.0,-13,-5] { arc(-12,y,2,y+3,14,y,look.bottom,4) }
            shape(look.trim,1) { p in
                p.start(-7,-32); p.go(5,-26); p.go(12,-31); p.go(6,-20)
            }
        } else if kind == 13 || kind == 14 {
            shape(cream) { p in
                p.start(-10,-32); p.go(-4,-32); p.go(0,-22); p.go(14,-22)
                p.go(17,2); p.curve(0,7,-12,3); p.go(-5,-21)
            }
            arc(0,-10,7,-5,13,-11,look.top,2)
            oval(6,-16,5,5,kind == 13 ? look.top : lemon)
        } else if kind == 11 {
            shape(lemon,1.2) { p in
                p.start(6,-26); p.go(-2,-13); p.go(5,-14); p.go(1,-3)
                p.go(14,-18); p.go(7,-17); p.go(12,-26)
            }
        } else if kind == 3 {
            shape(look.bottom) { p in
                p.start(-16, -8); p.go(-4, -9); p.go(-5, -29); p.go(1, -29)
                p.go(4, -19); p.go(15, -18); p.go(17, 3); p.curve(2, 8, -17, 2)
            }
            oval(2, -16, 4, 4, lemon)
            arc(5, -7, 10, -3, 13, -8, cream, 1.7)
        } else if kind == 5 || kind == 15 {
            arc(4, -31, 6, -25, 6, -21, cream, 2.2)
            arc(8, -31, 12, -23, 12, -21, cream, 2.2)
            arc(-15, -3, -1, -1, 14, -3, shade, 3)
        } else {
            arc(-14, -14, 0, -10, 14, -14, kind == 1 ? lemon : cream, 5)
            if kind == 6 { arc(-14, -4, -3, -1, 14, -4, cream, 4) }
        }
    }

    func face(_ look: Outfit, kind: Int, mood: String, sipping: Bool) {
        let smiles = mood == "delight" || mood == "happy"
        if kind == 10 {
            for i in 0..<4 {
                oval(-19 - sin(Double(i))*6,Double(i)*8-6,15,16,look.hair,1.6)
            }
            oval(-19,20,11,6,look.trim,1.4)
        }
        if kind == 1 || kind == 2 || kind == 4 {
            let bun = kind == 4 ? 0.0 : -13.0
            oval(-21, bun, 25, 26, look.hair, 1.9)
            if kind == 4 { oval(-21, 11, 17, 21, look.hair, 1.8) }
            arc(-29, bun, -28, bun - 9, -20, bun - 9, shade, 2.8)
        }
        shape(look.skin) { p in
            p.start(-17, -1); p.curve(-17, -22, 3, -21)
            p.curve(20, -20, 20, -1); p.curve(27, 4, 20, 5)
            p.curve(19, 18, 5, 18); p.curve(-12, 19, -17, 7)
        }
        oval(-14, 3, 10, 12, look.skin, 1.7)
        arc(-16, 2, -15, 1, -13, 4, shade, 2)
        oval(3, 6, 9, 5.5, dye(0xf65f54).opacity(0.58))
        if kind == 3 {
            shape(look.hair, 1.6) { p in
                p.start(-10, 6); p.curve(-1, 14, 6, 11)
                p.curve(14, 19, 19, 13); p.curve(19, 24, 6, 24); p.curve(-11, 24, -10, 6)
            }
        }

        if mood == "delight" || sipping {
            arc(6, 1, 10, -5, 14, 1, ink, 2.8)
        } else {
            oval(10, 0, 6.8, 9, ink)
            oval(11, -2, 2.7, 3.1, .white)
        }
        if mood == "sad" {
            arc(5, -10, 10, -6, 14, -6)
        } else if mood == "unsure" {
            arc(5, -6, 9, -13, 14, -9)
        } else {
            arc(6, -7, 9, -10, 13, -8)
        }
        if sipping {
            oval(13, 10, 4.5, 4.8, ink)
        } else if smiles {
            shape(cream, 1.5) { p in
                p.start(7, 8); p.curve(13, 10, 18, 7); p.curve(14, 20, 7, 8)
            }
        } else if mood == "sad" {
            arc(9, 13, 14, 7, 17, 12, ink, 2.1)
        } else if mood == "unsure" {
            oval(14, 10, 4.5, 5, ink)
        } else {
            arc(9, 10, 12, 13, 16, 9, ink, 1.9)
        }

        if [2,7,14].contains(kind) {
            arc(-12, 0, -4, -3, 2, -1, ink, 2.4)
            oval(10, -1, 17.5, 17.5, cream.opacity(0.12), 2.4)
            arc(4, -4, 5, -6, 7, -6, cream, 1.7)
        }
        shape(look.hair) { p in
            p.start(-17, -1); p.curve(-27, -23, -5, -24)
            p.curve(18, -31, 22, -12)
            p.curve(15, -10, 8, -15); p.curve(6, -9, -2, -8)
            p.go(-3, -13); p.curve(-5, -7, -10, 2); p.go(-13, -1)
        }

        switch kind {
        case 0:
            shape(look.trim) { p in
                p.start(-23, -5); p.curve(-25, -28, -3, -29)
                p.curve(13, -29, 17, -17)
            }
            shape(cream) { p in
                p.start(-22, -8); p.curve(14, -24, 31, -15)
                p.curve(35, -11, 18, -12); p.curve(0, -12, -21, -4)
            }
            oval(2, -22, 8, 7, cream)
        case 1:
            arc(-19, -8, -7, -21, 19, -15, ink, 7)
            arc(-19, -8, -7, -21, 19, -15, look.trim, 4.5)
            oval(-14, 9, 5, 5, lemon, 1)
        case 2:
            arc(-17, -9, -8, -11, -5, -18, shade, 2.5)
            oval(-14, 8, 5.5, 5.5, cream, 1)
        case 3:
            shape(look.trim) { p in
                p.start(-24, -12); p.curve(-22, -30, -3, -30)
                p.curve(17, -31, 20, -17)
            }
            arc(-21, -10, -4, -16, 21, -15, ink, 10)
            arc(-21, -10, -4, -16, 21, -15, lemon, 6.5)
        case 4:
            shape(look.top) { p in
                p.start(-21, -10); p.curve(-38, -14, -30, -25)
                p.go(-21, -20); p.curve(-13, -34, -9, -23); p.go(-14, -15)
            }
            oval(-20, -16, 8, 8, lemon, 1.5)
            oval(-14, 9, 5, 5, lemon, 1)
        case 5:
            arc(-14, -3, -18, -28, 4, -26, ink, 7)
            arc(-14, -3, -18, -28, 4, -26, look.trim, 3.4)
            paint(Path(roundedRect: CGRect(x: -23, y: -6, width: 15, height: 20), cornerRadius: 7), look.trim)
            oval(-15, 4, 6, 9, cream.opacity(0.7))
        case 6:
            shape(lemon) { p in
                p.start(-19, -9); p.go(-15, -24)
                p.curve(-11, -29, 10, -27); p.curve(14, -27, 17, -14)
            }
            arc(-16, -13, 1, -18, 15, -17, look.top, 4)
            at(0, -12, -0.12).oval(0, 0, 62, 8, lemon, 1.7)
        case 7:
            for (x, y) in [(-16.0, -12.0), (-13, -19), (-5, -22), (5, -22), (15, -19)] {
                oval(x, y, 17, 16, look.hair)
            }
            arc(-13, -18, -9, -25, -3, -23, cream.opacity(0.18), 2.8)
        default:
            if let hat = headwear[kind] {
                ctx.draw(hat,in:CGRect(x:-40,y:-42,width:80,height:64))
            }
        }
    }

    // Pinned on for a race.
    func number(facing: Double) {
        paint(Path(roundedRect: CGRect(x: -10, y: -8.5, width: 20, height: 17), cornerRadius: 2), cream, 1.7)
        var digits = Path()
        digits.start(-6, -3.5); digits.go(-2.5, -3.5); digits.go(-2.5, 4)
        digits.start(1.5, -3.5); digits.go(6, -3.5); digits.go(2.5, 4)
        line(digits.applying(CGAffineTransform(scaleX: facing, y: 1)), dye(0xe5452f), 2.2)
    }
    func sheet() {
        shape(lemon) { p in
            p.start(-7, -20); p.go(11, -20); p.go(11, 5); p.go(-7, 5)
        }
        for y in [-14.0, -8, -2] { arc(-3, y, 2, y, y > -4 ? 3 : 7, y, ink, 1.7) }
    }
    func cup(_ flavor: String) {
        let fill = flavor == "mint" ? dye(0x47d5a2) : flavor == "strawberry" ? dye(0xff6b8a) : lemon
        arc(-6, -20, 1, -21, 3, -3, ink, 4)
        arc(-6, -20, 1, -21, 3, -3, cream, 1.8)
        shape(fill) { p in
            p.start(-3, -10); p.go(12, -10); p.go(10, 8); p.go(-1, 8)
        }
        arc(-4, -10, 4, -10, 13, -10, ink, 5)
        arc(-4, -10, 4, -10, 13, -10, cream, 2)
        arc(8, -5, 8, -4, 7, 1, cream, 2)
    }
}

private extension Path {
    mutating func start(_ x: Double, _ y: Double) { move(to: CGPoint(x: x, y: y)) }
    mutating func go(_ x: Double, _ y: Double) { addLine(to: CGPoint(x: x, y: y)) }
    mutating func curve(_ cx: Double, _ cy: Double, _ x: Double, _ y: Double) {
        addQuadCurve(to: CGPoint(x: x, y: y), control: CGPoint(x: cx, y: cy))
    }
}
