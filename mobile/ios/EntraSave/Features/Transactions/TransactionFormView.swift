import SwiftUI

/// Add an income, expense or transfer, or edit an income/expense.
struct TransactionFormView: View {
    enum Mode {
        case create(accountId: String?)
        case edit(Transaction)
    }

    private enum Kind: String, CaseIterable, Identifiable {
        case expense = "EXPENSE", income = "INCOME", transfer = "TRANSFER"
        var id: String { rawValue }
        var label: String {
            switch self {
            case .expense: return "Expense"
            case .income: return "Income"
            case .transfer: return "Transfer"
            }
        }
    }

    @Environment(AppData.self) private var data
    @Environment(\.dismiss) private var dismiss

    let mode: Mode

    @State private var kind: Kind = .expense
    @State private var accountId = ""
    @State private var toAccountId = ""
    @State private var categoryId = ""
    @State private var amount = ""
    @State private var toAmount = ""
    @State private var note = ""
    @State private var date = Date()
    @State private var pending = false
    @State private var error: String?
    @State private var confirmDelete = false
    /// One key per open form: a retried save returns the first result instead of a duplicate.
    @State private var idempotencyKey = UUID()
    @FocusState private var amountFocused: Bool

    private var editing: Transaction? {
        if case .edit(let tx) = mode { return tx }
        return nil
    }

    private var account: Account? { data.account(accountId) }
    private var toAccount: Account? { data.account(toAccountId) }
    private var crossCurrency: Bool {
        kind == .transfer && account != nil && toAccount != nil && account?.currency != toAccount?.currency
    }

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    if editing == nil {
                        Picker("Type", selection: $kind) {
                            ForEach(Kind.allCases.filter { $0 != .transfer || data.activeAccounts.count >= 2 }) { Text($0.label).tag($0) }
                        }
                        .pickerStyle(.segmented)
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets())
                    }
    
                    Section {
                        HStack {
                            Text(account?.currency ?? editing?.currency ?? "").foregroundStyle(Color.esMuted).monospaced()
                            TextField("0.00", text: $amount)
                                .keyboardType(.decimalPad)
                                .font(.title2.weight(.semibold))
                                .monospacedDigit()
                                .focused($amountFocused)
                        }
                        if crossCurrency, let toAccount {
                            HStack {
                                Text(toAccount.currency).foregroundStyle(Color.esMuted).monospaced()
                                TextField("Amount received", text: $toAmount).keyboardType(.decimalPad)
                            }
                        }
                    } header: {
                        Text(kind == .transfer ? "Amount sent" : "Amount")
                    } footer: {
                        if crossCurrency { Text("Enter the amount that arrived in \(toAccount?.currency ?? "")."
                        ) }
                    }
    
                    Section {
                        if editing == nil {
                            Picker(kind == .transfer ? "From" : "Account", selection: $accountId) {
                                ForEach(data.activeAccounts) { Text("\($0.name) (\($0.currency))").tag($0.id) }
                            }
                        } else if let account {
                            LabeledContent("Account", value: account.name)
                        }
                        if kind == .transfer {
                            Picker("To", selection: $toAccountId) {
                                ForEach(data.activeAccounts.filter { $0.id != accountId }) { Text("\($0.name) (\($0.currency))").tag($0.id) }
                            }
                        } else {
                            Picker("Category", selection: $categoryId) {
                                Text("Choose a category").tag("")
                                ForEach(data.categories(kind: kind.rawValue)) { Text($0.name).tag($0.id) }
                            }
                        }
                        TextField("Description (optional)", text: $note)
                        DatePicker("Date", selection: $date)
                    }
    
                    if let error {
                        Section { Text(error).foregroundStyle(Color.esDown).font(.footnote) }
                    }
    
                    if editing != nil {
                        Section {
                            Button("Delete transaction", role: .destructive) { confirmDelete = true }
                        }
                    }
                }
                .listRowBackground(Color.esCard)
            }
            .scrollContentBackground(.hidden)
            .background(Color.esPage)
            .navigationTitle(editing == nil ? "New \(kind.label.lowercased())" : "Edit \(kind.label.lowercased())")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(pending) }
                ToolbarItem(placement: .confirmationAction) {
                    if pending { ProgressView() } else { Button("Save", action: save).bold() }
                }
            }
            .confirmationDialog("Delete this transaction?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) { Task { await remove() } }
            }
            .interactiveDismissDisabled(pending)
            .onAppear(perform: prefill)
            .onChange(of: kind) {
                if kind != .transfer, data.category(categoryId)?.kind != kind.rawValue { categoryId = "" }
                if kind == .transfer, toAccountId.isEmpty || toAccountId == accountId {
                    toAccountId = data.activeAccounts.first { $0.id != accountId }?.id ?? ""
                }
            }
            .onChange(of: accountId) {
                if toAccountId == accountId { toAccountId = data.activeAccounts.first { $0.id != accountId }?.id ?? "" }
            }
        }
    }

    private func prefill() {
        if let tx = editing {
            kind = tx.type == "INCOME" ? .income : .expense
            accountId = tx.accountId
            categoryId = tx.categoryId ?? ""
            amount = Money.trimmed(tx.amount)
            note = tx.description ?? ""
            date = WallClock.date(from: tx.occurredAt)
        } else if accountId.isEmpty {
            if case .create(let preset) = mode, let preset, data.account(preset) != nil { accountId = preset }
            else { accountId = data.activeAccounts.first?.id ?? "" }
            amountFocused = true
        }
    }

    private func save() {
        guard let value = Money.parseInput(amount), Money.decimal(value) > 0 else {
            error = "Enter an amount greater than zero."
            return
        }
        if kind != .transfer && categoryId.isEmpty {
            error = "Choose a category."
            return
        }
        if kind == .transfer && toAccountId.isEmpty {
            error = "Choose the account the money goes to."
            return
        }
        var received: String?
        if crossCurrency {
            guard let parsed = Money.parseInput(toAmount), Money.decimal(parsed) > 0 else {
                error = "Enter the amount received."
                return
            }
            received = parsed
        }
        let description = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let occurredAt = WallClock.iso(from: date)

        pending = true
        error = nil
        Task {
            do {
                if let tx = editing {
                    try await data.api.updateTransaction(id: tx.id, categoryId: categoryId, amount: value, description: description.isEmpty ? nil : description, occurredAt: occurredAt)
                } else if kind == .transfer {
                    try await data.api.createTransfer(fromAccountId: accountId, toAccountId: toAccountId, amount: value, toAmount: received, description: description.isEmpty ? nil : description, occurredAt: occurredAt, idempotencyKey: idempotencyKey)
                } else {
                    try await data.api.createTransaction(accountId: accountId, categoryId: categoryId, type: kind.rawValue, amount: value, description: description.isEmpty ? nil : description, occurredAt: occurredAt, idempotencyKey: idempotencyKey)
                }
                Haptics.success()
                await data.didChange()
                dismiss()
            } catch {
                self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't save. Please try again."
                Haptics.warning()
                pending = false
            }
        }
    }

    private func remove() async {
        guard let tx = editing else { return }
        pending = true
        do {
            try await data.api.deleteTransaction(id: tx.id)
            Haptics.success()
            await data.didChange()
            dismiss()
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't delete. Please try again."
            pending = false
        }
    }
}
