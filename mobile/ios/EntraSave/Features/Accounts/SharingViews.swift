import SwiftUI
import UIKit

/// Who can see one of your accounts (view only): people with access, pending
/// invite links, and a button for a new single-use link. A new link is shown
/// once, because the server keeps only its hash.
struct ShareAccountSheet: View {
    let accountId: String
    let accountName: String

    @Environment(AppData.self) private var data
    @Environment(\.dismiss) private var dismiss

    @State private var access: ShareAccess?
    @State private var link: URL?
    @State private var copied = false
    @State private var pending = false
    @State private var error: String?
    @State private var removing: ShareViewer?
    @State private var changed = false

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        if let link {
                            Text(link.absoluteString)
                                .font(.footnote.monospaced())
                                .textSelection(.enabled)
                                .foregroundStyle(Color.esInk)
                            ShareLink(item: link, subject: Text("EntraSave shared account"), message: Text("View my “\(accountName)” account on EntraSave")) {
                                Label("Send link…", systemImage: "square.and.arrow.up")
                            }
                            Button {
                                UIPasteboard.general.url = link
                                copied = true
                                Haptics.success()
                            } label: {
                                Label(copied ? "Copied" : "Copy link", systemImage: copied ? "checkmark" : "doc.on.doc")
                            }
                        } else {
                            Button(action: createLink) {
                                if pending { ProgressView() } else { Label("Create invite link", systemImage: "link.badge.plus") }
                            }
                            .disabled(pending || access == nil || isFull)
                        }
                    } header: {
                        Text("Invite someone")
                    } footer: {
                        Text(isFull
                            ? "This account is shared with the most people allowed (\(access?.limit ?? 0)), counting pending links."
                            : "View only. The link works for one person, once, and expires after 7 days. They need an EntraSave login to accept, and you’ll see their name and email.")
                    }

                    Section("People with access") {
                        if let access {
                            if access.viewers.isEmpty {
                                Text("Nobody yet.").foregroundStyle(Color.esMuted)
                            }
                            ForEach(access.viewers) { viewer in
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(viewer.viewer.name).foregroundStyle(Color.esInk)
                                        Text("\(viewer.viewer.email) · since \(ShareDates.short(viewer.sharedAt))")
                                            .font(.caption).foregroundStyle(Color.esMuted)
                                    }
                                    Spacer()
                                    Button("Remove", role: .destructive) { removing = viewer }
                                        .buttonStyle(.borderless)
                                }
                            }
                        } else {
                            ProgressView()
                        }
                    }

                    if let access, !access.invites.isEmpty {
                        Section("Pending invite links") {
                            ForEach(access.invites) { invite in
                                HStack {
                                    Text("Expires \(ShareDates.short(invite.expiresAt))").foregroundStyle(Color.esInk2)
                                    Spacer()
                                    Button("Cancel link") { run { try await data.api.cancelShareInvite(id: invite.id) } }
                                        .buttonStyle(.borderless)
                                        .disabled(pending)
                                }
                            }
                        }
                    }

                    if let error {
                        Section { Text(error).foregroundStyle(Color.esDown).font(.footnote) }
                    }
                }
                .listRowBackground(Color.esCard)
            }
            .scrollContentBackground(.hidden)
            .background(Color.esPage)
            .navigationTitle("Share “\(accountName)”")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
            .task { await load() }
            .confirmationDialog("Remove \(removing?.viewer.name ?? "")?", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }), titleVisibility: .visible) {
                Button("Remove access", role: .destructive) {
                    if let viewer = removing { run { try await data.api.removeShareViewer(shareId: viewer.shareId) } }
                    removing = nil
                }
            } message: {
                Text("They’ll stop seeing this account straight away.")
            }
            .onDisappear { if changed { Task { await data.didChange() } } }
        }
    }

    private var isFull: Bool {
        guard let access else { return false }
        return access.viewers.count + access.invites.count >= access.limit
    }

    private func load() async {
        do {
            access = try await data.api.shareAccess(accountId: accountId)
        } catch is CancellationError {
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't load who can see this account."
        }
    }

    private func createLink() {
        run {
            let created = try await data.api.createShareInvite(accountId: accountId)
            link = URL(string: created.url)
            copied = false
        }
    }

    private func run(_ action: @escaping () async throws -> Void) {
        pending = true
        error = nil
        Task {
            do {
                try await action()
                changed = true
                await load()
            } catch {
                self.error = (error as? LocalizedError)?.errorDescription ?? "Something went wrong. Please try again."
            }
            pending = false
        }
    }
}

