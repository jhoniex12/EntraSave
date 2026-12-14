import Foundation

/// Fixed endpoints and switches. The app talks only to the production API.
enum AppConfig {
    static let apiBase = "https://entrasave.com/api"
    static let website = URL(string: "https://entrasave.com")!
    static let privacyURL = URL(string: "https://entrasave.com/privacy")!
    static let termsURL = URL(string: "https://entrasave.com/terms")!
    static let manageAccountURL = URL(string: "https://entrasave.com/manage-account")!

    /// Google/Facebook/Apple flows started by the app return to `entrasave://oauth`.
    static let oauthCallbackScheme = "entrasave"

    /// Debug builds launched with `-demo` use built-in sample data instead of the
    /// network, for simulator screenshots and UI checks. Never in release builds.
    static var isDemo: Bool {
        #if DEBUG
        return ProcessInfo.processInfo.arguments.contains("-demo")
        #else
        return false
        #endif
    }

    /// Debug only: `-tab activity` opens that tab (simulator screenshots).
    static var startTab: String {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        if let index = args.firstIndex(of: "-tab"), index + 1 < args.count { return args[index + 1] }
        #endif
        return "home"
    }

    /// Debug only: `-chartYear 2025` opens Home's trend chart on that year.
    static var debugChartYear: Int? {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        if let index = args.firstIndex(of: "-chartYear"), index + 1 < args.count { return Int(args[index + 1]) }
        #endif
        return nil
    }

    /// Debug only: `-signedOut` with `-demo` shows the sign-in screen.
    static var demoSignedOut: Bool {
        #if DEBUG
        return isDemo && ProcessInfo.processInfo.arguments.contains("-signedOut")
        #else
        return false
        #endif
    }

    static var version: String {
        let info = Bundle.main.infoDictionary
        let short = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let build = info?["CFBundleVersion"] as? String ?? "1"
        return "\(short) (\(build))"
    }
}
