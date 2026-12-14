import Foundation
import Observation

/// Lists several screens share (accounts and categories), plus a revision number
/// every screen reloads on, so a change made anywhere refreshes every summary.
@MainActor
@Observable
final class AppData {
    private(set) var accounts: [Account] = []
    private(set) var categories: [Category] = []
    /// Bumped after any mutation; screens use it as their `.task(id:)`.
    private(set) var revision = 0

    let api: APIClient

    init(api: APIClient) {
        self.api = api
    }

    var activeAccounts: [Account] { accounts.filter { !$0.isArchived } }

    func account(_ id: String) -> Account? { accounts.first { $0.id == id } }
    func category(_ id: String?) -> Category? { id.flatMap { id in categories.first { $0.id == id } } }
    func categories(kind: String) -> [Category] { categories.filter { $0.kind == kind } }

    func loadLists() async {
        async let accounts = try? api.accounts(includeArchived: true)
        async let categories = try? api.categories()
        if let accounts = await accounts { self.accounts = accounts }
        if let categories = await categories { self.categories = categories }
    }

    /// Call after creating, editing or deleting anything.
    func didChange() async {
        await loadLists()
        revision += 1
    }

    func reset() {
        accounts = []
        categories = []
        revision = 0
    }
}
