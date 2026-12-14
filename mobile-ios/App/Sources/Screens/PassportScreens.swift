import PetCommerceCore
import SwiftUI

// Pet Passport (PRD): health profile plus a vaccine, flea and deworming history.

private let textMax = 300

private func message(for error: Error, fallback: String) -> String {
    (error as? APIError)?.userMessage ?? fallback
}

/// "Berikutnya 14 Des 2026", coloured by how close it is.
private struct DueBadge: View {
    let nextDueOn: String

    var body: some View {
        if let state = dueState(nextDueOn) {
            let colors: (Color, Color) = {
                switch state {
                case .overdue: return (PcColor.peach, PcColor.coral)
                case .soon: return (PcColor.gold, PcColor.ink)
                case .ok: return (PcColor.mint, PcColor.mintInk)
                }
            }()
            Text("\(state == .overdue ? "Lewat jadwal" : "Berikutnya") \(formatPassportDay(nextDueOn))")
                .font(.pc(11, weight: .bold))
                .foregroundColor(colors.1)
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .background(colors.0)
                .clipShape(Capsule())
                .padding(.top, 4)
        }
    }
}

private func nextDue(_ records: [HealthRecord]) -> HealthRecord? {
    records.filter { !$0.nextDueOn.isEmpty }.min { $0.nextDueOn < $1.nextDueOn }
}

/// A picked date as the YYYY-MM-DD the user saw on the picker.
private func dayString(_ date: Date) -> String {
    let formatter = DateFormatter()
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.dateFormat = "yyyy-MM-dd"
    return formatter.string(from: date)
}

private struct PetPassport: Identifiable {
    let pet: Pet
    let records: [HealthRecord]
    var id: String { pet.id }
}

/// Every pet with its record count and soonest next dose.
struct PassportListScreen: View {
    @EnvironmentObject private var store: AppStore

    var onPet: (String) -> Void
    var onAddPet: () -> Void

    @State private var passports: [PetPassport]?
    @State private var error: String?

    var body: some View {
        PcScreen {
            VStack(spacing: 12) {
                if let error {
                    PcErrorBanner(message: error) { Task { await load() } }
                        .padding(.horizontal, 20)
                }
                if let passports {
                    if passports.isEmpty {
                        PcEmptyState(
                            title: "Belum ada hewan",
                            message: "Tambah hewan dulu, lalu catat vaksin dan obatnya di sini.",
                            actionLabel: "Tambah hewan",
                            onAction: onAddPet
                        )
                        Spacer()
                    } else {
                        ScrollView {
                            VStack(alignment: .leading, spacing: 12) {
                                Text("Buku vaksin digital: vaksin, obat kutu, dan obat cacing tiap hewan, plus jadwal berikutnya.")
                                    .font(.pc(13))
                                    .foregroundColor(PcColor.inkMuted)
                                ForEach(passports) { passport in
                                    Button { onPet(passport.pet.id) } label: { card(passport) }
                                        .buttonStyle(.plain)
                                }
                            }
                            .padding(20)
                        }
                    }
                } else if error == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(24)
                    Spacer()
                } else {
                    Spacer()
                }
            }
        }
        .navigationTitle("Pet Passport")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func card(_ passport: PetPassport) -> some View {
        HStack(spacing: 12) {
            PetAvatar(photoUrl: passport.pet.photoUrl, emoji: passport.pet.type?.emoji ?? "🐾")
            VStack(alignment: .leading, spacing: 2) {
                Text(passport.pet.name)
                    .font(.pc(16, weight: .bold))
                    .foregroundColor(PcColor.ink)
                Text([passport.pet.type?.label, "\(passport.records.count) catatan"]
                    .compactMap { $0 }
                    .joined(separator: " · "))
                    .font(.pc(12))
                    .foregroundColor(PcColor.inkMuted)
                if let due = nextDue(passport.records) {
                    DueBadge(nextDueOn: due.nextDueOn)
                }
            }
            Spacer()
            Image(systemName: "chevron.right").foregroundColor(PcColor.inkMuted)
        }
        .padding(16)
        .background(PcColor.card)
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }

    private func load() async {
        error = nil
        do {
            let pets = try await store.api.pets()
            var loaded: [PetPassport] = []
            for pet in pets {
                loaded.append(PetPassport(pet: pet, records: try await store.api.passport(petId: pet.id).records))
            }
            passports = loaded
        } catch {
            self.error = message(for: error, fallback: "Pet Passport belum bisa dimuat.")
        }
    }
}

/// One pet's passport: health profile, history, and a form to add a dose.
struct PassportScreen: View {
    @EnvironmentObject private var store: AppStore

    let petId: String

    @State private var pet: Pet?
    @State private var records: [HealthRecord] = []
    @State private var loadError: String?

    @State private var weight = ""
    @State private var allergies = ""
    @State private var healthMessage: (ok: Bool, text: String)?
    @State private var savingHealth = false

    @State private var kind: HealthKind = .vaccine
    @State private var name = ""
    @State private var givenOn = Date()
    @State private var hasNextDue = false
    @State private var nextDueOn = Calendar.current.date(byAdding: .year, value: 1, to: Date()) ?? Date()
    @State private var note = ""
    @State private var recordError: String?
    @State private var adding = false
    @State private var deleting: String?

    var body: some View {
        PcScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if let loadError {
                        PcErrorBanner(message: loadError) { Task { await load() } }
                    }
                    if pet == nil {
                        if loadError == nil { ProgressView().frame(maxWidth: .infinity).padding(24) }
                    } else {
                        healthSection
                        Text("Riwayat")
                            .font(.pc(16, weight: .bold))
                            .foregroundColor(PcColor.ink)
                            .padding(.top, 4)
                        if records.isEmpty {
                            Text("Belum ada catatan. Tambah vaksin atau obat pertama di bawah.")
                                .font(.pc(13))
                                .foregroundColor(PcColor.inkMuted)
                        }
                        ForEach(records) { recordCard($0) }
                        addSection
                    }
                }
                .padding(20)
            }
        }
        .navigationTitle(pet?.name ?? "Pet Passport")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load(prefill: true) }
    }

    private func sectionCard<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.pc(16, weight: .bold))
                .foregroundColor(PcColor.ink)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(PcColor.card)
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }

    private var healthSection: some View {
        sectionCard("Profil kesehatan") {
            TextField("Berat (kg)", text: $weight)
                .keyboardType(.decimalPad)
                .textFieldStyle(.roundedBorder)
            TextField("Alergi, misalnya: ayam, debu", text: $allergies)
                .textFieldStyle(.roundedBorder)
                .onChange(of: allergies) { value in
                    if value.count > textMax { allergies = String(value.prefix(textMax)) }
                }
            if let healthMessage {
                Text(healthMessage.text)
                    .font(.pc(13))
                    .foregroundColor(healthMessage.ok ? PcColor.mintInk : PcColor.coral)
            }
            PcPrimaryButton(title: "Simpan", loading: savingHealth) {
                Task { await saveHealth() }
            }
        }
    }

    private var addSection: some View {
        sectionCard("Tambah catatan") {
            HStack(spacing: 8) {
                ForEach(HealthKind.allCases, id: \.self) { candidate in
                    PcChip(label: candidate.label, active: kind == candidate) { kind = candidate }
                }
            }
            TextField(kind == .vaccine ? "Nama vaksin, misalnya: Tricat" : "Nama obat, misalnya: Revolution", text: $name)
                .textFieldStyle(.roundedBorder)
            DatePicker("Tanggal diberikan", selection: $givenOn, in: ...Date(), displayedComponents: .date)
                .font(.pc(14))
            Toggle("Ada jadwal berikutnya", isOn: $hasNextDue)
                .font(.pc(14))
                .tint(PcColor.brand)
            if hasNextDue {
                DatePicker("Jadwal berikutnya", selection: $nextDueOn, in: givenOn..., displayedComponents: .date)
                    .font(.pc(14))
            }
            TextField("Catatan (opsional)", text: $note)
                .textFieldStyle(.roundedBorder)
                .onChange(of: note) { value in
                    if value.count > textMax { note = String(value.prefix(textMax)) }
                }
            if let recordError {
                PcErrorBanner(message: recordError)
            }
            PcPrimaryButton(
                title: "Tambah catatan",
                loading: adding,
                enabled: !name.trimmingCharacters(in: .whitespaces).isEmpty
            ) {
                Task { await addRecord() }
            }
        }
    }

    private func recordCard(_ record: HealthRecord) -> some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 2) {
                Text(record.kindLabel.uppercased())
                    .font(.pc(11, weight: .bold))
                    .foregroundColor(PcColor.brand)
                Text(record.name)
                    .font(.pc(15, weight: .bold))
                    .foregroundColor(PcColor.ink)
                Text("Diberikan \(formatPassportDay(record.givenOn))")
                    .font(.pc(12))
                    .foregroundColor(PcColor.inkMuted)
                if !record.note.isEmpty {
                    Text("“\(record.note)”")
                        .font(.pc(12))
                        .foregroundColor(PcColor.inkMuted)
                }
                if !record.nextDueOn.isEmpty {
                    DueBadge(nextDueOn: record.nextDueOn)
                }
            }
            Spacer()
            Button(deleting == record.id ? "Menghapus…" : "Hapus") {
                Task { await deleteRecord(record.id) }
            }
            .font(.pc(13, weight: .bold))
            .foregroundColor(PcColor.coral)
            .disabled(deleting != nil)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(PcColor.card)
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }

    private func load(prefill: Bool = false) async {
        loadError = nil
        do {
            let passport = try await store.api.passport(petId: petId)
            if prefill {
                weight = passport.pet.weightKg > 0 ? String(passport.pet.weightKg) : ""
                allergies = passport.pet.allergies
            }
            pet = passport.pet
            records = passport.records
        } catch {
            loadError = message(for: error, fallback: "Pet Passport belum bisa dimuat.")
        }
    }

    private func saveHealth() async {
        let trimmed = weight.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
        let parsed = trimmed.isEmpty ? 0 : Double(trimmed)
        guard let kg = parsed, kg >= 0, kg <= 200 else {
            healthMessage = (false, "Berat harus angka antara 0 dan 200 kg.")
            return
        }
        savingHealth = true
        defer { savingHealth = false }
        do {
            pet = try await store.api.updateHealth(
                petId: petId,
                HealthRequest(weightKg: kg, allergies: allergies.trimmingCharacters(in: .whitespaces))
            )
            healthMessage = (true, "Tersimpan.")
        } catch {
            healthMessage = (false, message(for: error, fallback: "Gagal menyimpan."))
        }
    }

    private func addRecord() async {
        adding = true
        recordError = nil
        defer { adding = false }
        do {
            _ = try await store.api.addHealthRecord(
                petId: petId,
                HealthRecordRequest(
                    kind: kind.rawValue,
                    name: name.trimmingCharacters(in: .whitespaces),
                    givenOn: dayString(givenOn),
                    nextDueOn: hasNextDue ? dayString(nextDueOn) : "",
                    note: note.trimmingCharacters(in: .whitespaces)
                )
            )
            name = ""
            note = ""
            hasNextDue = false
            await load()
        } catch {
            recordError = message(for: error, fallback: "Catatan belum bisa disimpan.")
        }
    }

    private func deleteRecord(_ id: String) async {
        deleting = id
        defer { deleting = nil }
        do {
            try await store.api.deleteHealthRecord(petId: petId, recordId: id)
            await load()
        } catch {
            recordError = message(for: error, fallback: "Catatan belum bisa dihapus.")
        }
    }
}
