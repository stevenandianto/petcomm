import PetCommerceCore
import PhotosUI
import SwiftUI

/// Mobile · Meet your pet (slide 30).
///
/// Species picker only — no network call. The species chosen here seeds the pet-profile
/// form, which is what actually creates the pet. "I'll do it later" is a real path: the
/// home screen has an empty state that routes back here.
struct MeetYourPetScreen: View {
    var onPicked: (PetType) -> Void
    var onSkip: () -> Void

    @State private var selected: PetType?

    private let columns = [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())]

    var body: some View {
        PcScreen {
            VStack(alignment: .leading, spacing: 12) {
                Text("Step 2 of 2")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(PcColor.brand)
                Text("Who are we\nshopping for?")
                    .font(.pcDisplay(32))
                    .foregroundColor(PcColor.ink)
                Text("This is what makes your catalog yours — we only show what suits them.")
                    .font(.system(size: 14))
                    .foregroundColor(PcColor.inkMuted)

                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(PetType.allCases, id: \.self) { type in
                        Button {
                            selected = type
                        } label: {
                            VStack(spacing: 6) {
                                Text(type.emoji).font(.system(size: 32))
                                Text(type.label)
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundColor(selected == type ? .white : PcColor.ink)
                            }
                            .frame(maxWidth: .infinity)
                            .aspectRatio(1, contentMode: .fit)
                            .background(selected == type ? PcColor.brand : PcColor.card)
                            .clipShape(RoundedRectangle(cornerRadius: 20))
                        }
                    }
                }
                .padding(.top, 12)

                Spacer()

                PcPrimaryButton(title: "Add your pet", enabled: selected != nil) {
                    if let selected { onPicked(selected) }
                }
                Button("I'll do it later", action: onSkip)
                    .frame(maxWidth: .infinity)
                    .foregroundColor(PcColor.inkMuted)
            }
            .padding(20)
        }
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Mobile · Pet profile (slide 31). Creates or edits a pet (FR-1.2).
///
/// The slide's "personality" chips (Playful / Lazy / Anxious / …) are not built: they are
/// outside PRD FR-1.2, the backend has no column for them, and nothing would consume
/// them. Same call the web pet profile made.
///
/// Photo upload is two-step because the server's is: the pet must exist before
/// `POST /pets/:id/photo` has an id to attach to. A new pet is created first, then the
/// photo uploads against it.
struct PetProfileScreen: View {
    @EnvironmentObject private var store: AppStore

    let existing: Pet?
    let initialType: PetType?
    var onSaved: () -> Void
    var onDeleted: () -> Void

    @State private var name: String
    @State private var type: PetType
    @State private var breed: String
    @State private var age: String
    @State private var photoUrl: String?
    @State private var pickedItem: PhotosPickerItem?
    @State private var pendingImage: Data?
    @State private var error: String?
    @State private var busy = false
    @State private var uploading = false

    init(existing: Pet?, initialType: PetType?, onSaved: @escaping () -> Void, onDeleted: @escaping () -> Void) {
        self.existing = existing
        self.initialType = initialType
        self.onSaved = onSaved
        self.onDeleted = onDeleted
        _name = State(initialValue: existing?.name ?? "")
        _type = State(initialValue: existing?.type ?? initialType ?? .cat)
        _breed = State(initialValue: existing?.breed ?? "")
        _age = State(initialValue: (existing?.ageYears).flatMap { $0 > 0 ? String($0) : nil } ?? "")
        _photoUrl = State(initialValue: existing?.photoUrl.isEmpty == false ? existing?.photoUrl : nil)
    }

