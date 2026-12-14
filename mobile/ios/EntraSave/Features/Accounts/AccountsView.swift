import SwiftUI

struct AccountsView: View {
    @Environment(SessionStore.self) private var session
    @Environment(AppData.self) private var data

    @State private var accounts: [AccountSummary] = []
    @State private var loaded = false
    @State private var error: String?
    @State private var adding = false

    var body: some View {
        NavigationStack {
            List {
                if let error, accounts.isEmpty {
                    MessageView(title: "Couldn't load accounts", message: error, retry: { Task { await load() } })
                        .listRowBackground(Color.clear)
                } else if loaded && accounts.isEmpty {
                    MessageView(title: "No accounts yet", message: "Add your cash, savings or other accounts to start tracking.", systemImage: "creditcard")
                        .listRowBackground(Color.clear)
                }
                ForEach(accounts) { account in
                    NavigationLink {
                        ActivityScreen(fixedAccountId: account.id)
                    } label: {
                        AccountRow(account: account, baseCurrency: session.user?.baseCurrency ?? account.currency)
                    }
                    .listRowBackground(Color.esCard)
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(Color.esPage)
            .overlay { if !loaded && error == nil { ProgressView() } }
            .navigationTitle("Accounts")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { adding = true } label: { Image(systemName: "plus") }
                        .accessibilityLabel("Add account")
                }
            }
            .refreshable { await load() }
            .task(id: data.revision) { await load() }
            .sheet(isPresented: $adding) { AccountFormView() }
        }
    }

    private func load() async {
        do {
            accounts = try await data.api.accountSummaries()
            error = nil
        } catch is CancellationError {
            return
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Please try again."
        }
        loaded = true
    }
}

private struct AccountRow: View {
    let account: AccountSummary
    let baseCurrency: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(account.name).font(.headline).foregroundStyle(Color.esInk)
                Spacer()
                Text(Money.format(account.currentBalance, account.currency))
                    .font(.headline).monospacedDigit().foregroundStyle(Color.esInk)
            }
            HStack {
                Text("\(AccountType.label(for: account.type)) · \(account.currency)").font(.caption).foregroundStyle(Color.esMuted)
                Spacer()
                if let estimate = account.baseCurrencyBalance {
                    Text("≈ \(Money.format(estimate, baseCurrency))").font(.caption).foregroundStyle(Color.esMuted)
                }
            }
            Text("This month \(Money.format(account.netThisMonth, account.currency, signed: true))")
                .font(.caption)
                .foregroundStyle(Money.decimal(account.netThisMonth) < 0 ? Color.esDown : Color.esMoney)
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}

struct AccountFormView: View {
    @Environment(SessionStore.self) private var session
    @Environment(AppData.self) private var data
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var type: AccountType = .savings
    @State private var currency = ""
    @State private var openingBalance = ""
    @State private var pending = false
    @State private var error: String?
    @State private var idempotencyKey = UUID()

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        TextField("Name, e.g. BDO Savings", text: $name)
                        Picker("Type", selection: $type) {
                            ForEach(AccountType.allCases) { Text($0.label).tag($0) }
                        }
                        Picker("Currency", selection: $currency) {
                            ForEach(Currencies.all, id: \.code) { Text("\($0.code) · \($0.name)").tag($0.code) }
                        }
                    }
                    Section {
                        TextField("0.00", text: $openingBalance).keyboardType(.numbersAndPunctuation)
                    } header: {
                        Text("Opening balance")
                    } footer: {
                        Text("What the account held before you started tracking it here.")
                    }
                    if let error {
                        Section { Text(error).foregroundStyle(Color.esDown).font(.footnote) }
                    }
                }
                .listRowBackground(Color.esCard)
            }
            .scrollContentBackground(.hidden)
            .background(Color.esPage)
            .navigationTitle("New account")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(pending) }
                ToolbarItem(placement: .confirmationAction) {
                    if pending { ProgressView() } else { Button("Save", action: save).bold() }
                }
            }
            .onAppear { if currency.isEmpty { currency = session.user?.baseCurrency ?? "PHP" } }
        }
    }

    private func save() {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { error = "Enter a name."; return }
        let opening: String
        if openingBalance.trimmingCharacters(in: .whitespaces).isEmpty {
            opening = "0"
        } else if let parsed = Money.parseInput(openingBalance, allowNegative: true) {
            opening = parsed
        } else {
            error = "Enter the opening balance as a number, like 1500.50."
            return
        }
        pending = true
        error = nil
        Task {
            do {
                _ = try await data.api.createAccount(name: trimmed, type: type.rawValue, currency: currency, openingBalance: opening, idempotencyKey: idempotencyKey)
                Haptics.success()
                await data.didChange()
                dismiss()
            } catch {
                self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't save. Please try again."
                pending = false
            }
        }
    }
}
