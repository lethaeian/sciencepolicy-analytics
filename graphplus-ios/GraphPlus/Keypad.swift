import SwiftUI

/// The round, hardware-coloured keypad: white top row, blue 2nd, red f(x), charcoal keys,
/// blue 2nd-function legends above each key.
struct Keypad: View {
    @EnvironmentObject private var engine: Engine
    /// Height available to the whole screen, used to size keys like the web's clamp().
    let screenHeight: CGFloat

    private var fnDiameter: CGFloat { min(48, max(32, screenHeight * 0.054)) }
    private var numDiameter: CGFloat { min(64, max(42, screenHeight * 0.074)) }

    var body: some View {
        VStack(spacing: 4) {
            ForEach(Array(engine.keys.f.enumerated()), id: \.offset) { idx, row in
                HStack(spacing: 4) {
                    ForEach(row) { k in KeyButton(key: k, diameter: fnDiameter, fnRow: true, topRow: idx == 0) }
                }
                .padding(.top, 13)
            }
            ForEach(Array(engine.keys.n.enumerated()), id: \.offset) { _, row in
                HStack(spacing: 4) {
                    ForEach(row) { k in KeyButton(key: k, diameter: numDiameter, fnRow: false, topRow: false) }
                }
                .padding(.top, 8)
            }
        }
    }
}

private struct KeyButton: View {
    @EnvironmentObject private var engine: Engine
    let key: KeyDef
    let diameter: CGFloat
    let fnRow: Bool
    let topRow: Bool

    private var second: Bool { engine.state.second }
    private var showsSecond: Bool { second && key.a2 != nil }

    var body: some View {
        Button { engine.press(key) } label: {
            face
                .frame(width: diameter, height: diameter)
                .background(Circle().fill(fill))
                .overlay {
                    if topRow && !isColoured {
                        Circle().strokeBorder(Theme.kwRing, lineWidth: 3).padding(-3)
                    }
                }
                .overlay {
                    if key.a == "second" && second {
                        Circle().strokeBorder(Theme.kb, lineWidth: 2).padding(-5)
                    }
                }
                .shadow(color: .black.opacity(topRow && !isColoured ? 0.08 : 0.28), radius: 1.5, y: 1.5)
        }
        .buttonStyle(KeyPressStyle())
        .opacity(second && key.a2 == nil && key.a != "second" ? 0.4 : 1)
        .frame(maxWidth: .infinity)
        .overlay(alignment: .top) {
            if let l2 = key.l2, !showsSecond {
                MathView(l2, size: 10.5)
                    .environment(\.mathInk, Theme.leg)
                    .environment(\.mathDesign, .default)
                    .offset(y: -14)
                    .allowsHitTesting(false)
            }
        }
        .accessibilityLabel(Text(accessibility))
    }

    private var isColoured: Bool { key.has("blue") || key.has("red") }

    private var fill: Color {
        if key.has("blue") { return Theme.kb }
        if key.has("red") { return Theme.kr }
        return topRow ? Theme.kw : Theme.kd
    }

    private var ink: Color {
        if isColoured { return .white }
        if topRow { return Theme.kwInk }
        return showsSecond ? Theme.kd2 : Theme.kdInk
    }

    @ViewBuilder private var face: some View {
        if showsSecond, let l2 = key.l2 {
            label(l2, action: key.a2 ?? key.a)
        } else {
            label(key.l, action: key.a)
        }
    }

    @ViewBuilder private func label(_ html: String, action: String) -> some View {
        if let symbol = symbol(for: action, html: html) {
            Image(systemName: symbol)
                .font(.system(size: fnRow ? 15 : 19, weight: .semibold))
                .foregroundStyle(ink)
        } else if action == "frac" && html.hasPrefix("<svg") {
            FracGlyph().stroke(ink, style: StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round))
                .frame(width: 15, height: 17)
        } else if !html.contains("<") && (key.has("ui") || !fnRow) {
            Text(html)
                .font(.system(size: textSize, weight: key.has("ac") ? .bold : (key.has("ui") ? .semibold : .medium)))
                .foregroundStyle(ink)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
        } else {
            MathView(html, size: textSize)
                .environment(\.mathInk, ink)
                .environment(\.mathDesign, fnRow ? .serif : .default)
                .minimumScaleFactor(0.6)
        }
    }

    private var textSize: CGFloat {
        if fnRow { return key.has("ui") ? 13 : 15 }
        if key.has("op") || key.has("eq") { return 25 }
        if key.has("ac") { return 17 }
        if key.has("sm") { return 15 }
        return 23
    }

    private func symbol(for action: String, html: String) -> String? {
        switch action {
        case "left": return "chevron.left"
        case "right": return "chevron.right"
        case "del": return "delete.left"
        case "exe" where engine.state.mode != "calc": return "return"
        default: return html.hasPrefix("<svg") && action != "frac" ? "questionmark" : nil
        }
    }

    private var accessibility: String {
        let names = ["second": "2nd 切替", "left": "カーソル左", "right": "カーソル右", "frac": "分数", "sqrt": "平方根",
                     "pow": "累乗", "sq": "2乗", "fx": "関数一覧", "del": "1文字削除", "ac": "すべて消去", "mul": "掛ける",
                     "div": "割る", "add": "足す", "sub": "引く", "dot": "小数点", "e10": "×10のn乗", "exe": "イコール"]
        return names[key.a] ?? key.a
    }
}

/// Two boxes over a bar: the fraction template key.
private struct FracGlyph: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let w = r.width, h = r.height
        p.addRoundedRect(in: CGRect(x: r.minX + w * 0.22, y: r.minY, width: w * 0.56, height: h * 0.34), cornerSize: CGSize(width: 2, height: 2))
        p.move(to: CGPoint(x: r.minX, y: r.midY)); p.addLine(to: CGPoint(x: r.maxX, y: r.midY))
        p.addRoundedRect(in: CGRect(x: r.minX + w * 0.22, y: r.maxY - h * 0.34, width: w * 0.56, height: h * 0.34), cornerSize: CGSize(width: 2, height: 2))
        return p
    }
}

private struct KeyPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.93 : 1)
            .brightness(configuration.isPressed ? -0.08 : 0)
            .animation(.easeOut(duration: 0.06), value: configuration.isPressed)
    }
}
