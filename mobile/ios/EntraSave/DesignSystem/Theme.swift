import SwiftUI
import UIKit

/// The website's design tokens (client/src/index.css), each with a light and a
/// dark value. Use these instead of raw colours.
extension Color {
    static let esPage = Color(light: 0xF6F8F5, dark: 0x0C1716)
    static let esCard = Color(light: 0xFFFFFF, dark: 0x152321)
    static let esSoft = Color(light: 0xECF2EE, dark: 0x21312E)
    static let esInk = Color(light: 0x102B24, dark: 0xF1F8F5)
    static let esInk2 = Color(light: 0x3C5049, dark: 0xC9DAD3)
    static let esMuted = Color(light: 0x5C6D67, dark: 0xA1B5AE)
    static let esForest = Color(light: 0x064C39, dark: 0x88EAC4)
    static let esOnForest = Color(light: 0xFFFFFF, dark: 0x08271F)
    static let esMoney = Color(light: 0x017751, dark: 0x34C48B)
    static let esDown = Color(light: 0xD23F45, dark: 0xFF6B70)
    static let esWarn = Color(light: 0xB47800, dark: 0xF6B100)
    static let esChart = Color(light: 0x05A26E, dark: 0x4CD7A1)
    static let esLine = Color(light: 0x073022, dark: 0xFFFFFF).opacity(0.1)

    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { traits in
            UIColor(rgb: traits.userInterfaceStyle == .dark ? dark : light)
        })
    }
}

extension UIColor {
    convenience init(rgb: UInt32) {
        self.init(
            red: CGFloat((rgb >> 16) & 0xFF) / 255,
            green: CGFloat((rgb >> 8) & 0xFF) / 255,
            blue: CGFloat(rgb & 0xFF) / 255,
            alpha: 1
        )
    }
}

/// A rounded card on the page background, like the website's panels.
struct Card<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.esCard, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Color.esLine))
    }
}

/// Label + amount tile (Income / Expenses / Net).
struct StatTile: View {
    let label: String
    let value: String
    let tint: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(Color.esMuted)
            Text(value)
                .font(.subheadline.weight(.semibold))
                .monospacedDigit()
                .foregroundStyle(tint)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.esSoft, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// Centered message with an optional retry, for empty and failed states.
struct MessageView: View {
    let title: String
    let message: String
    var systemImage = "exclamationmark.triangle"
    var retry: (() -> Void)?

    var body: some View {
        ContentUnavailableView {
            Label(title, systemImage: systemImage)
        } description: {
            Text(message)
        } actions: {
            if let retry { Button("Try again", action: retry).buttonStyle(.borderedProminent) }
        }
    }
}

enum Haptics {
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func warning() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
    static func tap() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
}
