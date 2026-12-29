import SwiftUI

func drinkColor(_ flavor: String) -> Color {
    switch flavor {
    case "mint": Color(rgb:0x33976d)
    case "strawberry": Color(rgb:0xec526d)
    default: Color(rgb:0xe99b06)
    }
}

func dollars(_ n: Double) -> String { (n < -0.001 ? "−" : "") + String(format:"$%.2f",abs(n)) }
func delta(_ n: Double) -> String { (n > 0.001 ? "+" : "") + dollars(n) }
func amount(_ n: Double) -> String { String(format: n == round(n) ? "%.0f" : "%.1f",n) }
func face(_ n: CGFloat, _ weight: Font.Weight = .bold) -> Font {
    .system(size:n,weight:weight,design:.rounded)
}

struct Press: ButtonStyle {
    var primary = false
    var active = false
    var compact = false
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        let fill: Color = primary ? .lemon : active ? .pine : .mintWash
        let edge: Color = primary ? Color(rgb:0xc37c18) : active ? .darkPine : Color(rgb:0x99c6af)
        return configuration.label
            .font(face(primary ? 18 : 14,.heavy))
            .foregroundStyle(active && !primary ? Color.white : .darkPine)
            #if os(iOS)
            .padding(.horizontal, compact ? 6 : 12)
            .frame(minHeight:primary ? 49 : 44)
            #else
            .padding(.horizontal,primary ? 22 : 12)
            .frame(minHeight:primary ? 43 : 31)
            #endif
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
