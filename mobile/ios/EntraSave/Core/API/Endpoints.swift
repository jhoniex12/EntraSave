import Foundation

/// One typed function per endpoint the app uses (client/src/lib/endpoints.ts is
/// the website's equivalent). Optional fields left nil are omitted from the JSON.
extension APIClient {
    // MARK: Auth

    func me() async throws -> MeResponse { try await get("/auth/me") }
    func providers() async throws -> AuthProviders { try await get("/auth/providers") }

    func signIn(email: String, password: String) async throws -> MobileSession {
        struct Body: Encodable { let email: String; let password: String }
        return try await post("/auth/mobile/signin", Body(email: email, password: password))
    }

    func signUp(email: String, password: String, displayName: String?) async throws -> MobileSession {
        struct Body: Encodable { let email: String; let password: String; let displayName: String? }
        return try await post("/auth/mobile/signup", Body(email: email, password: password, displayName: displayName))
    }

    /// Redeem the ticket an app-started Google/Facebook/Apple flow returned.
    func exchange(ticket: String, verifier: String) async throws -> MobileSession {
        struct Body: Encodable { let ticket: String; let verifier: String }
        return try await post("/auth/mobile/exchange", Body(ticket: ticket, verifier: verifier))
    }

    func signInWithApple(identityToken: String, nonce: String, givenName: String?, familyName: String?) async throws -> MobileSession {
        struct Body: Encodable { let identityToken: String; let nonce: String; let givenName: String?; let familyName: String? }
        return try await post("/auth/mobile/apple", Body(identityToken: identityToken, nonce: nonce, givenName: givenName, familyName: familyName))
    }

    func logout() async throws { let _: Ignored = try await post("/auth/logout") }

    // MARK: Profile

    func updateCurrency(_ currency: String) async throws {
        struct Body: Encodable { let currency: String }
        let _: Ignored = try await post("/users/currency", Body(currency: currency))
    }

    func updateDisplayName(_ displayName: String) async throws {
        struct Body: Encodable { let displayName: String }
        let _: Ignored = try await post("/users/profile/update", Body(displayName: displayName))
    }

    /// Permanently erase the account. `password` is required when one is set.
    func deleteAccount(password: String?, appleAuthorizationCode: String?) async throws {
        struct Body: Encodable { let confirmation = "DELETE"; let password: String?; let appleAuthorizationCode: String? }
        let _: Ignored = try await post("/users/delete", Body(password: password, appleAuthorizationCode: appleAuthorizationCode))
    }

    // MARK: Dashboard and accounts

    func dashboard() async throws -> DashboardSummary { try await post("/dashboard/summary") }

    /// A past year's summary (the monthly trend covers all of it).
    func dashboard(year: Int) async throws -> DashboardSummary {
        struct Body: Encodable { let year: Int }
        return try await post("/dashboard/summary", Body(year: year))
    }

    func accountSummaries() async throws -> [AccountSummary] {
        struct Body: Encodable { let includeArchived = false }
        return try await post("/accounts/summary", Body())
    }

    func accounts(includeArchived: Bool = true) async throws -> [Account] {
        struct Body: Encodable { let includeArchived: Bool }
        return try await post("/accounts/list", Body(includeArchived: includeArchived))
    }

    func createAccount(name: String, type: String, currency: String, openingBalance: String, idempotencyKey: UUID) async throws -> Account {
        struct Body: Encodable { let name: String; let type: String; let currency: String; let openingBalance: String; let idempotencyKey: String }
        return try await post("/accounts/create", Body(name: name, type: type, currency: currency, openingBalance: openingBalance, idempotencyKey: idempotencyKey.uuidString.lowercased()))
    }

    func categories() async throws -> [Category] { try await post("/categories/list") }

    // MARK: Account sharing (read-only)

    func shareAccess(accountId: String) async throws -> ShareAccess {
        struct Body: Encodable { let accountId: String }
        return try await post("/shares/access", Body(accountId: accountId))
    }

    func shareCounts() async throws -> [ShareCount] { try await post("/shares/counts") }

