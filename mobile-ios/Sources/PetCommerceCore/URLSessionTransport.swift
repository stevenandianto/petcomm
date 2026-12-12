#if !os(Windows)
import Foundation
#if canImport(FoundationNetworking)
// On non-Apple platforms URLSession lives in a separate module.
import FoundationNetworking
#endif

/// The real transport.
///
/// Excluded on Windows only because swift-corelibs-foundation there does not carry the
/// async URLSession API — the platform is not a target, it is just where the core happens
/// to get type-checked. Everything above this file is platform-independent, which is the
/// point of the split.
public struct URLSessionTransport: HTTPTransport {

    private let session: URLSession

    public init(timeout: TimeInterval = 20) {
        let configuration = URLSessionConfiguration.default
        // Explicit timeouts. Named rather than left to the default so a backend that
        // accepts a connection and then goes quiet does not look like a frozen app.
        configuration.timeoutIntervalForRequest = timeout
        configuration.timeoutIntervalForResource = timeout * 3
        // No cookie storage: this client authenticates with the Authorization header, and
        // a shared cookie jar would mean two competing sources of session state.
        configuration.httpCookieAcceptPolicy = .never
        configuration.httpShouldSetCookies = false
        self.session = URLSession(configuration: configuration)
    }

    public func send(_ request: HTTPRequest) async throws -> HTTPResponse {
        var urlRequest = URLRequest(url: request.url)
        urlRequest.httpMethod = request.method
        urlRequest.httpBody = request.body
        for (name, value) in request.headers {
            urlRequest.setValue(value, forHTTPHeaderField: name)
        }

        let (data, response) = try await data(for: urlRequest)

        guard let http = response as? HTTPURLResponse else {
            throw APIError.unreadable
        }

        var headers: [String: String] = [:]
        for (key, value) in http.allHeaderFields {
            if let key = key as? String, let value = value as? String {
                headers[key] = value
            }
        }

        return HTTPResponse(status: http.statusCode, headers: headers, body: data)
    }

    private func data(for request: URLRequest) async throws -> (Data, URLResponse) {
        #if canImport(FoundationNetworking)
        // Linux Foundation (Swift 5.10) has no async URLSession.data(for:).
        return try await withCheckedThrowingContinuation { continuation in
            session.dataTask(with: request) { data, response, error in
                if let error {
                    continuation.resume(throwing: error)
                } else if let data, let response {
                    continuation.resume(returning: (data, response))
                } else {
                    continuation.resume(throwing: APIError.unreadable)
                }
            }.resume()
        }
        #else
        return try await session.data(for: request)
        #endif
    }
}
#endif
