import SwiftUI

/// Semantic colors shared by the calendar and its widgets.
public struct FRIPalette: Decodable, Sendable, Identifiable {
    struct Tokens: Decodable, Sendable {
        let bg, paper, ink, muted, line, control, accent, onAccent, tint, alt: String
        let sidebar, sidebarMuted, sidebarLine, sidebarHover: String
    }

    struct Catalog: Decodable {
        let palettes: [FRIPalette]
    }

    public let id: String
    public let name: String
    public let gradient: [String]
    let light: Tokens
    let dark: Tokens

    public static let all: [Self] = {
        guard let url = Bundle.module.url(forResource: "fri-palettes", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let catalog = try? JSONDecoder().decode(Catalog.self, from: data) else { return [] }
        return catalog.palettes
    }()

    public static func selected(_ id: String?) -> Self {
        all.first { $0.id == id } ?? all.first { $0.id == "aqua" } ?? legacy
    }

    static let legacy = Self(id: "legacy", name: "Cloud", gradient: ["#EEE7E0", "#955251", "#302929"],
        light: .init(bg: "#F4F7FA", paper: "#FFFFFF", ink: "#172B3A", muted: "#586D7C", line: "#DBE4EB",
                     control: "#7B8B98", accent: "#087F8C", onAccent: "#FFFFFF", tint: "#E0F2F2", alt: "#EAF0F4",
                     sidebar: "#E0E8EC", sidebarMuted: "#465E69", sidebarLine: "#C3D1D7", sidebarHover: "#EEF3F5"),
        dark: .init(bg: "#14181F", paper: "#222833", ink: "#F2F4F8", muted: "#B3BECE", line: "#465368",
                    control: "#7D8BA1", accent: "#75D8CC", onAccent: "#14181F", tint: "#203D3B", alt: "#2C3441",
                    sidebar: "#202731", sidebarMuted: "#BBC5D2", sidebarLine: "#3D4857", sidebarHover: "#29323E"))

    public var cloud: Color { color(\.bg) }
    public var ink: Color { color(\.ink) }
    public var accent: Color { color(\.accent) }
    public var onAccent: Color { color(\.onAccent) }
    public var surface: Color { color(\.paper) }
    public var control: Color { color(\.alt) }
    public var muted: Color { color(\.muted) }
    public var line: Color { color(\.line) }
    public var tint: Color { color(\.tint) }
    public var controlEdge: Color { color(\.control) }
    public var sidebar: Color { color(\.sidebar) }
    public var sidebarMuted: Color { color(\.sidebarMuted) }
    public var sidebarLine: Color { color(\.sidebarLine) }
    public var sidebarHover: Color { color(\.sidebarHover) }

    public static func rgb(_ hex: String) -> SIMD3<Float> {
        let value = UInt32(hex.dropFirst(), radix: 16) ?? 0
        return SIMD3(Float((value >> 16) & 255), Float((value >> 8) & 255), Float(value & 255)) / 255
    }

    private func color(_ role: KeyPath<Tokens, String>) -> Color {
        let day = Self.rgb(light[keyPath: role]), night = Self.rgb(dark[keyPath: role])
        #if os(macOS)
        return Color(nsColor: NSColor(name: nil) { appearance in
            let rgb = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? night : day
            return NSColor(srgbRed: CGFloat(rgb.x), green: CGFloat(rgb.y), blue: CGFloat(rgb.z), alpha: 1)
        })
        #else
        return Color(uiColor: UIColor { traits in
            let rgb = traits.userInterfaceStyle == .dark ? night : day
            return UIColor(red: CGFloat(rgb.x), green: CGFloat(rgb.y), blue: CGFloat(rgb.z), alpha: 1)
        })
        #endif
    }
}

private struct FRIPaletteKey: EnvironmentKey {
    static let defaultValue = FRIPalette.legacy
}

extension EnvironmentValues {
    public var friPalette: FRIPalette {
        get { self[FRIPaletteKey.self] }
        set { self[FRIPaletteKey.self] = newValue }
    }
}
