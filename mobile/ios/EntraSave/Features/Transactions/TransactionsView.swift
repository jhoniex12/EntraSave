import SwiftUI

/// The Activity tab.
struct TransactionsView: View {
    var body: some View {
        NavigationStack { ActivityScreen(fixedAccountId: nil) }
    }
}

/// A month of activity grouped by day, with month totals. Also used for a
/// single account (pushed from Accounts with `fixedAccountId`).
struct ActivityScreen: View {
    @Environment(AppData.self) private var data
    let fixedAccountId: String?

    private static let maxPages = 20

    @State private var year = Calendar.current.component(.year, from: Date())
    @State private var month = Calendar.current.component(.month, from: Date()) - 1
    @State private var accountFilter: String?
    @State private var summary: MonthResponse?
    @State private var entries: [ActivityEntry] = []
    @State private var truncated = false
    @State private var loading = true
    @State private var error: String?
    @State private var editing: Transaction?
    @State private var adding = false
    @State private var confirmDelete: ActivityEntry?
    @State private var info: String?

    private var accountId: String? { fixedAccountId ?? accountFilter }
    private var loadKey: String { "\(year)-\(month)-\(accountId ?? "all")-\(data.revision)" }
    private var title: String {
        if let fixedAccountId { return data.account(fixedAccountId)?.name ?? "Account" }
        return "Activity"
    }

    var body: some View {
        List {
            Section {
                monthSwitcher
                if let summary {
                    HStack(spacing: 8) {
                        StatTile(label: "Income", value: Money.format(summary.income, summary.currency, whole: true), tint: .esMoney)
                        StatTile(label: "Expenses", value: Money.format(summary.expense, summary.currency, whole: true), tint: .esDown)
                        StatTile(label: "Net", value: Money.format(summary.net, summary.currency, signed: true, whole: true), tint: Money.decimal(summary.net) < 0 ? .esDown : .esMoney)
                    }
                    .listRowInsets(EdgeInsets(top: 4, leading: 12, bottom: 8, trailing: 12))
                }
            }
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)

            if let error {
                Section { MessageView(title: "Couldn't load activity", message: error, retry: { Task { await load() } }) }
                    .listRowBackground(Color.clear)
            } else if !loading && entries.isEmpty {
                Section {
                    MessageView(title: "Nothing here yet", message: "No income, expenses or transfers this month.", systemImage: "tray")
                }
                .listRowBackground(Color.clear)
            }

            if truncated {
                Section {
                    Text("This month has more transactions than the app can show. Filter by account to see them all.")
                        .font(.footnote).foregroundStyle(Color.esInk2)
                }
                .listRowBackground(Color.esCard)
            }

            ForEach(days, id: \.self) { day in
                Section(WallClock.dayTitle(day)) {
                    ForEach(entries.filter { $0.dayKey == day }) { entry in
                        Button {
                            if case .transaction(let tx) = entry { editing = tx } else {
                                info = "Transfers can be deleted here. To change one, delete it and add it again."
                            }
                        } label: {
                            ActivityRow(entry: entry)
                        }
                        .swipeActions {
                            Button("Delete", role: .destructive) { confirmDelete = entry }
                        }
                        .listRowBackground(Color.esCard)
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color.esPage)
        .overlay { if loading && entries.isEmpty && error == nil { ProgressView() } }
        .navigationTitle(title)
        .toolbar {
            if fixedAccountId == nil {
                ToolbarItem(placement: .topBarLeading) { accountMenu }
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button { adding = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Add transaction")
                    .disabled(data.activeAccounts.isEmpty)
            }
        }
        .refreshable { await load() }
        .task(id: loadKey) { await load() }
        .sheet(item: $editing) { tx in TransactionFormView(mode: .edit(tx)) }
        .sheet(isPresented: $adding) { TransactionFormView(mode: .create(accountId: fixedAccountId)) }
        .confirmationDialog("Delete this \(confirmDelete.map(isTransfer) == true ? "transfer" : "transaction")?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                if let entry = confirmDelete { Task { await delete(entry) } }
            }
        } message: {
            Text(confirmDelete.map(isTransfer) == true ? "Both sides of the transfer are removed." : "It is removed from your totals.")
        }
        .alert("Transfers", isPresented: Binding(get: { info != nil }, set: { if !$0 { info = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(info ?? "")
        }
    }

    private var days: [String] {
        var seen = Set<String>()
        return entries.map(\.dayKey).filter { seen.insert($0).inserted }
    }

    private var monthSwitcher: some View {
        HStack {
            Button { shift(-1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }
                .accessibilityLabel("Previous month")
            Spacer()
            Text(monthTitle).font(.headline).foregroundStyle(Color.esInk)
            Spacer()
            Button { shift(1) } label: { Image(systemName: "chevron.right").frame(width: 44, height: 44) }
                .accessibilityLabel("Next month")
        }
        .buttonStyle(.borderless)
        .padding(.horizontal, 4)
        .background(Color.esCard, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private var accountMenu: some View {
        Menu {
            Picker("Account", selection: $accountFilter) {
                Text("All accounts").tag(String?.none)
                ForEach(data.accounts) { account in
                    Text(account.name).tag(Optional(account.id))
                }
            }
        } label: {
            Label(accountFilter.flatMap { data.account($0)?.name } ?? "All accounts", systemImage: "line.3.horizontal.decrease.circle")
                .labelStyle(.titleAndIcon)
                .font(.subheadline)
        }
    }

    private var monthTitle: String {
        var components = DateComponents()
        components.year = year
        components.month = month + 1
        components.day = 1
        let date = Calendar.current.date(from: components) ?? Date()
        return date.formatted(.dateTime.month(.wide).year())
    }

    private func shift(_ delta: Int) {
        Haptics.tap()
        var next = month + delta
        var nextYear = year
        if next < 0 { next = 11; nextYear -= 1 }
        if next > 11 { next = 0; nextYear += 1 }
        month = next
        year = nextYear
    }

    private func isTransfer(_ entry: ActivityEntry) -> Bool {
        if case .transfer = entry { return true }
        return false
    }

    private func load() async {
        loading = true
        error = nil
        do {
            let first = try await data.api.month(year: year, month: month, accountId: accountId, cursor: nil)
            var rows = first.items
            var cursor = first.nextCursor
            var pages = 1
            while let next = cursor, pages < Self.maxPages {
                let page = try await data.api.month(year: year, month: month, accountId: accountId, cursor: next)
                rows += page.items
                cursor = page.nextCursor
                pages += 1
            }
            summary = first
            entries = ActivityEntry.build(rows)
            truncated = cursor != nil
        } catch is CancellationError {
            return
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Please try again."
        }
        loading = false
    }

    private func delete(_ entry: ActivityEntry) async {
        do {
            try await data.api.deleteTransaction(id: entry.primary.id)
            Haptics.success()
            await data.didChange()
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription
            Haptics.warning()
        }
    }
}
