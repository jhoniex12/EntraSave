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

    var body: some View {
        Group {
            switch session.state {
            case .loading:
                ProgressView().controlSize(.large)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color.esPage)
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
        .task { await session.bootstrap() }
        .onChange(of: session.user == nil) { _, signedOut in
            if signedOut { data.reset() }
        }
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
