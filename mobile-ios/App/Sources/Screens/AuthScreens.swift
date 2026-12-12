import PetCommerceCore
import SwiftUI

/// Mobile · Welcome (slide 27): hero splash with brand mark, value prop, one CTA.
struct WelcomeScreen: View {
    var onGetStarted: () -> Void
    var onSignIn: () -> Void

    var body: some View {
        PcScreen {
            VStack(alignment: .leading, spacing: 0) {
                ZStack(alignment: .topLeading) {
                    RoundedRectangle(cornerRadius: 28).fill(PcColor.brand)
                    Text("🐾")
                        .font(.system(size: 96))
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
        }
    }
}

/// The three SSO buttons from the slides, disabled with the reason shown once.
///
/// PRD FR-1.1 mentions Google only, and even that has no implementation. A control that
/// looks tappable and does nothing is worse than one that explains itself.
struct SocialSignInPlaceholder: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                ForEach(["Google", "Apple", "Facebook"], id: \.self) { provider in
                    Text(provider)
                        .font(.system(size: 13))
                        .foregroundColor(PcColor.inkMuted)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                        .background(PcColor.card)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                }
            }
            Text("Social sign-in isn't connected yet — use your email for now.")
                .font(.system(size: 11))
                .foregroundColor(PcColor.inkMuted)
        }
    }
}

/// Mobile · Sign in (slide 28).
///
/// Two things on the slide are not built, for the same reason the web sign-in lacks them:
/// the magic-link toggle needs email delivery plus a one-time-token endpoint, and "Forgot
/// password" needs a reset flow. Neither exists on the backend, so neither is drawn.
struct SignInScreen: View {
    @EnvironmentObject private var store: AppStore

    var onSignedIn: (User) -> Void
    var onSignUp: () -> Void

    @State private var email = ""
    @State private var password = ""
    @State private var keepSignedIn = true
    @State private var error: String?
    @State private var busy = false

    private var canSubmit: Bool {
        !email.isEmpty && !password.isEmpty && !busy
    }

    var body: some View {
        PcScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Welcome back.")
                        .font(.pcDisplay(32))
                        .foregroundColor(PcColor.ink)
                    Text("Sign in to pick up where you left off.")
                        .font(.system(size: 14))
                        .foregroundColor(PcColor.inkMuted)

                    if let error {
                        PcErrorBanner(message: error)
                    }

                    TextField("Email", text: $email)
                        .textFieldStyle(.roundedBorder)
                        .keyboardType(.emailAddress)
                        .textContentType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()

                    SecureField("Password", text: $password)
                        .textFieldStyle(.roundedBorder)
                        .textContentType(.password)

                    // Genuinely wired: unchecked keeps the token in memory only, so it
                    // dies with the process, mirroring the browser's session cookie.
                    Toggle("Keep me signed in", isOn: $keepSignedIn)
                        .font(.system(size: 14))
                        .tint(PcColor.brand)

                    PcPrimaryButton(title: "Sign in", loading: busy, enabled: canSubmit) {
                        Task { await submit() }
                    }

                    SocialSignInPlaceholder().padding(.top, 8)

                    HStack {
                        Spacer()
                        Text("New here?")
                            .font(.system(size: 14))
                            .foregroundColor(PcColor.inkMuted)
                        Button("Create an account", action: onSignUp)
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(PcColor.brand)
                        Spacer()
                    }
                    .padding(.top, 8)
                }
                .padding(20)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
    }

    private func submit() async {
        guard canSubmit else { return }
        error = nil
        busy = true
        defer { busy = false }

        do {
            let user = try await store.api.signIn(
                email: email.trimmingCharacters(in: .whitespaces),
                password: password,
                keepSignedIn: keepSignedIn
            )
            store.adopt(user)
            onSignedIn(user)
        } catch let apiError as APIError {
            // The 401 message deliberately does not say which field was wrong: "no
            // account with that email" confirms which addresses are registered.
            if case .unauthorized = apiError {
                error = "That email and password don't match."
            } else {
                error = apiError.userMessage
            }
        } catch {
            self.error = "Something went wrong. Try again."
        }
    }
}

