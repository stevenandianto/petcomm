import SwiftUI

/// Direction B · Pounce tokens, matching web `tailwind.config.ts` and Android `PcColors`.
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

/// The slides' filled blue CTA, with the loading and disabled states the real flows need.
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
                    Text(title).font(.system(size: 17, weight: .bold))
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
                .font(.system(size: 17, weight: .bold))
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
                .font(.system(size: 13))
                .foregroundColor(PcColor.ink)
            Spacer()
            if let onRetry {
                Button("Retry", action: onRetry)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(PcColor.brand)
            }
        }
        .padding(12)
        .background(PcColor.peach)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }
}
