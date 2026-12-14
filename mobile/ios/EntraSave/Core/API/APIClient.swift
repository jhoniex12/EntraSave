import Foundation

/// A safe, user-presentable API failure (the server's `ActionError`).
struct APIError: LocalizedError, Equatable {
    let code: String
    let message: String
    let fieldErrors: [String: [String]]

    var errorDescription: String? { fieldErrors.values.first?.first ?? message }

    static let network = APIError(code: "NETWORK", message: "Can't reach EntraSave. Check your connection and try again.", fieldErrors: [:])
    static func local(_ message: String) -> APIError { APIError(code: "LOCAL", message: message, fieldErrors: [:]) }
}

/// Sends a request and returns the raw body and HTTP status. Swappable so debug
/// builds can run on sample data (see DemoTransport).
protocol APITransport {
    func send(_ request: URLRequest) async throws -> (Data, Int)
}

struct LiveTransport: APITransport {
    let session: URLSession = {
        let config = URLSessionConfiguration.default
        // The app authenticates with a bearer token only. With no cookies the
        // server's cross-site check treats every request as a native one.
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.httpCookieAcceptPolicy = .never
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 30
        return URLSession(configuration: config)
    }()

    func send(_ request: URLRequest) async throws -> (Data, Int) {
        let (data, response) = try await session.data(for: request)
        return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
    }
}

/// The one place the app talks to `/api`: JSON in, the `{ ok, data | error }`
/// envelope out, the Keychain token attached as `Authorization: Bearer`.
@MainActor
final class APIClient {
    var token: String?
    /// Called when the server says the session is no longer valid.
    var onUnauthorized: (() -> Void)?

    private let transport: APITransport
    private let decoder = JSONDecoder()
    private let encoder = JSONEncoder()

    init(transport: APITransport) {
        self.transport = transport
    }

    func get<T: Decodable>(_ path: String) async throws -> T {
        try await send(path, method: "GET", body: nil)
    }

    func post<T: Decodable, Body: Encodable>(_ path: String, _ body: Body) async throws -> T {
        try await send(path, method: "POST", body: try encoder.encode(body))
    }

    func post<T: Decodable>(_ path: String) async throws -> T {
        try await send(path, method: "POST", body: Data("{}".utf8))
    }

    private struct Envelope<T: Decodable>: Decodable {
        let ok: Bool
        let data: T?
        let error: ErrorBody?
    }

    private struct ErrorBody: Decodable {
        let code: String
        let message: String
        let fieldErrors: [String: [String]]?
    }

    private struct Status: Decodable {
        let ok: Bool
        let error: ErrorBody?
    }

    private func send<T: Decodable>(_ path: String, method: String, body: Data?) async throws -> T {
        guard let url = URL(string: AppConfig.apiBase + path) else { throw APIError.local("Bad request.") }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = body

        let data: Data
        let status: Int
        do {
            (data, status) = try await transport.send(request)
        } catch {
            throw APIError.network
        }

        // Read the envelope's status first so a body that does not match T still
        // reports the server's error.
        guard let head = try? decoder.decode(Status.self, from: data) else {
            throw APIError.local("Unexpected response from EntraSave (\(status)).")
        }
        if !head.ok {
            let error = head.error ?? ErrorBody(code: "INTERNAL", message: "Something went wrong.", fieldErrors: nil)
            if error.code == "UNAUTHENTICATED" && token != nil { onUnauthorized?() }
            throw APIError(code: error.code, message: error.message, fieldErrors: error.fieldErrors ?? [:])
        }
        do {
            let envelope = try decoder.decode(Envelope<T>.self, from: data)
            guard let value = envelope.data else { throw APIError.local("Empty response from EntraSave.") }
            return value
        } catch let error as APIError {
            throw error
        } catch {
            #if DEBUG
            print("Decode failed for \(path): \(error)")
            #endif
            throw APIError.local("EntraSave sent something this version of the app can't read. Please update the app.")
        }
    }
}