/// Mobile · Sign up, step 1 (slide 29).
///
/// Phone, city and the newsletter checkbox are collected and **sent**: the backend stores
/// them (`users.phone`, `users.city`, `users.marketing_opt_in`) and checkout prefills from
/// them. Consent collected but never stored is consent you cannot prove you have.
struct SignUpScreen: View {
    @EnvironmentObject private var store: AppStore

    var onSignedUp: (User) -> Void
    var onSignIn: () -> Void

    @State private var name = ""
    @State private var email = ""
    @State private var phone = ""
    @State private var city = ""
    @State private var password = ""
    @State private var acceptedTerms = false
    @State private var newsletter = false
    @State private var error: String?
    @State private var busy = false

    // min=8 is the server's rule. Mirrored here so the user is told before a round trip,
    // not instead of the server checking.
    private var canSubmit: Bool {
        !name.isEmpty && !email.isEmpty && password.count >= 8 && acceptedTerms && !busy
    }

    var body: some View {
        PcScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Step 1 of 2")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(PcColor.brand)
                    Text("Build your account.")
                        .font(.pcDisplay(32))
                        .foregroundColor(PcColor.ink)

                    if let error {
                        PcErrorBanner(message: error)
                    }

                    TextField("Full name", text: $name)
                        .textFieldStyle(.roundedBorder)
                        .textContentType(.name)

                    TextField("Email", text: $email)
                        .textFieldStyle(.roundedBorder)
                        .keyboardType(.emailAddress)
                        .textContentType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()

                    TextField("Phone (optional)", text: $phone)
                        .textFieldStyle(.roundedBorder)
                        .keyboardType(.phonePad)
                        .textContentType(.telephoneNumber)

                    TextField("City (optional)", text: $city)
                        .textFieldStyle(.roundedBorder)

                    SecureField("Password", text: $password)
                        .textFieldStyle(.roundedBorder)
                        .textContentType(.newPassword)

                    Text(password.isEmpty || password.count >= 8
                         ? "At least 8 characters."
                         : "Too short — at least 8 characters.")
                        .font(.system(size: 11))
                        .foregroundColor(
                            password.isEmpty || password.count >= 8 ? PcColor.inkMuted : PcColor.coral
                        )

                    // Actually gates submission rather than being decorative.
                    Toggle("I agree to the Terms and Privacy Policy", isOn: $acceptedTerms)
                        .font(.system(size: 13))
                        .tint(PcColor.brand)
                    Toggle("Send me pet care tips and offers", isOn: $newsletter)
                        .font(.system(size: 13))
                        .tint(PcColor.brand)

                    PcPrimaryButton(
                        title: "Continue · Meet your pet",
                        loading: busy,
                        enabled: canSubmit
                    ) {
                        Task { await submit() }
                    }

                    SocialSignInPlaceholder().padding(.top, 8)

                    HStack {
                        Spacer()
                        Text("Already with us?")
                            .font(.system(size: 14))
                            .foregroundColor(PcColor.inkMuted)
                        Button("Sign in", action: onSignIn)
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(PcColor.brand)
                        Spacer()
                    }
                    .padding(.top, 8)
                }
                .padding(20)
            }
        }
        .navigationBarTitleDisplayMode(.inline)
    }

    private func submit() async {
        guard canSubmit else { return }
        error = nil
        busy = true
        defer { busy = false }

        do {
            let user = try await store.api.register(
                RegisterRequest(
                    email: email.trimmingCharacters(in: .whitespaces),
                    name: name.trimmingCharacters(in: .whitespaces),
                    password: password,
                    phone: phone.trimmingCharacters(in: .whitespaces),
                    city: city.trimmingCharacters(in: .whitespaces),
                    marketingOptIn: newsletter
                )
            )
            store.adopt(user)
            onSignedUp(user)
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Something went wrong. Try again."
        }
    }
}
