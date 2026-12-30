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

/// One thing you can change while the stand is open, with its buttons beside
/// the name and anything you need to know below.
struct PhoneControl<Buttons: View, Extra: View>: View {
    let name: String
    @ViewBuilder let buttons: Buttons
    @ViewBuilder let extra: Extra
    @Environment(\.phoneLandscape) private var wide

    var body: some View {
        VStack(alignment:.leading,spacing:wide ? 2 : 5) {
            HStack(spacing:4) {
                Text(name).font(face(wide ? 15 : 17,.heavy)).lineLimit(1).minimumScaleFactor(0.75)
                Spacer(minLength:0)
                buttons
            }
            extra.font(face(wide ? 12 : 13,.semibold))
        }.foregroundStyle(Color.darkPine).padding(.horizontal,wide ? 8 : 12).padding(.vertical,wide ? 4 : 8)
            .background(Color.seaWash,in:RoundedRectangle(cornerRadius:12))
    }
}

/// The price on your cart. The day carries on while you change it, and whoever
/// gets to your stand next pays what the sign says.
struct PhonePricing: View {
    let price: Double
    let ceiling: Double?
    /// Whether anybody could still buy at a new price.
    let open: Bool
    let charge: (Double) -> Void
    @Environment(\.phoneLandscape) private var wide

    var body: some View {
        PhoneControl(name:wide ? "Price" : "Your price") {
            PhoneStepper(label:"your price",value:dollars(price),down:open && price > 0.001,
                         up:open && price < (ceiling ?? .infinity) - 0.001,width:wide ? 56 : 64) {
                charge(stepped(price,$0,ceiling:ceiling))
            }
        } extra: {
            if let ceiling { Text(dollars(ceiling) + " at most with Happy hour").lineLimit(1).minimumScaleFactor(0.75) }
        }
    }
}
