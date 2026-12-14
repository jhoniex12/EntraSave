import SwiftUI

@main
struct EntraSaveApp: App {
    @State private var session: SessionStore
    @State private var data: AppData

    init() {
        let transport: APITransport
        #if DEBUG
        transport = AppConfig.isDemo ? DemoTransport() : LiveTransport()
        #else
        transport = LiveTransport()
        #endif
        let api = APIClient(transport: transport)
        _session = State(initialValue: SessionStore(api: api))
        _data = State(initialValue: AppData(api: api))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .environment(data)
                .tint(.esMoney)
        }
    }
}

/// Switches between launch, sign-in and the signed-in tabs.
struct RootView: View {
    @Environment(SessionStore.self) private var session
    @Environment(AppData.self) private var data
    @AppStorage(Appearance.storageKey) private var appearance = Appearance.system.rawValue
    /// The animated splash stays at least this long, so it never just flickers.
    @State private var splashing = true
    private static let minimumSplash: Duration = .milliseconds(1300)

    var body: some View {
        ZStack {
            content
            if splashing {
                SplashView()
                    .transition(.opacity.combined(with: .scale(scale: 1.04)))
                    .zIndex(1)
            }
        }
        .animation(.easeOut(duration: 0.45), value: splashing)
        .onAppear { Appearance.apply(appearance) }
        .onChange(of: appearance) { Appearance.apply(appearance) }
        .task {
            let clock = ContinuousClock()
            let start = clock.now
            await session.bootstrap()
            let remaining = Self.minimumSplash - (clock.now - start)
            if remaining > .zero { try? await Task.sleep(for: remaining) }
            splashing = false
        }
        .onChange(of: session.user == nil) { _, signedOut in
            if signedOut { data.reset() }
        }
    }

    @ViewBuilder
    private var content: some View {
        Group {
            switch session.state {
            case .loading:
                Color("LaunchBackground").ignoresSafeArea()
            case .unreachable:
                MessageView(
                    title: "You're offline",
                    message: "EntraSave couldn't reach the server. Check your connection.",
                    systemImage: "wifi.slash",
                    retry: { Task { await session.bootstrap() } }
                )
                .background(Color.esPage)
            case .signedOut:
                SignInView()
            case .signedIn:
                MainTabView()
            }
        }
        .animation(.default, value: session.state)
    }
}

struct MainTabView: View {
    @Environment(AppData.self) private var data
    @State private var tab = AppConfig.startTab

    var body: some View {
        TabView(selection: $tab) {
            HomeView()
                .tabItem { Label("Home", systemImage: "house") }
                .tag("home")
            TransactionsView()
                .tabItem { Label("Activity", systemImage: "arrow.left.arrow.right") }
                .tag("activity")
            AccountsView()
                .tabItem { Label("Accounts", systemImage: "creditcard") }
                .tag("accounts")
            MoreView()
                .tabItem { Label("More", systemImage: "ellipsis.circle") }
                .tag("more")
        }
        .task { await data.loadLists() }
    }
}
