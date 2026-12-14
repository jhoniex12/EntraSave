import AuthenticationServices
import Foundation
import Observation

/// Who is signed in. The bearer token is kept in the Keychain; the user profile
/// is always reloaded from the server (`/auth/me`), never trusted from disk.
@MainActor
@Observable
final class SessionStore {
    enum State: Equatable {
        case loading
        case signedOut
        case unreachable
        case signedIn(SessionUser)
    }

    private(set) var state: State = .loading
    /// Shown on the sign-in screen after the session ended on its own.
    var notice: String?

    let api: APIClient
    private let webSignIn = WebSignIn()
    private static let tokenAccount = "session-token"

    var user: SessionUser? {
        if case .signedIn(let user) = state { return user }
        return nil
    }

    init(api: APIClient) {
        self.api = api
        api.onUnauthorized = { [weak self] in
            self?.clearLocal(notice: "Your session ended. Please sign in again.")
        }
    }

    func bootstrap() async {
        if AppConfig.demoSignedOut {
            state = .signedOut
            return
        } else if AppConfig.isDemo {
            api.token = "demo"
        } else {
            guard let token = Keychain.read(account: Self.tokenAccount) else {
                state = .signedOut
                return
            }
            api.token = token
        }
        do {
            state = .signedIn(try await api.me().user)
        } catch let error as APIError where error.code == "NETWORK" {
            state = .unreachable
        } catch {
            clearLocal(notice: nil)
        }
    }

    func refreshUser() async {
        if let me = try? await api.me() { state = .signedIn(me.user) }
    }

    func signIn(email: String, password: String) async throws {
        try await adopt(api.signIn(email: email, password: password))
    }

    func signUp(email: String, password: String, displayName: String?) async throws {
        try await adopt(api.signUp(email: email, password: password, displayName: displayName))
    }

    /// Google or Facebook in the secure web sheet. Returns quietly if cancelled.
    func signIn(with provider: SignInProvider) async throws {
        guard let result = try await webSignIn.start(provider) else { return }
        try await adopt(api.exchange(ticket: result.ticket, verifier: result.verifier))
    }

    /// Native Sign in with Apple. `rawNonce` is the value whose SHA-256 went to Apple.
    func signIn(with credential: ASAuthorizationAppleIDCredential, rawNonce: String) async throws {
        guard let tokenData = credential.identityToken, let identityToken = String(data: tokenData, encoding: .utf8) else {
            throw APIError.local("Apple didn't return a sign-in token. Please try again.")
        }
        try await adopt(api.signInWithApple(
            identityToken: identityToken,
            nonce: rawNonce,
            givenName: credential.fullName?.givenName,
            familyName: credential.fullName?.familyName
        ))
    }

    /// Signing out ends the session everywhere (the server bumps the session version).
    func signOut() async {
        try? await api.logout()
        clearLocal(notice: nil)
    }

    func deleteAccount(password: String?) async throws {
        try await api.deleteAccount(password: password, appleAuthorizationCode: nil)
        clearLocal(notice: "Your account and all of its data have been deleted.")
    }

    private func adopt(_ session: MobileSession) async throws {
        api.token = session.token
        do {
            let me = try await api.me()
            if !AppConfig.isDemo { Keychain.save(session.token, account: Self.tokenAccount) }
            notice = nil
            state = .signedIn(me.user)
        } catch {
            api.token = nil
            throw error
        }
    }

    private func clearLocal(notice: String?) {
        Keychain.delete(account: Self.tokenAccount)
        api.token = nil
        self.notice = notice
        state = .signedOut
    }
}
