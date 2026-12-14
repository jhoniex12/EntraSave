import Charts
import SwiftUI

/// Dashboard: total balance, this month, the year's trend, accounts and recent activity.
struct HomeView: View {
    @Environment(SessionStore.self) private var session
    @Environment(AppData.self) private var data

    @State private var summary: DashboardSummary?
    @State private var accounts: [AccountSummary] = []
    @State private var recent: [ActivityEntry] = []
    @State private var error: String?
    @State private var adding = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    if let error, summary == nil {
                        MessageView(title: "Couldn't load your summary", message: error, retry: { Task { await load() } })
                    } else if let summary {
                        balanceCard(summary)
                        trendCard(summary)
                        accountsCard(summary)
                        recentCard
                    } else {
                        ProgressView().padding(.top, 80)
                    }
                }
                .padding(16)
            }
            .background(Color.esPage)
            .navigationTitle(greeting)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { adding = true } label: { Image(systemName: "plus") }
                        .accessibilityLabel("Add transaction")
                        .disabled(data.activeAccounts.isEmpty)
                }
            }
            .refreshable { await load() }
            .task(id: data.revision) { await load() }
            .sheet(isPresented: $adding) { TransactionFormView(mode: .create(accountId: nil)) }
        }
    }

    private var greeting: String {
        let first = session.user?.name.split(separator: " ").first.map(String.init) ?? ""
        return first.isEmpty ? "Home" : "Hi, \(first)"
    }

    private func balanceCard(_ summary: DashboardSummary) -> some View {
        Card {
            Text("Total balance").font(.subheadline).foregroundStyle(Color.esMuted)
            Text(Money.format(summary.totalBalance, summary.currency))
                .font(.system(size: 34, weight: .bold, design: .rounded))
                .monospacedDigit()
                .foregroundStyle(Color.esInk)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
            HStack(spacing: 8) {
                StatTile(label: "Income", value: Money.format(summary.incomeThisMonth, summary.currency, whole: true), tint: .esMoney)
                StatTile(label: "Expenses", value: Money.format(summary.expenseThisMonth, summary.currency, whole: true), tint: .esDown)
                StatTile(label: "Net", value: Money.format(summary.netThisMonth, summary.currency, signed: true, whole: true), tint: Money.decimal(summary.netThisMonth) < 0 ? .esDown : .esMoney)
            }
            Text(footnote(summary)).font(.caption).foregroundStyle(Color.esMuted)
        }
    }

    private func footnote(_ summary: DashboardSummary) -> String {
        var text = "This month · \(summary.accountCount) account\(summary.accountCount == 1 ? "" : "s")"
        if let asOf = summary.ratesAsOf { text += " · other currencies estimated at rates from \(asOf)" }
        return text
    }

    private func trendCard(_ summary: DashboardSummary) -> some View {
        Card {
            Text("This year").font(.headline).foregroundStyle(Color.esInk)
            Chart {
                ForEach(summary.monthly, id: \.key) { month in
                    BarMark(x: .value("Month", month.label), y: .value("Amount", (Money.decimal(month.income) as NSDecimalNumber).doubleValue))
                        .foregroundStyle(by: .value("Type", "Income"))
                        .position(by: .value("Type", "Income"))
                    BarMark(x: .value("Month", month.label), y: .value("Amount", (Money.decimal(month.expense) as NSDecimalNumber).doubleValue))
                        .foregroundStyle(by: .value("Type", "Expenses"))
                        .position(by: .value("Type", "Expenses"))
                }
            }
            .chartForegroundStyleScale(["Income": Color.esChart, "Expenses": Color.esDown])
            .chartYAxis { AxisMarks(position: .leading, values: .automatic(desiredCount: 3)) }
            .frame(height: 180)
            .accessibilityLabel("Income and expenses by month this year")
        }
    }

    private func accountsCard(_ summary: DashboardSummary) -> some View {
        Card {
            Text("Accounts").font(.headline).foregroundStyle(Color.esInk)
            if accounts.isEmpty {
                Text("Add an account in the Accounts tab to start tracking.").font(.subheadline).foregroundStyle(Color.esMuted)
            }
            ForEach(accounts) { account in
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(account.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.esInk)
                        Text(AccountType.label(for: account.type)).font(.caption).foregroundStyle(Color.esMuted)
                    }
                    Spacer()
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(Money.format(account.currentBalance, account.currency)).font(.subheadline.weight(.semibold)).monospacedDigit()
                        if let estimate = account.baseCurrencyBalance {
                            Text("≈ \(Money.format(estimate, summary.currency))").font(.caption).foregroundStyle(Color.esMuted)
                        }
                    }
                }
                .accessibilityElement(children: .combine)
                if account.id != accounts.last?.id { Divider() }
            }
        }
    }

    private var recentCard: some View {
        Card {
            Text("Recent activity").font(.headline).foregroundStyle(Color.esInk)
            if recent.isEmpty {
                Text("Your latest income and spending show here.").font(.subheadline).foregroundStyle(Color.esMuted)
            }
            ForEach(recent) { entry in
                ActivityRow(entry: entry, showDate: true)
                if entry.id != recent.last?.id { Divider() }
            }
        }
    }

    private func load() async {
        do {
            async let summary = data.api.dashboard()
            async let accounts = data.api.accountSummaries()
            async let recent = data.api.recentTransactions(pageSize: 8)
            let (s, a, r) = try await (summary, accounts, recent)
            self.summary = s
            self.accounts = a
            self.recent = Array(ActivityEntry.build(r.items).prefix(6))
            error = nil
        } catch is CancellationError {
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? "Please try again."
        }
    }
}
