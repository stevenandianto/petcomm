import SwiftUI

// Design tokens sampled from the PetCommerce design slides (Direction B · Pounce).
enum PcColor {
    static let brand = Color(red: 0.231, green: 0.188, blue: 0.941)   // #3B30F0
    static let brandSoft = Color(red: 0.909, green: 0.902, blue: 1.0) // #E8E6FF
    static let ink = Color(red: 0.071, green: 0.071, blue: 0.071)     // #121212
    static let inkMuted = Color(red: 0.42, green: 0.42, blue: 0.42)   // #6B6B6B
    static let cream = Color(red: 0.949, green: 0.937, blue: 0.914)   // #F2EFE9
    static let card = Color.white
    static let gold = Color(red: 0.957, green: 0.769, blue: 0.188)    // #F4C430
    static let coral = Color(red: 0.949, green: 0.408, blue: 0.235)   // #F2683C
    static let mint = Color(red: 0.812, green: 0.914, blue: 0.847)    // #CFE9D8
    static let peach = Color(red: 0.984, green: 0.875, blue: 0.827)   // #FBDFD3
}

extension Font {
    static func pcDisplay(_ size: CGFloat) -> Font { .system(size: size, weight: .heavy) }
    static func pcTitle(_ size: CGFloat) -> Font { .system(size: size, weight: .bold) }
}

// Reusable primary button styled like the slides' filled blue CTA.
struct PcPrimaryButton: View {
    let title: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 17, weight: .bold))
                .foregroundColor(.white)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .background(PcColor.brand)
                .clipShape(RoundedRectangle(cornerRadius: 16))
        }
    }
}

func formatIDR(_ n: Int) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.groupingSeparator = "."
    return "Rp" + (f.string(from: NSNumber(value: n)) ?? "\(n)")
}
