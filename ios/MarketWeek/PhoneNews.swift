import SwiftUI

/// The picture an event puts on the street, small enough to sit beside words.
struct EventMark: View {
    let event: String
    var body: some View {
        if let art = eventArt(event) { art.resizable().scaledToFit() }
        else { Image(systemName:"cloud.heavyrain.fill").resizable().scaledToFit().foregroundStyle(Color(rgb:0x60769c),Color(rgb:0x2f8fd0)).padding(4) }
    }
}

/// An event in words. Before the day it says who is coming, and leaves what
/// they want for the player to work out. Afterwards it says what happened.
struct PhoneNews: View {
    let news: News
    var evening = false
    @Environment(\.phoneLandscape) private var wide

    var body: some View {
        HStack(spacing:wide ? 9 : 12) {
            EventMark(event:news.kind).frame(width:wide ? 48 : 58,height:wide ? 40 : 48).accessibilityHidden(true)
            VStack(alignment:.leading,spacing:2) {
                Text((evening ? "Tomorrow · " : "") + news.title).font(face(wide ? 16 : 18,.heavy))
                Text(news.detail).font(face(14,.semibold))
            }.multilineTextAlignment(.leading).fixedSize(horizontal:false,vertical:true)
            Spacer(minLength:0)
        }.padding(.horizontal,12).padding(.vertical,wide ? 7 : 10)
            .accessibilityElement(children:.combine)
    }
}

/// Somebody calling out over the street for a few seconds.
struct PhoneCallout: View {
    let call: ServiceTimeline.Call
    var body: some View {
        let bus = call.kind == "bus"
        Text(call.words).font(face(16,.heavy)).foregroundStyle(bus ? Color.darkPine : .white)
            .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8)
            .padding(.horizontal,16).padding(.vertical,8)
            .background(bus ? Color.lemon : call.kind == "shower" ? Color(rgb:0x274d86) : .darkPine,in:RoundedRectangle(cornerRadius:17))
            .shadow(color:.black.opacity(0.25),radius:0,y:3)
            .padding(.horizontal,14)
    }
}
