import SwiftUI

// Mobile · Welcome (slide 27): hero splash with brand mark, value prop, one CTA.
struct WelcomeScreen: View {
    var onGetStarted: () -> Void
    var onSignIn: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topLeading) {
                RoundedRectangle(cornerRadius: 28)
                    .fill(PcColor.brand)
                Text("🐾").font(.system(size: 96))
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                Text("PetCommerce")
                    .font(.system(size: 20, weight: .heavy))
                    .foregroundColor(.white)
                    .padding(20)
            }
            .frame(maxHeight: .infinity)

            Text("Everything your\npet adores.")
                .font(.pcDisplay(34))
                .foregroundColor(PcColor.ink)
                .padding(.top, 24)

            Text("Curated food, treats, and gear — picked for the pet you have, not just the species.")
                .font(.system(size: 14))
                .foregroundColor(PcColor.inkMuted)
                .padding(.top, 8)

            PcPrimaryButton(title: "Get started", action: onGetStarted)
                .padding(.top, 20)

            Button(action: onSignIn) {
                Text("Already with us? Sign in").foregroundColor(PcColor.brand)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 12)
        }
        .padding(20)
        .background(PcColor.cream.ignoresSafeArea())
    }
}