/// Read-only view of an account someone shared with you, one month at a time.
struct SharedAccountScreen: View {
    let share: SharedAccount

    @Environment(SessionStore.self) private var session
    @Environment(AppData.self) private var data
    @Environment(\.dismiss) private var dismiss

    @State private var month = ShareDates.thisMonth
    @State private var detail: SharedAccountMonth?
    @State private var error: String?
    @State private var gone = false
    @State private var confirmLeave = false

    var body: some View {
        List {
            if gone {
                MessageView(title: "Not shared any more", message: "The owner may have stopped sharing this account, archived it or deleted it.", systemImage: "person.crop.circle.badge.xmark")
                    .listRowBackground(Color.clear)
            } else {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("View only · shared by \(share.owner.name)").font(.caption).foregroundStyle(Color.esMuted)
                        Text(Money.format(detail?.account.currentBalance ?? share.currentBalance, share.currency))
                            .font(.system(size: 30, weight: .bold, design: .rounded)).monospacedDigit()
                            .foregroundStyle(Color.esInk).lineLimit(1).minimumScaleFactor(0.5)
                        if let estimate = detail?.account.baseCurrencyBalance ?? share.baseCurrencyBalance {
                            Text("≈ \(Money.format(estimate, session.user?.baseCurrency ?? share.currency))").font(.caption).foregroundStyle(Color.esMuted)
                        }
                        Text("\(AccountType.label(for: share.type)) · \(share.currency) · \(share.owner.email)").font(.caption).foregroundStyle(Color.esMuted)
                    }
                    .padding(.vertical, 4)
                }

                Section {
                    HStack {
                        Button { Haptics.tap(); month = ShareDates.step(month, by: -1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }
                            .accessibilityLabel("Previous month")
                        Spacer()
                        Text(ShareDates.label(month)).font(.headline).foregroundStyle(Color.esInk)
                        Spacer()
                        Button { Haptics.tap(); month = ShareDates.step(month, by: 1) } label: { Image(systemName: "chevron.right").frame(width: 44, height: 44) }
                            .disabled(month == ShareDates.thisMonth)
                            .accessibilityLabel("Next month")
                    }
                    .buttonStyle(.borderless)
                    if let detail {
                        HStack(spacing: 8) {
                            StatTile(label: "Money in", value: Money.format(detail.income, share.currency, whole: true), tint: .esMoney)
                            StatTile(label: "Money out", value: Money.format(detail.expense, share.currency, whole: true), tint: .esDown)
                            StatTile(label: "Net", value: Money.format(detail.net, share.currency, signed: true, whole: true), tint: Money.decimal(detail.net) < 0 ? .esDown : .esMoney)
                        }
                        Text("Started at \(Money.format(detail.startingBalance, share.currency)), \(month == ShareDates.thisMonth ? "now" : "ended at") \(Money.format(detail.endingBalance, share.currency)). Money in and out include transfers.")
                            .font(.caption).foregroundStyle(Color.esMuted)
                    }
                }

                Section("Transactions") {
                    if let error {
                        Text(error).foregroundStyle(Color.esDown).font(.footnote)
                    } else if let detail {
                        if detail.transactions.isEmpty {
                            Text("No transactions this month.").foregroundStyle(Color.esMuted)
                        }
                        ForEach(detail.transactions) { tx in SharedTransactionRow(tx: tx) }
                        if detail.truncated {
                            Text("Showing the latest \(detail.transactions.count) transactions of this month.").font(.caption).foregroundStyle(Color.esMuted)
                        }
                    } else {
                        ProgressView()
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .scrollContentBackground(.hidden)
        .background(Color.esPage)
        .navigationTitle(share.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if !gone {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("Leave", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) { confirmLeave = true }
                    } label: { Image(systemName: "ellipsis.circle") }
                        .accessibilityLabel("More")
                }
            }
        }
        .confirmationDialog("Leave “\(share.name)”?", isPresented: $confirmLeave, titleVisibility: .visible) {
            Button("Leave", role: .destructive) { leave() }
        } message: {
            Text("You’ll stop seeing it. \(share.owner.name) can share it with you again with a new link.")
        }
        .refreshable { await load() }
        .task(id: month) { await load() }
    }

    private func load() async {
        do {
            detail = try await data.api.sharedMonth(shareId: share.shareId, year: month.year, month: month.month)
            error = nil
        } catch is CancellationError {
        } catch let apiError as APIError where apiError.code == "NOT_FOUND" {
            gone = true
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Please try again."
        }
    }

    private func leave() {
        Task {
            do {
                try await data.api.leaveShare(shareId: share.shareId)
                Haptics.success()
                await data.didChange()
                dismiss()
            } catch {
                self.error = (error as? LocalizedError)?.errorDescription ?? "Couldn't leave. Please try again."
            }
        }
    }
}

private struct SharedTransactionRow: View {
    let tx: SharedTransaction

