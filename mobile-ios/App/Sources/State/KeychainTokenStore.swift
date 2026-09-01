import Foundation
import PetCommerceCore
import Security

/// Keychain-backed token storage.
///
/// The Keychain rather than UserDefaults because a bearer token is a credential:
/// UserDefaults is a plist in the app container, readable from a backup or a jailbroken
/// device. `ThisDeviceOnly` keeps it out of iCloud Keychain and encrypted backups, so a
/// restore onto a second device does not carry a live session with it.
///
/// "Keep me signed in" is honoured the way the web client honours it: unchecked keeps the
/// token in memory only, so it dies with the process, mirroring the session cookie a
/// browser gets. Either way the JWT carries its own 7-day expiry, so this can shorten the
/// window but never extend it.
final class KeychainTokenStore: TokenStoring, @unchecked Sendable {

    private let service = "id.petcommerce.app"
    private let account = "auth-token"
    private let lock = NSLock()

    private var inMemory: String?
    private var persistChoice: Bool

    init() {
        let existing = KeychainTokenStore.read(service: service, account: account)
        self.inMemory = existing
        // A token found in the Keychain at launch got there because the user asked for
        // it, so the choice survives a restart.
        self.persistChoice = existing != nil
    }

    var token: String? {
        lock.lock(); defer { lock.unlock() }
        return inMemory
    }

    var persistedByChoice: Bool {
        lock.lock(); defer { lock.unlock() }
        return persistChoice
    }

    func setPersistPreference(_ persist: Bool) {
        lock.lock(); defer { lock.unlock() }
        persistChoice = persist
    }

    func save(_ token: String, persist: Bool) {
        lock.lock()
        inMemory = token
        persistChoice = persist
        lock.unlock()

        if persist {
            Self.write(token, service: service, account: account)
        } else {
            // An earlier "keep me signed in" session may have left one behind.
            Self.delete(service: service, account: account)
        }
    }

    func clear() {
        lock.lock()
        inMemory = nil
        persistChoice = false
        lock.unlock()
        Self.delete(service: service, account: account)
    }

    // MARK: - Keychain primitives

    private static func query(service: String, account: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
    }

    private static func read(service: String, account: String) -> String? {
        var lookup = query(service: service, account: account)
        lookup[kSecReturnData as String] = true
        lookup[kSecMatchLimit as String] = kSecMatchLimitOne

        var item: CFTypeRef?
        guard SecItemCopyMatching(lookup as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data,
              let value = String(data: data, encoding: .utf8),
              !value.isEmpty
        else {
            return nil
        }
        return value
    }

    private static func write(_ token: String, service: String, account: String) {
        // Delete-then-add rather than SecItemUpdate: it is one code path for both the
        // first save and every later one.
        delete(service: service, account: account)

        var attributes = query(service: service, account: account)
        attributes[kSecValueData as String] = Data(token.utf8)
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly

        SecItemAdd(attributes as CFDictionary, nil)
    }

    private static func delete(service: String, account: String) {
        SecItemDelete(query(service: service, account: account) as CFDictionary)
    }
}
