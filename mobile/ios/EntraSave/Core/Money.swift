import Foundation

/// Money arrives as exact decimal strings. It is parsed into `Decimal` (never a
/// floating-point number) only for display and simple sums of what is shown.
enum Money {
    private static var formatters: [String: NumberFormatter] = [:]

    static func decimal(_ value: String) -> Decimal {
        Decimal(string: value, locale: Locale(identifier: "en_US_POSIX")) ?? 0
    }

    /// "₱1,234.50"; `signed` adds "+" to positive values.
    static func format(_ value: String, _ currency: String, signed: Bool = false, whole: Bool = false) -> String {
        format(decimal(value), currency, signed: signed, whole: whole)
    }

    static func format(_ value: Decimal, _ currency: String, signed: Bool = false, whole: Bool = false) -> String {
        let formatter = formatter(currency, whole: whole)
        let magnitude = value < 0 ? -value : value
        let text = formatter.string(from: magnitude as NSDecimalNumber) ?? "\(magnitude)"
        if value < 0 { return "−\(text)" }
        return signed && value > 0 ? "+\(text)" : text
    }

    private static func formatter(_ currency: String, whole: Bool) -> NumberFormatter {
        let key = "\(currency)|\(whole)"
        if let cached = formatters[key] { return cached }
        let formatter = NumberFormatter()
        formatter.numberStyle = .currency
        formatter.locale = Locale(identifier: "en_US")
        formatter.currencyCode = currency
        if whole {
            formatter.maximumFractionDigits = 0
            formatter.minimumFractionDigits = 0
        }
        formatters[key] = formatter
        return formatter
    }

    /// "45000.0000" -> "45000", "120.5000" -> "120.5" (for editing a stored amount).
    static func trimmed(_ value: String) -> String {
        guard value.contains(".") else { return value }
        var text = value
        while text.hasSuffix("0") { text.removeLast() }
        if text.hasSuffix(".") { text.removeLast() }
        return text
    }

    /// Normalise what was typed into the API's decimal form ("1234.5"), or nil.
    static func parseInput(_ text: String, allowNegative: Bool = false) -> String? {
        var cleaned = text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: "")
        var negative = false
        if allowNegative, cleaned.hasPrefix("-") {
            negative = true
            cleaned.removeFirst()
        }
        guard cleaned.range(of: #"^\d{1,15}(\.\d{1,4})?$"#, options: .regularExpression) != nil else { return nil }
        if cleaned.hasSuffix(".") { cleaned.removeLast() }
        return negative ? "-\(cleaned)" : cleaned
    }
}

/// The app follows the website's wall-clock model: a time is stored as the UTC
/// instant whose digits equal the local time the user picked.
enum WallClock {
    private static let utc = TimeZone(identifier: "UTC")!

    /// "2026-12-08T21:04:00.000Z" for a picked local 8 Dec, 9:04 PM.
    static func iso(from date: Date) -> String {
        let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        return String(format: "%04d-%02d-%02dT%02d:%02d:00.000Z", parts.year ?? 2000, parts.month ?? 1, parts.day ?? 1, parts.hour ?? 0, parts.minute ?? 0)
    }

    /// The local `Date` showing the same digits as a stored time.
    static func date(from iso: String) -> Date {
        let digits = iso.prefix(16).split { "-T:".contains($0) }.compactMap { Int($0) }
        guard digits.count == 5 else { return Date() }
        var components = DateComponents(year: digits[0], month: digits[1], day: digits[2], hour: digits[3], minute: digits[4])
        components.calendar = Calendar.current
        return components.date ?? Date()
    }

    /// "Tuesday, 8 December" for a "YYYY-MM-DD" day.
    static func dayTitle(_ day: String) -> String {
        let date = Self.date(from: "\(day)T12:00")
        return date.formatted(.dateTime.weekday(.wide).day().month(.wide))
    }

    /// "9:04 PM" from a stored time.
    static func time(_ iso: String) -> String {
        date(from: iso).formatted(date: .omitted, time: .shortened)
    }

    static func dayKey(_ date: Date) -> String {
        let parts = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 2000, parts.month ?? 1, parts.day ?? 1)
    }
}