    private var canSave: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && !busy }

    var body: some View {
        PcScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let error {
                        PcErrorBanner(message: error)
                    }

                    HStack(spacing: 16) {
                        PetAvatar(photoUrl: photoUrl, emoji: type.emoji, size: 72)
                        VStack(alignment: .leading, spacing: 2) {
                            PhotosPicker(
                                selection: $pickedItem,
                                matching: .images,
                                photoLibrary: .shared()
                            ) {
                                Text(uploading
                                     ? "Uploading…"
                                     : (photoUrl != nil || pendingImage != nil ? "Change photo" : "Add a photo"))
                                    .font(.system(size: 15, weight: .bold))
                                    .foregroundColor(PcColor.brand)
                            }
                            .disabled(uploading)
                            Text("JPEG, PNG or WebP · up to 5 MB")
                                .font(.system(size: 11))
                                .foregroundColor(PcColor.inkMuted)
                        }
                    }

                    Text("Species").font(.system(size: 14, weight: .bold)).foregroundColor(PcColor.ink)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            // Chips rather than free text: petType must match a product's
                            // petCategory exactly, and a typo personalises to zero products.
                            ForEach(PetType.allCases, id: \.self) { candidate in
                                PcChip(
                                    label: "\(candidate.emoji) \(candidate.label)",
                                    active: candidate == type
                                ) { type = candidate }
                            }
                        }
                    }

                    TextField("Name", text: $name).textFieldStyle(.roundedBorder)
                    TextField("Breed (optional)", text: $breed).textFieldStyle(.roundedBorder)
                    TextField("Age in years (optional)", text: $age)
                        .textFieldStyle(.roundedBorder)
                        .keyboardType(.numberPad)
                        .onChange(of: age) { newValue in
                            // The server rejects anything outside 0–40; two digits keeps
                            // the client inside that without inventing a different rule.
                            age = String(newValue.filter(\.isNumber).prefix(2))
                        }

                    PcPrimaryButton(title: "Save & continue", loading: busy, enabled: canSave) {
                        Task { await save() }
                    }

                    if let existing {
                        Button("Remove \(existing.name)") {
                            Task { await delete(existing) }
                        }
                        .frame(maxWidth: .infinity)
                        .foregroundColor(PcColor.coral)
                    }
                }
                .padding(20)
            }
        }
        .navigationTitle(existing == nil ? "Add your pet" : "Edit \(existing!.name)")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: pickedItem) { item in
            Task { await load(item) }
        }
    }

    private func load(_ item: PhotosPickerItem?) async {
        guard let item else { return }
        guard let data = try? await item.loadTransferable(type: Data.self) else {
            error = "Couldn't read that image."
            return
        }
        // Checked before uploading so a 90 MB photo is not sent just to be rejected. The
        // server enforces its own limit too.
        guard data.count <= 5 * 1024 * 1024 else {
            error = "That image is over 5 MB. Pick a smaller one."
            return
        }
        error = nil

        guard let existing else {
            // No pet id yet; hold it until save() creates one.
            pendingImage = data
            return
        }

        uploading = true
        defer { uploading = false }
        do {
            let updated = try await store.api.uploadPetPhoto(
                petId: existing.id,
                imageData: data,
                filename: "pet.jpg",
                mimeType: "image/jpeg"
            )
            photoUrl = updated.photoUrl
            pendingImage = nil
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't upload that photo."
        }
    }

    private func save() async {
        guard canSave else { return }
        error = nil
        busy = true
        defer { busy = false }

        let request = PetRequest(
            name: name.trimmingCharacters(in: .whitespaces),
            petType: type,
            breed: breed.trimmingCharacters(in: .whitespaces),
            ageYears: Int(age) ?? 0
        )

        do {
            let pet: Pet
            if let existing {
                pet = try await store.api.updatePet(id: existing.id, request)
            } else {
                pet = try await store.api.createPet(request)
            }

            // A photo picked before the pet existed uploads now that there is an id.
            if let pendingImage {
                do {
                    _ = try await store.api.uploadPetPhoto(
                        petId: pet.id,
                        imageData: pendingImage,
                        filename: "pet.jpg",
                        mimeType: "image/jpeg"
                    )
                } catch {
                    // The pet is saved; only the photo failed. Saying so beats discarding
                    // a successful save.
                    self.error = "\(pet.name) was saved, but the photo didn't upload."
                    await store.refresh()
                    return
                }
            }

            // Re-reads /auth/me so the new pet drives the home screen immediately rather
            // than after the next cold start.
            await store.refresh()
            onSaved()
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't save that pet."
        }
    }

    private func delete(_ pet: Pet) async {
        do {
            try await store.api.deletePet(id: pet.id)
            await store.refresh()
            onDeleted()
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't remove that pet."
        }
    }
}
