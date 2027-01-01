import Foundation

// Mirrors of the server DTOs (server/src/dto). Money is always a decimal string;
// dates are ISO strings. Unknown fields are ignored by JSONDecoder.

struct SessionUser: Decodable, Equatable {
    let email: String
    let displayName: String?
    let avatarUrl: String?
    let baseCurrency: String
    let hasPassword: Bool
    let googleLinked: Bool
    let facebookLinked: Bool
    let appleLinked: Bool?

    var name: String {
        if let displayName, !displayName.isEmpty { return displayName }
        return email.split(separator: "@").first.map(String.init) ?? "Account"
    }
}

struct MeResponse: Decodable {
    let authenticated: Bool
    let user: SessionUser
}

struct AuthProviders: Decodable {
    let googleEnabled: Bool
    let facebookEnabled: Bool
    let appleEnabled: Bool?
    let appleNativeEnabled: Bool?
}

/// A native-app session: a bearer token kept in the Keychain.
struct MobileSession: Decodable {
    let token: String
    let expiresAt: String
}

struct Account: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let type: String
    let currency: String
    let balance: String
    let isArchived: Bool
}

struct AccountSummary: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let type: String
    let currency: String
    let isArchived: Bool
    let currentBalance: String
    let incomeThisMonth: String
    let expenseThisMonth: String
    let netThisMonth: String
    /// Estimated balance in the user's base currency (other-currency accounts only).
    let baseCurrencyBalance: String?
    let ratesAsOf: String?
}

struct Category: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    /// INCOME or EXPENSE.
    let kind: String
    let color: String?
}

struct Transaction: Decodable, Identifiable, Hashable {
    let id: String
    let accountId: String
    let categoryId: String?
    /// INCOME, EXPENSE, TRANSFER_OUT or TRANSFER_IN.
    let type: String
    let amount: String
    let currency: String
    let description: String?
    let notes: String?
    let transferId: String?
    /// Wall-clock time stored as UTC ("2026-12-08T21:04:00.000Z" means 9:04 PM that day).
    let occurredAt: String

    var isTransfer: Bool { type == "TRANSFER_OUT" || type == "TRANSFER_IN" }
    var dayKey: String { String(occurredAt.prefix(10)) }
}

struct Page<Item: Decodable>: Decodable {
    let items: [Item]
    let nextCursor: String?
}

struct MonthResponse: Decodable {
    let items: [Transaction]
    let nextCursor: String?
    let currency: String
    let ratesAsOf: String?
    let income: String
    let expense: String
    let net: String
    let startingBalance: String
    let currentBalance: String
}

struct DashboardMonth: Decodable, Hashable {
    let key: String
    let label: String
    let income: String
    let expense: String
    let net: String
}

struct DashboardSummary: Decodable {
    /// The year shown and the earliest year with activity (older servers omit them).
    let year: Int?
    let firstYear: Int?
    let totalBalance: String
    let accountCount: Int
    let currency: String
    let ratesAsOf: String?
    let incomeThisMonth: String
    let expenseThisMonth: String
    let netThisMonth: String
    let monthly: [DashboardMonth]
    /// The same figures including accounts shared with the user (nil when none, or on older servers).
    let withShared: DashboardWithShared?
}

struct DashboardWithShared: Decodable {
    let accountCount: Int
    let totalBalance: String
    let incomeThisMonth: String
    let expenseThisMonth: String
    let netThisMonth: String
}

// MARK: Account sharing (read-only)

struct SharePerson: Decodable, Hashable {
    /// Display name, or the email when no name is set.
    let name: String
    let email: String
}

struct ShareViewer: Decodable, Identifiable, Hashable {
    let shareId: String
    let viewer: SharePerson
    let sharedAt: String
    var id: String { shareId }
}

struct ShareInvite: Decodable, Identifiable, Hashable {
    let id: String
    let createdAt: String
    let expiresAt: String
}

struct ShareAccess: Decodable {
    let accountId: String
    let viewers: [ShareViewer]
    let invites: [ShareInvite]
    let limit: Int
}

struct CreatedShareInvite: Decodable {
    let invite: ShareInvite
    /// Holds the secret token; shown once.
    let url: String
}

struct ShareCount: Decodable {
    let accountId: String
    let viewerCount: Int
}

struct SharedAccount: Decodable, Identifiable, Hashable {
    let shareId: String
    let name: String
    let type: String
    let currency: String
    let owner: SharePerson
    let currentBalance: String
    let netThisMonth: String
    let baseCurrencyBalance: String?
    var id: String { shareId }
}

struct SharedTransaction: Decodable, Identifiable, Hashable {
    let id: String
    /// INCOME, EXPENSE, TRANSFER_IN or TRANSFER_OUT.
    let type: String
    let amount: String
    let currency: String
    let description: String?
    let categoryName: String?
    let occurredAt: String

    var isTransfer: Bool { type == "TRANSFER_OUT" || type == "TRANSFER_IN" }
    var isInflow: Bool { type == "INCOME" || type == "TRANSFER_IN" }
}

struct SharedAccountMonth: Decodable {
    let account: SharedAccount
    let year: Int
    let month: Int
    let startingBalance: String
    let income: String
    let expense: String
    let net: String
    let endingBalance: String
    let transactions: [SharedTransaction]
    let truncated: Bool
}

/// Any `{ ok: true, data: {...} }` whose body the app does not need.
struct Ignored: Decodable {}

enum AccountType: String, CaseIterable, Identifiable {
    case savings = "SAVINGS"
    case cash = "CASH"
    case other = "OTHER"
    var id: String { rawValue }
    var label: String {
        switch self {
        case .savings: return "Savings"
        case .cash: return "Cash"
        case .other: return "Other"
        }
    }
    static func label(for raw: String) -> String { AccountType(rawValue: raw)?.label ?? raw.capitalized }
}

/// The currencies the server accepts (server/src/utils/currencies.ts).
enum Currencies {
    static let all: [(code: String, name: String)] = [
        ("AUD", "Australian Dollar"), ("USD", "US Dollar"), ("PHP", "Philippine Peso"),
        ("EUR", "Euro"), ("GBP", "British Pound"), ("CAD", "Canadian Dollar"),
        ("JPY", "Japanese Yen"), ("SGD", "Singapore Dollar"), ("NZD", "New Zealand Dollar"),
        ("INR", "Indian Rupee"),
    ]
}
