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
    /// The year the trend chart shows; nil means this year (from `summary`).
    @State private var chartYear: Int? = AppConfig.debugChartYear
    @State private var yearSummary: DashboardSummary?

    private let thisYear = Calendar.current.component(.year, from: Date())

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    if let error, summary == nil {
                        MessageView(title: "Couldn't load your summary", message: error, retry: { Task { await load() } })
                    } else if let summary {
                        balanceCard(summary)
                        trendCard(yearSummary ?? summary)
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
            .task(id: chartYear) { await loadYear() }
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
            if let rate = savingsRate(income: summary.incomeThisMonth, net: summary.netThisMonth) {
                Text("Savings rate \(rate)%").font(.caption.weight(.semibold)).foregroundStyle(Color.esInk2)
            }
            Text(footnote(summary)).font(.caption).foregroundStyle(Color.esMuted)
            if let shared = summary.withShared {
                Divider()
                Text("With shared · \(shared.accountCount) shared account\(shared.accountCount == 1 ? "" : "s"), view only")
                    .font(.subheadline).foregroundStyle(Color.esMuted)
                Text(Money.format(shared.totalBalance, summary.currency))
                    .font(.title2.weight(.bold)).monospacedDigit()
                    .foregroundStyle(Color.esInk).lineLimit(1).minimumScaleFactor(0.5)
                HStack(spacing: 8) {
                    StatTile(label: "Income", value: Money.format(shared.incomeThisMonth, summary.currency, whole: true), tint: .esMoney)
                    StatTile(label: "Expenses", value: Money.format(shared.expenseThisMonth, summary.currency, whole: true), tint: .esDown)
                    StatTile(label: "Net", value: Money.format(shared.netThisMonth, summary.currency, signed: true, whole: true), tint: Money.decimal(shared.netThisMonth) < 0 ? .esDown : .esMoney)
                }
                if let rate = savingsRate(income: shared.incomeThisMonth, net: shared.netThisMonth) {
                    Text("Savings rate \(rate)%").font(.caption.weight(.semibold)).foregroundStyle(Color.esInk2)
                }
            }
        }
    }

    /// Net as a whole-number share of income; nil without income (never a fake 0%). Display only.
    private func savingsRate(income: String, net: String) -> Int? {
        let income = Money.decimal(income)
        guard income > 0 else { return nil }
        let share = (Money.decimal(net) / income * 100 as NSDecimalNumber).doubleValue
        return max(0, Int(share.rounded()))
    }

    private func footnote(_ summary: DashboardSummary) -> String {
        var text = "This month · \(summary.accountCount) account\(summary.accountCount == 1 ? "" : "s")"
        if let asOf = summary.ratesAsOf { text += " · other currencies estimated at rates from \(asOf)" }
        return text
    }

    private func trendCard(_ summary: DashboardSummary) -> some View {
        Card {
            let shown = chartYear ?? thisYear
            let first = min(summary.firstYear ?? self.summary?.firstYear ?? thisYear, shown)
            HStack {
                Text(shown == thisYear ? "This year" : String(shown)).font(.headline).foregroundStyle(Color.esInk)
                Spacer()
                Button { Haptics.tap(); chartYear = shown - 1 } label: {
                    Image(systemName: "chevron.left").frame(width: 36, height: 36)
                }
                .disabled(shown <= first)
                .accessibilityLabel("Previous year")
                Button { Haptics.tap(); chartYear = shown + 1 == thisYear ? nil : shown + 1 } label: {
                    Image(systemName: "chevron.right").frame(width: 36, height: 36)
                }
                .disabled(shown >= thisYear)
                .accessibilityLabel("Next year")
            }
            .buttonStyle(.borderless)
            if shown != thisYear {
                Text("Income \(Money.format(yearTotal(summary, \.income), summary.currency, whole: true)) · Expenses \(Money.format(yearTotal(summary, \.expense), summary.currency, whole: true))")
                    .font(.caption).foregroundStyle(Color.esMuted)
            }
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
            .accessibilityLabel("Income and expenses by month, \(chartYear.map(String.init) ?? "this year")")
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

    private func yearTotal(_ summary: DashboardSummary, _ field: KeyPath<DashboardMonth, String>) -> Decimal {
        summary.monthly.reduce(Decimal(0)) { $0 + Money.decimal($1[keyPath: field]) }
    }

    private func loadYear() async {
        guard let year = chartYear else {
            yearSummary = nil
            return
        }
        yearSummary = try? await data.api.dashboard(year: year)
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
