import SwiftUI

// The engine describes formulas with the same small HTML vocabulary the web app renders
// (span.frac/.fn/.fd, span.sq/.ri/.ru, span.pw, sub, sup, i, b, i.caret, span.ph, span.op,
// span.k …). This file parses that markup and lays it out natively like a textbook.

// MARK: - Model

struct MathStyle: Equatable {
    var italic = false
    var bold = false
    var label = false        // span.k: small sans-serif caption ("x", "y", "区間" …)
    var color: Int? = nil    // y1…y6 colour index
}

indirect enum MathNode {
    case text(String, MathStyle)
    case op(String, MathStyle)
    case frac([MathNode], [MathNode])
    case sqrt([MathNode])
    case root([MathNode], [MathNode])   // index, radicand
    case sup([MathNode])
    case sub([MathNode])
    case placeholder([MathNode])
    case caret
}

// MARK: - Parser

private final class HElement {
    let tag: String
    let cls: Set<String>
    let color: Int?
    var children: [HChild] = []
    init(tag: String, cls: Set<String>, color: Int?) { self.tag = tag; self.cls = cls; self.color = color }
}
private enum HChild { case text(String), element(HElement) }

enum MathMarkup {
    private static var cache: [String: [MathNode]] = [:]

    static func parse(_ html: String) -> [MathNode] {
        if let hit = cache[html] { return hit }
        let root = HElement(tag: "root", cls: [], color: nil)
        var stack = [root]
        let s = Array(html.unicodeScalars)
        var i = 0, text = ""
        func flush() {
            if !text.isEmpty { stack.last!.children.append(.text(decode(text))); text = "" }
        }
        while i < s.count {
            if s[i] == "<" {
                guard let end = s[i...].firstIndex(of: ">") else { break }
                let inner = String(String.UnicodeScalarView(s[(i + 1)..<end]))
                flush()
                if inner.hasPrefix("/") {
                    if stack.count > 1 { stack.removeLast() }
                    i = end + 1
                    continue
                }
                let name = String(inner.prefix { !$0.isWhitespace && $0 != "/" }).lowercased()
                if name == "svg" {   // the web app's radical glyph; drawn natively instead
                    let rest = String(String.UnicodeScalarView(s[end...]))
                    if let r = rest.range(of: "</svg>") {
                        i = end + rest.unicodeScalars.distance(from: rest.unicodeScalars.startIndex, to: r.upperBound)
                    } else { i = s.count }
                    continue
                }
                let el = HElement(tag: name, cls: Set(attr("class", inner).split(separator: " ").map(String.init)),
                                  color: colorIndex(attr("style", inner)))
                stack.last!.children.append(.element(el))
                if !inner.hasSuffix("/") { stack.append(el) }
                i = end + 1
            } else {
                text.unicodeScalars.append(s[i])
                i += 1
            }
        }
        flush()
        let nodes = convert(root.children, MathStyle())
        if cache.count > 400 { cache.removeAll() }
        cache[html] = nodes
        return nodes
    }

    private static func attr(_ name: String, _ tag: String) -> String {
        guard let r = tag.range(of: name + "=\"") else { return "" }
        let rest = tag[r.upperBound...]
        return String(rest.prefix { $0 != "\"" })
    }

    private static func colorIndex(_ style: String) -> Int? {
        guard let r = style.range(of: "--c") else { return nil }
        return Int(String(style[r.upperBound...].prefix { $0.isNumber })).map { $0 - 1 }
    }

    private static func decode(_ s: String) -> String {
        s.replacingOccurrences(of: "&lt;", with: "<").replacingOccurrences(of: "&gt;", with: ">")
            .replacingOccurrences(of: "&amp;", with: "&")
    }

    private static func flatText(_ kids: [HChild]) -> String {
        kids.map { (k: HChild) -> String in if case .text(let t) = k { return t }; if case .element(let e) = k { return flatText(e.children) }; return "" }.joined()
    }

