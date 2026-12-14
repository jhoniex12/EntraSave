import SwiftUI
import UIKit

/// Light, dark, or follow the iPhone's setting. Stored on the device only.
enum Appearance: String, CaseIterable, Identifiable {
    case system, light, dark

    static let storageKey = "appearance"

    var id: String { rawValue }

    var label: String {
        switch self {
        case .system: return "System"
        case .light: return "Light"
        case .dark: return "Dark"
        }
    }

    var interfaceStyle: UIUserInterfaceStyle {
        switch self {
        case .system: return .unspecified
        case .light: return .light
        case .dark: return .dark
        }
    }

    /// Applied to every window (sheets and alerts included). Setting the window's
    /// style is more reliable than `preferredColorScheme`, which does not always
    /// return to the system setting once overridden.
    @MainActor
    static func apply(_ raw: String) {
        let style = (Appearance(rawValue: raw) ?? .system).interfaceStyle
        for scene in UIApplication.shared.connectedScenes {
            guard let windowScene = scene as? UIWindowScene else { continue }
            for window in windowScene.windows { window.overrideUserInterfaceStyle = style }
        }
    }
}