    func createShareInvite(accountId: String) async throws -> CreatedShareInvite {
        struct Body: Encodable { let accountId: String }
        return try await post("/shares/invite", Body(accountId: accountId))
    }

    func cancelShareInvite(id: String) async throws {
        struct Body: Encodable { let inviteId: String }
        let _: Ignored = try await post("/shares/cancel-invite", Body(inviteId: id))
    }

    func removeShareViewer(shareId: String) async throws {
        struct Body: Encodable { let shareId: String }
        let _: Ignored = try await post("/shares/remove", Body(shareId: shareId))
    }

    func sharedAccounts() async throws -> [SharedAccount] { try await post("/shares/accounts") }

    func sharedMonth(shareId: String, year: Int, month: Int) async throws -> SharedAccountMonth {
        struct Body: Encodable { let shareId: String; let year: Int; let month: Int }
        return try await post("/shares/month", Body(shareId: shareId, year: year, month: month))
    }

    func leaveShare(shareId: String) async throws {
        struct Body: Encodable { let shareId: String }
        let _: Ignored = try await post("/shares/leave", Body(shareId: shareId))
    }

    // MARK: Transactions

    /// One page of a month (0-based `month`); follow `nextCursor` for more.
    func month(year: Int, month: Int, accountId: String?, cursor: String?) async throws -> MonthResponse {
        struct Body: Encodable { let year: Int; let month: Int; let accountId: String?; let cursor: String? }
        return try await post("/transactions/month", Body(year: year, month: month, accountId: accountId, cursor: cursor))
    }

    func recentTransactions(pageSize: Int) async throws -> Page<Transaction> {
        struct Body: Encodable { let pageSize: Int }
        return try await post("/transactions/list", Body(pageSize: pageSize))
    }

    func createTransaction(accountId: String, categoryId: String?, type: String, amount: String, description: String?, occurredAt: String, idempotencyKey: UUID) async throws {
        struct Body: Encodable { let accountId: String; let categoryId: String?; let type: String; let amount: String; let description: String?; let occurredAt: String; let idempotencyKey: String }
        let _: Ignored = try await post("/transactions/create", Body(accountId: accountId, categoryId: categoryId, type: type, amount: amount, description: description, occurredAt: occurredAt, idempotencyKey: idempotencyKey.uuidString.lowercased()))
    }

    func createTransfer(fromAccountId: String, toAccountId: String, amount: String, toAmount: String?, description: String?, occurredAt: String, idempotencyKey: UUID) async throws {
        struct Body: Encodable { let fromAccountId: String; let toAccountId: String; let amount: String; let toAmount: String?; let description: String?; let occurredAt: String; let idempotencyKey: String }
        let _: Ignored = try await post("/transactions/transfer", Body(fromAccountId: fromAccountId, toAccountId: toAccountId, amount: amount, toAmount: toAmount, description: description, occurredAt: occurredAt, idempotencyKey: idempotencyKey.uuidString.lowercased()))
    }

    func updateTransaction(id: String, categoryId: String?, amount: String, description: String?, occurredAt: String) async throws {
        // Explicit nulls clear a field, so this body always sends every key.
        struct Body: Encodable {
            let id: String; let categoryId: String?; let amount: String; let description: String?; let occurredAt: String
            func encode(to encoder: Encoder) throws {
                var c = encoder.container(keyedBy: CodingKeys.self)
                try c.encode(id, forKey: .id)
                try c.encode(categoryId, forKey: .categoryId)
                try c.encode(amount, forKey: .amount)
                try c.encode(description, forKey: .description)
                try c.encode(occurredAt, forKey: .occurredAt)
            }
            enum CodingKeys: String, CodingKey { case id, categoryId, amount, description, occurredAt }
        }
        let _: Ignored = try await post("/transactions/update", Body(id: id, categoryId: categoryId, amount: amount, description: description, occurredAt: occurredAt))
    }

    func deleteTransaction(id: String) async throws {
        struct Body: Encodable { let id: String }
        let _: Ignored = try await post("/transactions/delete", Body(id: id))
    }
}
