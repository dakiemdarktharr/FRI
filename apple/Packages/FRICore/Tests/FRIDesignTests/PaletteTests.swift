import Foundation
import SwiftUI
import Testing
@testable import FRIDesign

@MainActor @Test func nativePaletteCatalogAndMigration() throws {
    let expected = ["aqua", "harbor", "peach", "bloom", "dune", "iris", "slate", "linen",
                    "tide", "cedar", "berry", "grove", "meadow"]
    #expect(FRIPalette.all.map(\.id) == expected)
    #expect(FRIPalette.selected(nil).id == "aqua")
    #expect(FRIPalette.selected("cloud").id == "aqua")
    #expect(FRIPalette.selected("berry").name == "Berry")
    for palette in FRIPalette.all {
        #expect(palette.gradient.count == 3)
        #expect(palette.light.ink != palette.dark.ink)
        for tokens in [palette.light, palette.dark] {
            let values = [tokens.bg, tokens.paper, tokens.ink, tokens.muted, tokens.line,
                          tokens.control, tokens.accent, tokens.onAccent, tokens.tint, tokens.alt,
                          tokens.sidebar, tokens.sidebarMuted, tokens.sidebarLine, tokens.sidebarHover]
            #expect(values.allSatisfy { $0.wholeMatch(of: /#[0-9A-Fa-f]{6}/) != nil })
            #expect(contrast(tokens.bg, tokens.sidebar) >= 1.2)
            #expect(contrast(tokens.sidebarMuted, tokens.sidebar) >= 4.5)
        }
        #if os(macOS)
        for appearance in [NSAppearance.Name.aqua, .darkAqua] {
            let tokens = appearance == .aqua ? palette.light : palette.dark
            let drawingAppearance = try #require(NSAppearance(named: appearance))
            drawingAppearance.performAsCurrentDrawingAppearance {
                let resolved = NSColor(palette.ink).usingColorSpace(.sRGB)
                #expect(resolved?.alphaComponent == 1)
                guard let ink = resolved else { return }
                let rgb = FRIPalette.rgb(tokens.ink)
                #expect(abs(ink.redComponent - CGFloat(rgb.x)) < 0.01)
                #expect(abs(ink.greenComponent - CGFloat(rgb.y)) < 0.01)
                #expect(abs(ink.blueComponent - CGFloat(rgb.z)) < 0.01)
            }
        }
        #endif
    }
}

private func contrast(_ first: String, _ second: String) -> Double {
    func luminance(_ hex: String) -> Double {
        let value = UInt32(hex.dropFirst(), radix: 16) ?? 0
        let red = Double((value >> 16) & 255) / 255.0
        let green = Double((value >> 8) & 255) / 255.0
        let blue = Double(value & 255) / 255.0
        let channels: [Double] = [red, green, blue].map { channel in
            channel <= 0.04045 ? channel / 12.92 : pow((channel + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
    }
    let values = [luminance(first), luminance(second)].sorted(by: >)
    return (values[0] + 0.05) / (values[1] + 0.05)
}
