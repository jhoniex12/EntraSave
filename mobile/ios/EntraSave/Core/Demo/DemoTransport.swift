#if DEBUG
import Foundation

/// Sample data for debug builds launched with `-demo`: lets every screen run in
/// the simulator without a server account. Never compiled into release builds.
final class DemoTransport: APITransport {
    private var transactions: [[String: Any]]
    private var accounts: [[String: Any]] = [
        ["id": "cacc000000000000000000001", "name": "BDO Savings", "type": "SAVINGS", "currency": "PHP", "balance": "100000.0000", "isArchived": false],
        ["id": "cacc000000000000000000002", "name": "Wallet", "type": "CASH", "currency": "PHP", "balance": "5000.0000", "isArchived": false],
        ["id": "cacc000000000000000000003", "name": "USD Account", "type": "SAVINGS", "currency": "USD", "balance": "500.0000", "isArchived": false],
    ]
    private let categories: [[String: Any]] = [
        ["id": "ccat000000000000000000001", "name": "Salary", "kind": "INCOME", "color": NSNull()],
        ["id": "ccat000000000000000000002", "name": "Freelance", "kind": "INCOME", "color": NSNull()],
        ["id": "ccat000000000000000000003", "name": "Groceries", "kind": "EXPENSE", "color": NSNull()],
        ["id": "ccat000000000000000000004", "name": "Transport", "kind": "EXPENSE", "color": NSNull()],
        ["id": "ccat000000000000000000005", "name": "Dining out", "kind": "EXPENSE", "color": NSNull()],
        ["id": "ccat000000000000000000006", "name": "Utilities", "kind": "EXPENSE", "color": NSNull()],
    ]
    private var sequence = 100
    /// One account another (sample) user shares with the demo user, and the demo
    /// user's own sharing of BDO Savings.
    private var sharedWithMe = true
    private var viewers: [[String: Any]] = [
        ["shareId": "cshr000000000000000000001", "viewer": ["name": "Ana Reyes", "email": "ana@example.com"], "sharedAt": "2026-12-01T00:00:00.000Z"],
    ]
    private var invites: [[String: Any]] = []
    private var sharedAccount: [String: Any] {
        ["shareId": "cshr000000000000000000009", "name": "Family Fund", "type": "SAVINGS",
         "currency": "PHP", "owner": ["name": "Marco Cruz", "email": "marco@example.com"], "sharedAt": "2026-11-20T00:00:00.000Z",
         "currentBalance": "60250.0000", "incomeThisMonth": "15000.0000", "expenseThisMonth": "4200.0000", "netThisMonth": "10800.0000",
         "baseCurrencyBalance": NSNull(), "exchangeRate": NSNull(), "ratesAsOf": NSNull()]
    }

    init() {
        let calendar = Calendar.current
        let now = Date()
        let y = calendar.component(.year, from: now)
        let m = calendar.component(.month, from: now)
        func at(_ day: Int, _ time: String) -> String {
            String(format: "%04d-%02d-%02dT%@:00.000Z", y, m, min(day, calendar.component(.day, from: now)), time)
        }
        func tx(_ id: Int, _ account: Int, _ category: Int?, _ type: String, _ amount: String, _ currency: String, _ description: String?, _ when: String, transfer: String? = nil) -> [String: Any] {
            [
                "id": String(format: "ctx%022d", id), "accountId": String(format: "cacc%021d", account),
                "categoryId": category.map { String(format: "ccat%021d", $0) } as Any? ?? NSNull(),
                "type": type, "amount": amount, "currency": currency,
                "description": description as Any? ?? NSNull(), "notes": NSNull(),
                "transferId": transfer as Any? ?? NSNull(), "occurredAt": when,
            ]
        }
        transactions = [
            tx(1, 1, 1, "INCOME", "45000.0000", "PHP", "December salary", at(1, "09:00")),
            tx(2, 1, 3, "EXPENSE", "2350.5000", "PHP", "SM Supermarket", at(1, "18:30")),
            tx(3, 2, 4, "EXPENSE", "180.0000", "PHP", nil, at(2, "08:10")),
            tx(4, 1, 5, "EXPENSE", "650.0000", "PHP", "Lunch with team", at(3, "12:15")),
            tx(5, 1, 6, "EXPENSE", "3200.0000", "PHP", "Meralco bill", at(3, "19:00")),
            tx(6, 1, nil, "TRANSFER_OUT", "5000.0000", "PHP", nil, at(5, "10:00"), transfer: "tr1"),
            tx(7, 2, nil, "TRANSFER_IN", "5000.0000", "PHP", nil, at(5, "10:00"), transfer: "tr1"),
            tx(8, 3, 2, "INCOME", "120.0000", "USD", "Freelance logo design", at(8, "14:00")),
            tx(9, 1, 5, "EXPENSE", "2800.0000", "PHP", "Birthday dinner", at(12, "19:20")),
            tx(10, 1, 3, "EXPENSE", "1250.0000", "PHP", "Puregold", at(14, "09:30")),
        ].sorted { ($0["occurredAt"] as! String) > ($1["occurredAt"] as! String) }
    }

