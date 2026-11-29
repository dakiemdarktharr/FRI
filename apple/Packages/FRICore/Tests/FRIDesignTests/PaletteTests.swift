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
                          tokens.control, tokens.accent, tokens.onAccent, tokens.tint, tokens.alt]
            #expect(values.allSatisfy { $0.wholeMatch(of: /#[0-9A-Fa-f]{6}/) != nil })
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
