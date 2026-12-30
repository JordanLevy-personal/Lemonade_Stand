import SwiftUI

extension Color {
    /// Behind anything you can still decide.
    static let seaWash = Color(rgb:0xdcf3ef)
}

/// Five cents up or down from wherever the price is now.
func stepped(_ price: Double, _ steps: Int, ceiling: Double?) -> Double {
    min(ceiling ?? .infinity,max(0,((price * 20).rounded() + Double(steps)) / 20))
}

/// A number with a button on each side. Holding a button keeps going.
struct PhoneStepper: View {
    let label, value: String
    var down = true, up = true
    var width: CGFloat = 64
    let step: (Int) -> Void

    var body: some View {
        HStack(spacing:3) {
            Button { step(-1) } label: { Image(systemName:"minus").frame(width:18) }
                .disabled(!down).accessibilityLabel("Decrease " + label)
            Text(value).font(face(20,.heavy)).lineLimit(1).minimumScaleFactor(0.7).frame(width:width)
                .accessibilityLabel(label + ", " + value)
            Button { step(1) } label: { Image(systemName:"plus").frame(width:18) }
                .disabled(!up).accessibilityLabel("Increase " + label)
        }.buttonStyle(Press()).buttonRepeatBehavior(.enabled)
    }
}

/// The price on your cart while the stand is open. The street waits while you
/// choose, and only people who haven't come into view will see the new one.
struct PhonePricing: View {
    let price: Double
    let ceiling: Double?
    let left, coming: Int
    var bus = false
    let choose: (Double) -> Void
    @Environment(\.phoneLandscape) private var wide

    var body: some View {
        let open = left > 0 && coming > 0
        VStack(alignment:.leading,spacing:wide ? 1 : 4) {
            HStack(spacing:4) {
                Text(wide ? "Price" : "Your price").font(face(wide ? 15 : 17,.heavy)).lineLimit(1).minimumScaleFactor(0.75)
                Spacer(minLength:0)
                PhoneStepper(label:"your price",value:dollars(price),down:open && price > 0.001,
                             up:open && price < (ceiling ?? .infinity) - 0.001,width:wide ? 56 : 64) {
                    choose(stepped(price,$0,ceiling:ceiling))
                }
            }
            Group {
                Text((left > 0 ? "\(left) cup\(left == 1 ? "" : "s") left" : "Sold out") + " · " + people(coming) + " to come" + (bus ? ", and a tour bus" : ""))
                    .lineLimit(bus ? 2 : 1).fixedSize(horizontal:false,vertical:true)
                if let ceiling { Text(dollars(ceiling) + " at most with Happy hour") }
            }.font(face(13,.semibold)).lineLimit(1).minimumScaleFactor(0.75)
        }.foregroundStyle(Color.darkPine).padding(.horizontal,wide ? 8 : 12).padding(.vertical,wide ? 4 : 8)
            .background(Color.seaWash,in:RoundedRectangle(cornerRadius:12))
    }
}
