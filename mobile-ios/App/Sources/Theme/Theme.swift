import SwiftUI

/// PetCommerce design system foundations (confirmed 13 Dec 2026), the same palette as
/// web `tailwind.config.ts` and Android `PcColors`. The old names are kept so screens
/// pick up the new palette without changes; each comment names the design system token.
enum PcColor {
    static let brand = Color(hex: 0x7B3FE4)      // brand/500
    static let brandSoft = Color(hex: 0xF4EEFF)  // brand/50
    static let brandTint = Color(hex: 0xB9A0F0)  // brand/300, decorative only, never text
    static let ink = Color(hex: 0x1E1A2B)        // neutral/900
    static let inkMuted = Color(hex: 0x6E6880)   // neutral/600, secondary text (AA)
    static let cream = Color(hex: 0xFAF8FC)      // neutral/25, app background
    static let card = Color.white                // neutral/0
    static let border = Color(hex: 0xD9D4E2)     // neutral/200
    static let gold = Color(hex: 0xFFD98F)       // cream/300
    static let coral = Color(hex: 0xC62F2F)      // error red, also used for low stock
    static let mint = Color(hex: 0xE3F6EA)       // mint/50
    static let mintTint = Color(hex: 0x9EDDB8)   // mint/300
    static let mintInk = Color(hex: 0x1E6B45)    // mint/700, text on mint
    static let peach = Color(hex: 0xFFF5E1)      // cream/50
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}

extension Font {
    /// Plus Jakarta Sans, bundled in App/Fonts and registered with UIAppFonts. Fixed size,
    /// like the `.system(size:)` calls it replaces, so no layout moves.
    static func pc(_ size: CGFloat, weight: Font.Weight = .regular) -> Font {
        let face: String
        switch weight {
        case .heavy, .black: face = "ExtraBold"
        case .bold: face = "Bold"
        case .semibold: face = "SemiBold"
        case .medium: face = "Medium"
        default: face = "Regular"
        }
        return .custom("PlusJakartaSans-\(face)", fixedSize: size)
    }

    static func pcDisplay(_ size: CGFloat) -> Font { .pc(size, weight: .heavy) }
    static func pcTitle(_ size: CGFloat) -> Font { .pc(size, weight: .bold) }
}

/// The filled purple CTA, with the loading and disabled states the real flows need.
struct PcPrimaryButton: View {
    let title: String
    var loading: Bool = false
    var enabled: Bool = true
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                if loading {
                    ProgressView().tint(.white)
                } else {
                    Text(title).font(.pc(17, weight: .bold))
                }
            }
            .foregroundColor(.white)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
            .background(enabled && !loading ? PcColor.brand : PcColor.brand.opacity(0.4))
            .clipShape(RoundedRectangle(cornerRadius: 16))
        }
        .disabled(!enabled || loading)
    }
}

struct PcSecondaryButton: View {
    let title: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.pc(17, weight: .bold))
                .foregroundColor(PcColor.brand)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 16)
                .overlay(
                    RoundedRectangle(cornerRadius: 16)
                        .stroke(PcColor.brand, lineWidth: 1.5)
                )
        }
    }
}

/// Inline error strip. Carries the server's own wording where there is one.
struct PcErrorBanner: View {
    let message: String
    var onRetry: (() -> Void)?

    var body: some View {
        HStack {
            Text(message)
                .font(.pc(13))
                .foregroundColor(PcColor.ink)
            Spacer()
            if let onRetry {
                Button("Coba lagi", action: onRetry)
                    .font(.pc(13, weight: .bold))
                    .foregroundColor(PcColor.brand)
            }
        }
        .padding(12)
        .background(PcColor.peach)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }
}
