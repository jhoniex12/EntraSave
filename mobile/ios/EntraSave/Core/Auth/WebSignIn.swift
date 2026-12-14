import AuthenticationServices
import CryptoKit
import UIKit

enum SignInProvider: String {
    case google, facebook, apple

    var label: String {
        switch self {
        case .google: return "Google"
        case .facebook: return "Facebook"
        case .apple: return "Apple"
        }
    }
}

/// Google and Facebook sign-in in Apple's secure web sheet. The flow carries an
/// S256 challenge; the server answers `entrasave://oauth?ticket=...`, and only
/// this app (holding the verifier) can redeem the ticket.
@MainActor
final class WebSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    struct Result {
        let ticket: String
        let verifier: String
    }

    private var session: ASWebAuthenticationSession?

    func start(_ provider: SignInProvider) async throws -> Result? {
        let verifier = Self.randomURLSafe(bytes: 48)
        let challenge = Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
        var components = URLComponents(string: "\(AppConfig.apiBase)/auth/oauth/\(provider.rawValue)")!
        components.queryItems = [URLQueryItem(name: "mobile", value: challenge)]

        let callback: URL? = try await withCheckedThrowingContinuation { continuation in
            let session = ASWebAuthenticationSession(url: components.url!, callbackURLScheme: AppConfig.oauthCallbackScheme) { url, error in
                if let url {
                    continuation.resume(returning: url)
                } else if let error = error as? ASWebAuthenticationSessionError, error.code == .canceledLogin {
                    continuation.resume(returning: nil)
                } else {
                    continuation.resume(throwing: APIError.local("\(provider.label) sign-in could not start. Please try again."))
                }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            self.session = session
            if !session.start() {
                continuation.resume(throwing: APIError.local("\(provider.label) sign-in could not start. Please try again."))
            }
        }
        session = nil
        guard let callback else { return nil }

        let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
        if let ticket = items.first(where: { $0.name == "ticket" })?.value {
            return Result(ticket: ticket, verifier: verifier)
        }
        throw APIError.local(Self.message(for: items.first(where: { $0.name == "error" })?.value, provider: provider))
    }

    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .flatMap(\.windows)
                .first(where: \.isKeyWindow) ?? ASPresentationAnchor()
        }
    }

    static func message(for code: String?, provider: SignInProvider) -> String {
        switch code {
        case "account_exists":
            return "An account with this email already exists. Sign in with your email and password, then connect \(provider.label) in Manage account on the website."
        case "no_email":
            return "\(provider.label) didn't share an email address. Allow EntraSave to see your email and try again."
        case "account_inactive":
            return "This account is not active."
        case "provider_unavailable":
            return "\(provider.label) sign-in isn't available right now."
        case "rate_limited":
            return "Too many sign-in attempts. Please wait a few minutes and try again."
        default:
            return "\(provider.label) sign-in didn't finish. Please try again."
        }
    }

    static func randomURLSafe(bytes count: Int) -> String {
        var bytes = [UInt8](repeating: 0, count: count)
        _ = SecRandomCopyBytes(kSecRandomDefault, count, &bytes)
        return base64URL(Data(bytes))
    }

    static func base64URL(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    /// Hex SHA-256, the form Apple expects for a Sign in with Apple nonce.
    static func sha256Hex(_ value: String) -> String {
        SHA256.hash(data: Data(value.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}