    private static func child(_ e: HElement, _ cls: String) -> HElement? {
        for c in e.children { if case .element(let x) = c, x.cls.contains(cls) { return x } }
        return nil
    }

    private static func convert(_ kids: [HChild], _ st: MathStyle) -> [MathNode] {
        var out: [MathNode] = []
        for k in kids {
            switch k {
            case .text(let t):
                if !t.isEmpty { out.append(.text(t, st)) }
            case .element(let e):
                var s2 = st
                if let c = e.color { s2.color = c }
                if e.tag == "i" && e.cls.contains("caret") { out.append(.caret); continue }
                if e.cls.contains("frac") {
                    let n = child(e, "fn").map { convert($0.children, s2) } ?? []
                    let d = child(e, "fd").map { convert($0.children, s2) } ?? []
                    out.append(.frac(n, d))
                } else if e.cls.contains("sq") {
                    let ru = child(e, "ru").map { convert($0.children, s2) } ?? []
                    if let ri = child(e, "ri") { out.append(.root(convert(ri.children, s2), ru)) } else { out.append(.sqrt(ru)) }
                } else if e.cls.contains("pw") || e.tag == "sup" {
                    out.append(.sup(convert(e.children, s2)))
                } else if e.cls.contains("lb") || e.tag == "sub" {
                    out.append(.sub(convert(e.children, s2)))
                } else if e.cls.contains("ph") {
                    out.append(.placeholder(convert(e.children, s2)))
                } else if e.cls.contains("op") {
                    out.append(.op(flatText(e.children), s2))
                } else if e.cls.contains("x10") {
                    out.append(.op("×", s2)); out.append(.text("10", s2))
                } else {
                    if e.tag == "i" { s2.italic = true }
                    if e.tag == "b" { s2.bold = true }
                    if e.cls.contains("k") { s2.label = true }
                    out.append(contentsOf: convert(e.children, s2))
                }
            }
        }
        return out
    }
}

// MARK: - Layout

private struct MathDesignKey: EnvironmentKey { static let defaultValue: Font.Design = .serif }
private struct MathInkKey: EnvironmentKey { static let defaultValue: Color = Theme.ink }
extension EnvironmentValues {
    /// Font design for formula text (serif like the web app's STIX; keys use .default).
    var mathDesign: Font.Design { get { self[MathDesignKey.self] } set { self[MathDesignKey.self] = newValue } }
    /// Ink for formula text and rules.
    var mathInk: Color { get { self[MathInkKey.self] } set { self[MathInkKey.self] = newValue } }
}

/// A formula, from the engine's markup.
struct MathView: View {
    let nodes: [MathNode]
    let size: CGFloat
    init(_ html: String, size: CGFloat) { nodes = MathMarkup.parse(html); self.size = size }
    var body: some View { MathRow(nodes: nodes, size: size).fixedSize() }
}

struct MathRow: View {
    let nodes: [MathNode]
    let size: CGFloat
    var body: some View {
        HStack(alignment: .center, spacing: 0) {
            ForEach(Array(nodes.enumerated()), id: \.offset) { _, n in MathItem(node: n, size: size) }
        }
    }
}

private struct MathItem: View {
    let node: MathNode
    let size: CGFloat
    @Environment(\.mathDesign) private var design
    @Environment(\.mathInk) private var ink

