import SwiftUI

// Sample the shared palette using market time. Motion settings affect the
// drifting clouds and heat shimmer, never the clock or the weather itself.
struct Daylight {
    let progress, shade, stars: Double
    let top, base: Color
    let weather: String
    init(game: Game?, progress: Double) {
        self.progress = progress
        weather = game?.market.weather ?? "sunny"
        guard let keys = game?.light, let i = keys.firstIndex(where:{ $0.at >= progress }) else {
            top = Color(rgb:0x6dd3f7)
            base = Color(rgb:0xddfff7)
            shade = 0
            stars = 0
            return
        }
        let a = keys[max(0,i-1)], b = keys[i]
        let t = i == 0 ? 0 : (progress - a.at) / (b.at - a.at)
        func mix(_ x: Double, _ y: Double) -> Double { x + (y-x) * t }
        func color(_ x: Int, _ y: Int) -> Color {
            func channel(_ shift: Int) -> Double {
                mix(Double(x >> shift & 255),Double(y >> shift & 255))/255
            }
            return Color(red:channel(16),green:channel(8),blue:channel(0))
        }
        top = color(a.top,b.top)
        base = color(a.base,b.base)
        shade = mix(a.shade,b.shade)
        stars = mix(a.stars,b.stars)
    }

    private func disc(_ x: Double, _ y: Double, _ r: Double) -> Path {
        Path(ellipseIn:CGRect(x:x-r,y:y-r,width:r*2,height:r*2))
    }

    func sky(_ ctx: inout GraphicsContext, size: CGSize, horizon: Double, time: Double) {
        let w = size.width, h = max(1,horizon)
        ctx.fill(Path(CGRect(origin:.zero,size:size)),with:.linearGradient(Gradient(colors:[top,base]),
            startPoint:.zero,endPoint:CGPoint(x:0,y:h)))
        let storm = weather == "raining"
        let cloudy = weather == "cloudy" || storm
        if !cloudy {
            let hot = weather == "hot"
            let r = min(w*0.067,h*0.23,hot ? 46 : 38)
            let x = w * (0.22 + 0.56 * progress)
            let y = h * (0.62 - 0.385 * sin(progress * .pi) + max(0,progress - 0.75)*1.9)
            var sun = ctx
            sun.opacity = 1-stars
            sun.fill(disc(x,y,r*1.65),with:.color(.white.opacity(0.2)))
            sun.fill(disc(x,y,r*1.24),with:.color(.white.opacity(0.36)))
            sun.fill(disc(x,y,r),with:.color(Color(rgb:hot ? 0xff902a : 0xffdf66)))
            sun.fill(disc(x,y,r*(hot ? 0.64 : 0.82)),with:.color(Color(rgb:0xfff399)))
            if hot {
                var rays = Path()
                for i in 0..<12 {
                    let angle = Double(i) * .pi/6
                    func point(_ k: Double) -> CGPoint { CGPoint(x:x+cos(angle)*r*k,y:y+sin(angle)*r*k) }
                    rays.move(to:point(1.26))
                    rays.addLine(to:point(1.62))
                }
                sun.stroke(rays,with:.color(Color(rgb:0xffbe56)),style:StrokeStyle(lineWidth:r*0.17,lineCap:.round))
            }
        }
        if stars > 0 {
            var night = ctx
            night.opacity = stars
            for i in 0..<32 {
                let x = w * Double((17+i*293)%800)/800
                let y = h * Double((9+i*71)%140)/150
                night.fill(disc(x,y,i%4 == 0 ? 2.1 : 1.25),with:.color(.cream))
            }
            let radius = min(w*0.05,h*0.15)
            let moon = disc(w*0.32,h*0.29,radius).subtracting(disc(w*0.32+radius*0.6,h*0.29-radius*0.33,radius))
            night.fill(moon,with:.color(.cream))
        }
        if cloudy {
            let gap = min(116,w / 4)
            let height = min(gap*0.29,h*0.28)
            for i in 0..<(Int(w/gap)+3) {
                let x = Double(i-1) * gap + (time*5).truncatingRemainder(dividingBy:gap*2) - gap
                let y = h * (i % 2 == 1 ? 0.25 : 0.44)
                var cloud = Path()
                cloud.addRoundedRect(in:CGRect(x:x,y:y-height,width:gap*1.2,height:height),cornerSize:CGSize(width:height/2,height:height/2))
                cloud.addPath(disc(x+gap*0.34,y-height,height*0.85))
                cloud.addPath(disc(x+gap*0.71,y-height*1.15,height))
                ctx.fill(cloud,with:.color(Color(rgb:storm ? 0x60769c : 0xcad9e6).opacity(0.94)))
            }
        }
    }

    // Tint the distant shore, then paint the lights, before any customers,
    // carts, price signs or bubbles are drawn.
    func finish(_ ctx: inout GraphicsContext, size: CGSize, edge: Double, time: Double) {
        let rect = Path(CGRect(origin:.zero,size:size))
        let w = size.width
        if weather == "hot" {
            ctx.fill(rect,with:.color(Color(rgb:0xffb325).opacity(0.18*(1-stars))))
            var waves = Path()
            for i in 0..<3 {
                for j in 0..<3 {
                    let x = w * [0.16,0.49,0.82][i] + Double(j-1)*12
                    let y = edge*0.66 + sin(time*3+Double(i+j))*3
                    let scale = min(1,edge / 160) * (j == 1 ? 1.2 : 0.9)
                    waves.move(to:CGPoint(x:x,y:y))
                    waves.addCurve(to:CGPoint(x:x,y:y-30*scale),
                        control1:CGPoint(x:x-10,y:y-12*scale),control2:CGPoint(x:x+9,y:y-18*scale))
                }
            }
            ctx.stroke(waves,with:.color(.cream.opacity(0.8*(1-stars))),style:StrokeStyle(lineWidth:2.5,lineCap:.round))
        }
        guard shade > 0 else { return }
        ctx.fill(rect,with:.color(Color(rgb:0x241e52).opacity(shade)))
        if stars > 0 {
            var lights = ctx
            lights.opacity = min(1,2*stars)
            let y = min(62,edge*0.22), sag = min(30,edge*0.13)
            for span in 0...1 {
                let start = Double(span)*w/2
                var cord = Path()
                cord.move(to:CGPoint(x:start,y:y))
                cord.addQuadCurve(to:CGPoint(x:start+w/2,y:y),control:CGPoint(x:start+w/4,y:y+2*sag))
                lights.stroke(cord,with:.color(Color(rgb:0x3d2e4b)),lineWidth:1.5)
                let count = max(5,Int(w/67))
                for i in 0..<count {
                    let t = (Double(i)+0.5)/Double(count)
                    let x = start + t*w/2, cy = y + 4*sag*t*(1-t) + 3
                    lights.fill(disc(x,cy,9),with:.color(.lemon.opacity(0.24)))
                    lights.fill(disc(x,cy,4),with:.color(.lemon))
                    lights.fill(disc(x,cy,2.2),with:.color(.cream))
                }
            }
        }
    }
}
