import Foundation

/// A request, described independently of how it is sent.
///
/// Keeping this separate from URLSession is what makes the client testable without a
/// network or a simulator: a stub transport returns canned responses, and every
/// interesting decision — URL building, header handling, status mapping, decoding — is
/// exercised in a plain unit test.
public struct HTTPRequest: Equatable, Sendable {
    public let url: URL
    public let method: String
    public let headers: [String: String]
    public let body: Data?

    public init(url: URL, method: String, headers: [String: String] = [:], body: Data? = nil) {
        self.url = url
        self.method = method
        self.headers = headers
        self.body = body
    }
}

public struct HTTPResponse: Sendable {
    public let status: Int
    public let headers: [String: String]
    public let body: Data

    public init(status: Int, headers: [String: String] = [:], body: Data = Data()) {
        self.status = status
        self.headers = headers
        self.body = body
    }

    /// Case-insensitive lookup. HTTP header names are not case sensitive, and the casing
    /// a proxy hands back is not something to depend on — `X-Auth-Token` arriving as
    /// `x-auth-token` must still be found, or sign-in silently produces no session.
    public func header(_ name: String) -> String? {
        let wanted = name.lowercased()
        for (key, value) in headers where key.lowercased() == wanted {
            return value
        }
        return nil
    }
}

public protocol HTTPTransport: Sendable {
    func send(_ request: HTTPRequest) async throws -> HTTPResponse
}

/// Describes one API call. Query values that are nil or empty are dropped.
public struct Endpoint: Sendable {
    public let path: String
    public let method: String
    public let query: [(String, String?)]
    public let body: Data?
    public let contentType: String?

    public init(
        path: String,
        method: String = "GET",
        query: [(String, String?)] = [],
        body: Data? = nil,
        contentType: String? = nil
    ) {
        self.path = path
        self.method = method
        self.query = query
        self.body = body
        self.contentType = contentType
    }

    public static func get(_ path: String, query: [(String, String?)] = []) -> Endpoint {
        Endpoint(path: path, method: "GET", query: query)
    }

    public static func post(_ path: String, json: Data? = nil) -> Endpoint {
        Endpoint(path: path, method: "POST", body: json, contentType: json == nil ? nil : "application/json")
    }

    public static func put(_ path: String, json: Data? = nil) -> Endpoint {
        Endpoint(path: path, method: "PUT", body: json, contentType: json == nil ? nil : "application/json")
    }

    public static func delete(_ path: String) -> Endpoint {
        Endpoint(path: path, method: "DELETE")
    }

    /// Resolves this endpoint against the API base URL.
    ///
    /// Built with URLComponents rather than `appendingPathComponent`. The previous client
    /// passed whole query strings — `"products?petCategory=cat"` — to
    /// `appendingPathComponent`, which percent-escapes the `?` into `%3F`. The result was
    /// a request for a path literally containing a question mark, so **every filtered
    /// product fetch returned 404** while unfiltered ones worked, which is the most
    /// confusing possible version of that bug.
    public func url(base: URL) -> URL? {
        // Path components are appended individually so a path like "pets/\(id)/photo"
        // still escapes each segment correctly.
        var resolved = base
        for segment in path.split(separator: "/") where !segment.isEmpty {
            resolved.appendPathComponent(String(segment))
        }

        guard var components = URLComponents(url: resolved, resolvingAgainstBaseURL: false) else {
            return nil
        }

        let items = query.compactMap { name, value -> URLQueryItem? in
            guard let value, !value.isEmpty else { return nil }
            return URLQueryItem(name: name, value: value)
        }
        components.queryItems = items.isEmpty ? nil : items

        return components.url
    }
}
