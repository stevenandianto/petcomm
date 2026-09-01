import Foundation

/// Where the bearer token lives.
///
/// A protocol because the real implementation is Keychain-backed and Apple-only, while
/// the core has to build and be tested on any platform. It also lets a test assert that
/// signing in actually stored a token — the previous client had a `setToken` method with
/// no call site anywhere, so every authenticated request went out unauthenticated.
public protocol TokenStoring: AnyObject, Sendable {
    var token: String? { get }

    /// - Parameter persist: false keeps the token for this launch only, mirroring the
    ///   session cookie a browser gets when "keep me signed in" is unchecked.
    func save(_ token: String, persist: Bool)

    func clear()

    /// Whether this session's token belongs in durable storage. Read when the server
    /// hands back a refreshed token mid-session, so a refresh cannot silently promote a
    /// session-only login into a persisted one.
    var persistedByChoice: Bool { get }

    func setPersistPreference(_ persist: Bool)
}

/// In-memory store. Used by tests, and as the fallback when no durable store is supplied.
public final class InMemoryTokenStore: TokenStoring, @unchecked Sendable {
    private let lock = NSLock()
    private var stored: String?
    private var persistChoice = false

    public init(token: String? = nil) {
        self.stored = token
    }

    public var token: String? {
        lock.lock(); defer { lock.unlock() }
        return stored
    }

    public var persistedByChoice: Bool {
        lock.lock(); defer { lock.unlock() }
        return persistChoice
    }

    public func save(_ token: String, persist: Bool) {
        lock.lock(); defer { lock.unlock() }
        stored = token
        persistChoice = persist
    }

    public func clear() {
        lock.lock(); defer { lock.unlock() }
        stored = nil
        persistChoice = false
    }

    public func setPersistPreference(_ persist: Bool) {
        lock.lock(); defer { lock.unlock() }
        persistChoice = persist
    }
}