    var body: some View {
        switch node {
        case .text(let t, let st):
            AnyView(styled(Text(t), t, st))
        case .op(let t, let st):
            AnyView(styled(Text(t), t, st).padding(.horizontal, size * 0.16))
        case .frac(let n, let d):
            AnyView(
                VStack(spacing: size * 0.1) {
                    MathRow(nodes: n, size: size * 0.88)
                    Rectangle().fill(ink).frame(height: max(1, size * 0.055))
                    MathRow(nodes: d, size: size * 0.88)
                }
                .fixedSize()
                .padding(.horizontal, size * 0.08))
        case .sqrt(let r):
            AnyView(Radical(index: nil, radicand: r, size: size, ink: ink))
        case .root(let idx, let r):
            AnyView(Radical(index: idx, radicand: r, size: size, ink: ink))
        case .sup(let c):
            AnyView(MathRow(nodes: c, size: max(size * 0.66, 9))
                .alignmentGuide(VerticalAlignment.center) { d in d[.bottom] - size * 0.12 })
        case .sub(let c):
            AnyView(MathRow(nodes: c, size: max(size * 0.66, 9))
                .alignmentGuide(VerticalAlignment.center) { d in d[.top] + size * 0.12 })
        case .placeholder(let c):
            if c.allSatisfy({ if case .caret = $0 { return true }; return false }) {
                AnyView(RoundedRectangle(cornerRadius: max(2, size * 0.08))
                    .strokeBorder(Theme.muted.opacity(0.7), style: StrokeStyle(lineWidth: 1, dash: [2, 2]))
                    .frame(width: size * 0.56, height: size * 0.78)
                    .overlay { if !c.isEmpty { Caret(size: size * 0.8) } })
            } else {
                AnyView(MathRow(nodes: c, size: size))
            }
        case .caret:
            AnyView(Caret(size: size))
        }
    }

    private func styled(_ t: Text, _ s: String, _ st: MathStyle) -> some View {
        let cjk = s.unicodeScalars.contains { $0.value >= 0x2E80 }
        let f: Font = st.label
            ? .system(size: size * 0.72, weight: .semibold, design: .default)
            : .system(size: size, weight: st.bold ? .semibold : .regular, design: cjk ? .default : design)
        let color: Color = st.color.map { Theme.curve($0) } ?? (st.label ? Theme.muted : ink)
        return t.font(f).italic(st.italic && !st.label).foregroundStyle(color)
            .padding(.horizontal, st.label ? size * 0.2 : 0)
    }
}

private struct Radical: View {
    let index: [MathNode]?
    let radicand: [MathNode]
    let size: CGFloat
    let ink: Color
    var body: some View {
        let hook = size * 0.5
        MathRow(nodes: radicand, size: size)
            .padding(.leading, hook + size * 0.06)
            .padding(.trailing, size * 0.06)
            .padding(.top, size * 0.16)
            .background(RadicalShape(hook: hook)
                .stroke(ink, style: StrokeStyle(lineWidth: max(1, size * 0.055), lineCap: .round, lineJoin: .round)))
            .overlay(alignment: .topLeading) {
                if let index {
                    MathRow(nodes: index, size: max(size * 0.55, 8)).fixedSize()
                        .offset(x: -size * 0.12, y: size * 0.05)
                }
            }
            .padding(.leading, index == nil ? 0 : size * 0.2)
    }
}

private struct RadicalShape: Shape {
    let hook: CGFloat
    func path(in r: CGRect) -> Path {
        var p = Path()
        let h = r.height, t: CGFloat = 1
        p.move(to: CGPoint(x: r.minX, y: r.minY + h * 0.6))
        p.addLine(to: CGPoint(x: r.minX + hook * 0.24, y: r.minY + h * 0.52))
        p.addLine(to: CGPoint(x: r.minX + hook * 0.55, y: r.maxY - t))
        p.addLine(to: CGPoint(x: r.minX + hook, y: r.minY + t))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY + t))
        return p
    }
}

/// The blinking insertion point; tagged so scroll views can keep it in sight.
struct Caret: View {
    let size: CGFloat
    @State private var on = true
    var body: some View {
        Rectangle()
            .fill(Theme.kb)
            .frame(width: 2, height: size * 1.05)
            .opacity(on ? 1 : 0.1)
            .padding(.horizontal, 1)
            .id("caret")
            .onAppear { withAnimation(.easeInOut(duration: 0.55).repeatForever()) { on = false } }
    }
}
