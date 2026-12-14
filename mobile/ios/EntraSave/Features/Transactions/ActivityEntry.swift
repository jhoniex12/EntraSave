import SwiftUI

/// One line of activity: an income/expense, or a transfer shown once although it
/// is stored as two legs (TRANSFER_OUT + TRANSFER_IN).
enum ActivityEntry: Identifiable, Hashable {
    case transaction(Transaction)
    case transfer(out: Transaction?, in: Transaction?)

    var id: String {
        switch self {
        case .transaction(let tx): return tx.id
        case .transfer(let out, let inbound): return "transfer-\((out ?? inbound)?.transferId ?? out?.id ?? inbound?.id ?? "")"
        }
    }

    var primary: Transaction {
        switch self {
        case .transaction(let tx): return tx
        case .transfer(let out, let inbound): return (out ?? inbound)!
        }
    }

    var dayKey: String { primary.dayKey }

    /// Pairs transfer legs and keeps the server's newest-first order.
    static func build(_ rows: [Transaction]) -> [ActivityEntry] {
        var entries: [ActivityEntry] = []
        var transferIndex: [String: Int] = [:]
        for tx in rows {
            guard tx.isTransfer, let transferId = tx.transferId else {
                entries.append(.transaction(tx))
                continue
            }
            if let index = transferIndex[transferId], case .transfer(let out, let inbound) = entries[index] {
                entries[index] = tx.type == "TRANSFER_OUT" ? .transfer(out: tx, in: inbound) : .transfer(out: out, in: tx)
            } else {
                transferIndex[transferId] = entries.count
                entries.append(tx.type == "TRANSFER_OUT" ? .transfer(out: tx, in: nil) : .transfer(out: nil, in: tx))
            }
        }
        return entries.sorted { $0.primary.occurredAt > $1.primary.occurredAt }
    }
}

struct ActivityRow: View {
    @Environment(AppData.self) private var data
    let entry: ActivityEntry
    var showDate = false

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(tint)
                .frame(width: 36, height: 36)
                .background(tint.opacity(0.12), in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.esInk).lineLimit(1)
                Text(subtitle).font(.caption).foregroundStyle(Color.esMuted).lineLimit(1)
            }
            Spacer(minLength: 8)
            VStack(alignment: .trailing, spacing: 2) {
                Text(amount)
                    .font(.subheadline.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(tint)
                Text(when).font(.caption).foregroundStyle(Color.esMuted)
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }

    private var icon: String {
        switch entry {
        case .transfer: return "arrow.left.arrow.right"
        case .transaction(let tx): return tx.type == "INCOME" ? "arrow.down.left" : "arrow.up.right"
        }
    }

    private var tint: Color {
        switch entry {
        case .transfer: return .esInk2
        case .transaction(let tx): return tx.type == "INCOME" ? .esMoney : .esDown
        }
    }

    private var title: String {
        switch entry {
        case .transaction(let tx):
            if let description = tx.description, !description.isEmpty { return description }
            return data.category(tx.categoryId)?.name ?? (tx.type == "INCOME" ? "Income" : "Expense")
        case .transfer(let out, let inbound):
            if let description = (out ?? inbound)?.description, !description.isEmpty { return description }
            return "Transfer"
        }
    }

    private var subtitle: String {
        var parts: [String] = []
        switch entry {
        case .transaction(let tx):
            parts.append(data.category(tx.categoryId)?.name ?? "Uncategorized")
            parts.append(data.account(tx.accountId)?.name ?? "Account")
        case .transfer(let out, let inbound):
            let from = out.flatMap { data.account($0.accountId)?.name }
            let to = inbound.flatMap { data.account($0.accountId)?.name }
            parts.append([from, to].compactMap { $0 }.joined(separator: " → "))
        }
        return parts.filter { !$0.isEmpty }.joined(separator: " · ")
    }

    private var when: String {
        let time = WallClock.time(entry.primary.occurredAt)
        return showDate ? "\(shortDay(entry.dayKey)), \(time)" : time
    }

    private var amount: String {
        switch entry {
        case .transaction(let tx):
            return Money.format(tx.type == "INCOME" ? Money.decimal(tx.amount) : -Money.decimal(tx.amount), tx.currency, signed: true)
        case .transfer(let out, let inbound):
            if let out, inbound != nil { return Money.format(out.amount, out.currency) }
            if let out { return Money.format(-Money.decimal(out.amount), out.currency, signed: true) }
            return Money.format(Money.decimal(inbound!.amount), inbound!.currency, signed: true)
        }
    }

    private func shortDay(_ day: String) -> String {
        WallClock.date(from: "\(day)T12:00").formatted(.dateTime.day().month(.abbreviated))
    }
}