    var body: some View {
        HStack(spacing: 12) {
            Text(ShareDates.day(tx.occurredAt)).font(.caption).monospacedDigit().foregroundStyle(Color.esMuted).frame(width: 44, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
                Text(tx.description ?? (tx.isTransfer ? "Transfer" : tx.categoryName ?? "Transaction"))
                    .font(.subheadline).foregroundStyle(Color.esInk).lineLimit(1)
                Text(tx.isTransfer ? (tx.isInflow ? "Transfer in" : "Transfer out") : tx.categoryName ?? "Uncategorised")
                    .font(.caption).foregroundStyle(Color.esMuted).lineLimit(1)
            }
            Spacer(minLength: 8)
            Text("\(tx.isInflow ? "+" : "−")\(Money.format(tx.amount, tx.currency))")
                .font(.subheadline.weight(.medium)).monospacedDigit()
                .foregroundStyle(tx.isTransfer ? Color.esInk2 : tx.type == "INCOME" ? Color.esMoney : Color.esInk)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Month arithmetic and labels for shared accounts (UTC, matching the server's month windows).
enum ShareDates {
    struct YearMonth: Equatable {
        let year: Int
        /// 0-based, like the API.
        let month: Int
    }

    private static var utc: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar
    }

    static var thisMonth: YearMonth {
        let parts = utc.dateComponents([.year, .month], from: Date())
        return YearMonth(year: parts.year ?? 2026, month: (parts.month ?? 1) - 1)
    }

    static func step(_ value: YearMonth, by delta: Int) -> YearMonth {
        let index = value.year * 12 + value.month + delta
        return YearMonth(year: index / 12, month: index % 12)
    }

    static func label(_ value: YearMonth) -> String {
        let date = utc.date(from: DateComponents(year: value.year, month: value.month + 1, day: 1)) ?? Date()
        let formatter = DateFormatter()
        formatter.calendar = utc
        formatter.timeZone = utc.timeZone
        formatter.dateFormat = "LLLL yyyy"
        return formatter.string(from: date)
    }

    /// "8 Dec" from an ISO timestamp, in UTC (the app's wall-clock model).
    static func day(_ iso: String) -> String { format(iso, "d MMM") }

    /// "28 Dec 2026" from an ISO timestamp.
    static func short(_ iso: String) -> String { format(iso, "d MMM yyyy") }

    private static func format(_ iso: String, _ pattern: String) -> String {
        let parser = ISO8601DateFormatter()
        parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let date = parser.date(from: iso) else { return String(iso.prefix(10)) }
        let formatter = DateFormatter()
        formatter.timeZone = TimeZone(identifier: "UTC")
        formatter.locale = Locale(identifier: "en_AU")
        formatter.dateFormat = pattern
        return formatter.string(from: date)
    }
}
