import SwiftUI
import UIKit

/// Colours from the web app's CSS tokens, light and dark.
enum Theme {
    static let bg = Color(light: 0xebebec, dark: 0x121213)
    static let surface = Color(light: 0xfafafa, dark: 0x1b1b1d)
    static let surface2 = Color(light: 0xf2f2f3, dark: 0x222225)
    static let line = Color(light: 0xdcdcde, dark: 0x2f2f32)
    static let ink = Color(light: 0x1b1c1e, dark: 0xececee)
    static let muted = Color(light: 0x74767b, dark: 0x909297)
    static let accent = Color(light: 0x2e3034, dark: 0xe2e2e5)
    static let accentInk = Color(light: 0xf6f6f6, dark: 0x151517)
    static let accentSoft = Color(light: 0xe3e3e5, dark: 0x2d2d30)
    static let keyFn = Color(light: 0xe1e1e3, dark: 0x202023)

    // hardware-style keys
    static let kw = Color(light: 0xfbfbfc, dark: 0xe6e7ea)
    static let kwInk = Color(light: 0x3a3c40, dark: 0x2a2b2f)
    static let kwRing = Color(light: 0xd5d7db, dark: 0x55575c)
    static let kd = Color(light: 0x2e2f33, dark: 0x3b3c41)
    static let kdInk = Color.white
    static let kd2 = Color(light: 0xc9d6ff, dark: 0xc9d6ff)
    static let kb = Color(light: 0x2453c4, dark: 0x3a66d6)
    static let kr = Color(light: 0xd8352a, dark: 0xe0473b)
    static let leg = Color(light: 0x2453c4, dark: 0x8eaaff)

    // plot
    static let plotBg = Color(light: 0xffffff, dark: 0x161618)
    static let grid = Color(light: 0xe6e6e8, dark: 0x27272a)
    static let axis = Color(light: 0x1b1c1e, dark: 0xd6d6d9)
    static let plotInk = Color(light: 0x5d6066, dark: 0x9a9ca1)
    static let area = Color(UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 230 / 255, green: 230 / 255, blue: 235 / 255, alpha: 0.13)
        : UIColor(red: 40 / 255, green: 42 / 255, blue: 46 / 255, alpha: 0.12) })

    /// Graph line colours y1…y6 (told apart by dash pattern too, as on the web).
    static let curves: [Color] = [
        Color(light: 0x111214, dark: 0xf2f2f4), Color(light: 0x55575c, dark: 0xb7b8bc),
        Color(light: 0x8a8c91, dark: 0x86888d), Color(light: 0x2c2d30, dark: 0xd8d9dc),
        Color(light: 0x6e7075, dark: 0x9fa1a6), Color(light: 0xa3a5a9, dark: 0x6c6e73),
    ]
    static let dashes: [[CGFloat]] = [[], [8, 5], [2, 4], [12, 4, 2, 4], [5, 3], [1, 3]]

    static func curve(_ i: Int) -> Color { curves[max(0, min(curves.count - 1, i))] }
}

extension Color {
    init(light: UInt32, dark: UInt32) {
        self = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
                  blue: CGFloat(hex & 0xff) / 255, alpha: 1)
    }
}