    func send(_ request: URLRequest) async throws -> (Data, Int) {
        try await Task.sleep(nanoseconds: 250_000_000)
        let path = request.url?.path.replacingOccurrences(of: "/api", with: "") ?? ""
        let body = (request.httpBody.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]) ?? [:]
        return (try JSONSerialization.data(withJSONObject: ["ok": true, "data": respond(path, body)]), 200)
    }

    private func respond(_ path: String, _ body: [String: Any]) -> Any {
        switch path {
        case "/auth/providers":
            return ["googleEnabled": true, "facebookEnabled": true, "appleEnabled": true, "appleNativeEnabled": true]
        case "/auth/me":
            return ["authenticated": true, "user": [
                "email": "demo@entrasave.com", "displayName": "Sheen Demo", "avatarUrl": NSNull(), "baseCurrency": "PHP",
                "roles": ["USER"], "permissions": [], "hasPassword": true, "googleLinked": true, "facebookLinked": false, "appleLinked": false,
            ]]
        case "/auth/mobile/signin", "/auth/mobile/signup", "/auth/mobile/exchange", "/auth/mobile/apple":
            return ["token": "demo", "expiresAt": "2099-01-01T00:00:00.000Z"]
        case "/dashboard/summary":
            let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
            let now = Calendar.current.component(.month, from: Date())
            return [
                "year": (body["year"] as? Int) ?? Calendar.current.component(.year, from: Date()),
                "month": 0, "firstYear": Calendar.current.component(.year, from: Date()) - 1,
                "totalBalance": "138585.5000", "accountCount": 3, "currency": "PHP", "ratesAsOf": "2026-12-12",
                "incomeThisMonth": "51960.0000", "expenseThisMonth": "10430.5000", "netThisMonth": "41529.5000",
                "yearToDate": ["income": "0", "expense": "0", "net": "0"], "categoryBreakdown": [], "yearToDateCategoryBreakdown": [],
                "monthly": (0..<((body["year"] as? Int).map { $0 < Calendar.current.component(.year, from: Date()) ? 12 : now } ?? now)).map { i in
                    ["key": "\(i)", "label": months[i], "income": "\(42000 + (i * 1700) % 9000).0000", "expense": "\(21000 + (i * 2900) % 12000).0000", "net": "0"]
                },
                "withShared": sharedWithMe ? [
                    "accountCount": 1, "totalBalance": "198835.5000", "incomeThisMonth": "66960.0000", "expenseThisMonth": "14630.5000",
                    "netThisMonth": "52329.5000", "yearToDate": ["income": "0", "expense": "0", "net": "0"], "ratesAsOf": "2026-12-12",
                ] as Any : NSNull(),
            ]
        case "/shares/accounts":
            return sharedWithMe ? [sharedAccount] : []
        case "/shares/counts":
            return viewers.isEmpty ? [] : [["accountId": "cacc000000000000000000001", "viewerCount": viewers.count]]
        case "/shares/access":
            return ["accountId": body["accountId"] ?? "", "viewers": viewers, "invites": invites, "limit": 10]
        case "/shares/invite":
            sequence += 1
            let invite: [String: Any] = ["id": String(format: "cinv%021d", sequence), "createdAt": "2026-12-21T00:00:00.000Z", "expiresAt": "2026-12-28T00:00:00.000Z"]
            invites.append(invite)
            return ["invite": invite, "url": "https://entrasave.com/share#DEMO_demo_DEMO_demo_DEMO_demo_DEMO_demo_DEM"]
        case "/shares/cancel-invite":
            invites.removeAll { ($0["id"] as? String) == (body["inviteId"] as? String) }
            return ["id": body["inviteId"] ?? ""]
        case "/shares/remove":
            viewers.removeAll { ($0["shareId"] as? String) == (body["shareId"] as? String) }
            return ["shareId": body["shareId"] ?? "", "accountId": "cacc000000000000000000001"]
        case "/shares/leave":
            sharedWithMe = false
            return ["shareId": body["shareId"] ?? ""]
        case "/shares/month":
            let day = String(format: "%04d-%02d", (body["year"] as? Int) ?? 2026, ((body["month"] as? Int) ?? 11) + 1)
            return ["account": sharedAccount, "year": body["year"] ?? 2026, "month": body["month"] ?? 11,
                    "startingBalance": "49450.0000", "income": "15000.0000", "expense": "4200.0000", "net": "10800.0000", "endingBalance": "60250.0000",
                    "truncated": false, "transactions": [
                        ["id": "cstx1", "type": "INCOME", "amount": "15000.0000", "currency": "PHP", "description": "Monthly contribution", "categoryName": "Savings", "categoryColor": NSNull(), "occurredAt": "\(day)-02T09:00:00.000Z"],
                        ["id": "cstx2", "type": "EXPENSE", "amount": "3500.0000", "currency": "PHP", "description": "Grocery run", "categoryName": "Groceries", "categoryColor": NSNull(), "occurredAt": "\(day)-06T17:30:00.000Z"],
                        ["id": "cstx3", "type": "EXPENSE", "amount": "700.0000", "currency": "PHP", "description": NSNull(), "categoryName": "Transport", "categoryColor": NSNull(), "occurredAt": "\(day)-09T08:00:00.000Z"],
                    ]]
        case "/accounts/summary":
            return accounts.map { account -> [String: Any] in
                var row = account
                let usd = (account["currency"] as? String) == "USD"
                row["currentBalance"] = usd ? "620.0000" : (account["name"] as? String == "Wallet" ? "9820.0000" : "128450.5000")
                row["incomeThisMonth"] = "0"; row["expenseThisMonth"] = "0"
                row["netThisMonth"] = usd ? "120.0000" : "-1250.0000"
                row["baseCurrencyBalance"] = usd ? "35650.0000" : NSNull()
                row["exchangeRate"] = NSNull(); row["ratesAsOf"] = usd ? "2026-12-12" : NSNull()
                return row
            }
        case "/accounts/list":
            return accounts
        case "/categories/list":
            return categories
        case "/transactions/month":
            let accountId = body["accountId"] as? String
            let items = transactions.filter { accountId == nil || ($0["accountId"] as? String) == accountId }
            return ["items": items, "nextCursor": NSNull(), "currency": "PHP", "ratesAsOf": "2026-12-12",
                    "income": "51960.0000", "expense": "10430.5000", "net": "41529.5000",
                    "startingBalance": "100000.0000", "currentBalance": "138585.5000", "isManualStart": false, "categorySummary": []]
        case "/transactions/list":
            return ["items": Array(transactions.prefix(body["pageSize"] as? Int ?? 20)), "nextCursor": NSNull()]
        case "/transactions/create":
            sequence += 1
            let account = accounts.first { ($0["id"] as? String) == (body["accountId"] as? String) }
            var row = body
            row["id"] = String(format: "ctx%022d", sequence)
            row["currency"] = account?["currency"] ?? "PHP"
            row["notes"] = NSNull(); row["transferId"] = NSNull()
            row["categoryId"] = body["categoryId"] ?? NSNull(); row["description"] = body["description"] ?? NSNull()
            row.removeValue(forKey: "idempotencyKey")
            transactions.insert(row, at: 0)
            transactions.sort { ($0["occurredAt"] as! String) > ($1["occurredAt"] as! String) }
            return row
        case "/transactions/delete":
            let id = body["id"] as? String
            let transfer = transactions.first { ($0["id"] as? String) == id }?["transferId"] as? String
            transactions.removeAll { ($0["id"] as? String) == id || (transfer != nil && ($0["transferId"] as? String) == transfer) }
            return ["id": id ?? ""]
        case "/accounts/create":
            sequence += 1
            let row: [String: Any] = ["id": String(format: "cacc%021d", sequence), "name": body["name"] ?? "Account", "type": body["type"] ?? "OTHER",
                                      "currency": body["currency"] ?? "PHP", "balance": body["openingBalance"] ?? "0", "isArchived": false]
            accounts.append(row)
            return row
        default:
            return [String: Any]()
        }
    }
}
#endif
