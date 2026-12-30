import SwiftUI

/// グラフ: the plot (drag to pan, pinch to zoom, tap to trace), analysis tools and y1…y6.
struct GraphScreen: View {
    @EnvironmentObject private var engine: Engine
    let model: GraphModel

    var body: some View {
        VStack(spacing: 8) {
            PlotView(readout: model.readout)
                .frame(minHeight: 150)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .padding(.horizontal, 10)
                .padding(.top, 10)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(model.tools) { t in
                        Button(t.l) { engine.tap("tool", t.k) }
                            .font(.system(size: 13, weight: .semibold))
                            .padding(.horizontal, 11).padding(.vertical, 6)
                            .background(Capsule().fill(model.tool == t.k ? Theme.accent : Theme.surface2))
                            .foregroundStyle(model.tool == t.k ? Theme.accentInk : Theme.ink)
                            .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 12)
            }

            ScrollViewReader { proxy in
                ScrollView {
                    VStack(spacing: 4) {
                        ForEach(Array(model.funcs.enumerated()), id: \.offset) { i, f in
                            FuncRow(index: i, f: f, err: f.editing ? model.ferr : nil).id("f\(i)")
                        }
                    }
                    .padding(.horizontal, 10)
                    .padding(.bottom, 10)
                }
                .frame(maxHeight: model.funcs.contains { $0.editing } ? 120 : 230)
                .onChange(of: model.funcs.firstIndex { $0.editing }) { _, i in
                    if let i { withAnimation { proxy.scrollTo("f\(i)", anchor: .center) } }
                }
            }
        }
    }
}

private struct FuncRow: View {
    @EnvironmentObject private var engine: Engine
    let index: Int
    let f: FuncModel
    let err: String?

    var body: some View {
        HStack(spacing: 8) {
            Button { engine.tap("vis", index) } label: {
                LineSample(index: index)
                    .frame(width: 26, height: 10)
                    .opacity(f.on ? 1 : 0.25)
                    .frame(width: 34, height: 30)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text("y\(index + 1) の表示切替"))

            MathView("<i>y</i><sub>\(index + 1)</sub> =", size: 18)
                .environment(\.mathInk, Theme.curve(index))

            Button { engine.tap("edit", index) } label: {
                ScrollViewReader { proxy in
                    ScrollView(.horizontal, showsIndicators: false) {
                        Group {
                            if f.empty && !f.editing {
                                Text("タップして式を入力").font(.footnote).foregroundStyle(Theme.muted)
                            } else {
                                MathView(f.html, size: 19)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.vertical, 6)
                    }
                    .onChange(of: f.html) { proxy.scrollTo("caret", anchor: .center) }
                }
            }
            .buttonStyle(.plain)

            if let err { Text(err).font(.caption2.weight(.semibold)).foregroundStyle(Theme.ink) }
            if f.editing {
                Button("完了") { engine.tap("done") }
                    .font(.system(size: 13, weight: .bold))
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(Capsule().fill(Theme.accent))
                    .foregroundStyle(Theme.accentInk)
                    .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 6)
        .background(RoundedRectangle(cornerRadius: 10, style: .continuous)
            .fill(f.editing ? Theme.surface2 : Color.clear))
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous)
            .strokeBorder(f.editing ? Theme.line : Color.clear))
    }
}

private struct LineSample: View {
    let index: Int
    var body: some View {
        Canvas { ctx, size in
            var p = Path()
            p.move(to: CGPoint(x: 1, y: size.height / 2)); p.addLine(to: CGPoint(x: size.width - 1, y: size.height / 2))
            let dash = Theme.dashes[index].map { $0 * 0.8 }
            ctx.stroke(p, with: .color(Theme.curve(index)),
                       style: StrokeStyle(lineWidth: 2.6, lineCap: dash.isEmpty ? .round : .butt, dash: dash))
        }
    }
}

/// The plot itself. JS samples the functions for the current pixel size; Swift draws.
private struct PlotView: View {
    @EnvironmentObject private var engine: Engine
    let readout: Readout
    @State private var dragStart: Win?
    @State private var pinchStart: Win?
    @State private var moved = false

    var body: some View {
        GeometryReader { geo in
            let size = geo.size
            let _ = engine.plotTick
            let data = engine.plot(width: size.width, height: size.height)
            ZStack(alignment: .topTrailing) {
                Canvas { ctx, sz in draw(&ctx, sz, data) }
                    .background(Theme.plotBg)
                    .contentShape(Rectangle())
                    .gesture(drag(size).simultaneously(with: pinch(size)))
                    .accessibilityLabel(Text("関数のグラフ"))

                VStack(spacing: 6) {
                    ZoomButton(system: "plus") { engine.zoom(factor: 0.5, size: size) }
                    ZoomButton(system: "minus") { engine.zoom(factor: 2, size: size) }
                    ZoomButton(system: "arrow.counterclockwise") { engine.resetWindow() }
                }
                .padding(8)

                VStack { Spacer(); ReadoutCard(r: readout) }
                    .padding(8)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    private func drag(_ size: CGSize) -> some Gesture {
        DragGesture(minimumDistance: 0)
            .onChanged { v in
                if pinchStart != nil { return }
                if dragStart == nil { dragStart = engine.window(); moved = false }
                if hypot(v.translation.width, v.translation.height) > 6 { moved = true }
                guard moved, let w = dragStart else { return }
                let sx = size.width / (w.xmax - w.xmin), sy = size.height / (w.ymax - w.ymin)
                let dx = v.translation.width / sx, dy = v.translation.height / sy
                engine.setWindow(Win(xmin: w.xmin - dx, xmax: w.xmax - dx, ymin: w.ymin + dy, ymax: w.ymax + dy))
            }
            .onEnded { v in
                defer { dragStart = nil }
                if !moved && pinchStart == nil { engine.plotTap(v.location, size: size) } else { engine.windowChanged() }
                moved = false
            }
    }

    private func pinch(_ size: CGSize) -> some Gesture {
        MagnifyGesture()
            .onChanged { v in
                if pinchStart == nil { pinchStart = engine.window(); moved = true }
                guard let w = pinchStart else { return }
                let anchor = CGPoint(x: v.startAnchor.x * size.width, y: v.startAnchor.y * size.height)
                engine.zoom(from: w, factor: 1 / max(0.05, v.magnification), at: anchor, size: size)
            }
            .onEnded { _ in pinchStart = nil; dragStart = nil; engine.windowChanged() }
    }

    private func draw(_ c: inout GraphicsContext, _ sz: CGSize, _ data: PlotData?) {
        guard let data else { return }
        let W = sz.width, H = sz.height, w = data.win
        let sx = W / (w.xmax - w.xmin), sy = H / (w.ymax - w.ymin)
        func X(_ x: Double) -> CGFloat { (x - w.xmin) * sx }
        func Y(_ y: Double) -> CGFloat { H - (y - w.ymin) * sy }
        func px(_ v: CGFloat) -> CGFloat { v.rounded() + 0.5 }

        let gx = nice((w.xmax - w.xmin) / max(4, W / 70)), gy = nice((w.ymax - w.ymin) / max(3, H / 70))
        var grid = Path()
        for k in ticks(w.xmin, w.xmax, gx) {
            let x = px(X(Double(k) * gx)); grid.move(to: CGPoint(x: x, y: 0)); grid.addLine(to: CGPoint(x: x, y: H))
        }
        for k in ticks(w.ymin, w.ymax, gy) {
            let y = px(Y(Double(k) * gy)); grid.move(to: CGPoint(x: 0, y: y)); grid.addLine(to: CGPoint(x: W, y: y))
        }
        c.stroke(grid, with: .color(Theme.grid), lineWidth: 1)

        if let a = data.area, a.count >= 4 {
            var p = Path()
            p.move(to: CGPoint(x: a[0], y: a[1]))
            stride(from: 2, to: a.count - 1, by: 2).forEach { p.addLine(to: CGPoint(x: a[$0], y: a[$0 + 1])) }
            p.closeSubpath()
            c.fill(p, with: .color(Theme.area))
        }

        let ax = X(0), ay = Y(0)
        var axes = Path()
        if ay >= 0 && ay <= H { axes.move(to: CGPoint(x: 0, y: px(ay))); axes.addLine(to: CGPoint(x: W, y: px(ay))) }
        if ax >= 0 && ax <= W { axes.move(to: CGPoint(x: px(ax), y: 0)); axes.addLine(to: CGPoint(x: px(ax), y: H)) }
        c.stroke(axes, with: .color(Theme.axis), lineWidth: 1.2)

        let lyx = max(2, min(H - 15, ay + 4)), lxy = max(2, min(W - 30, ax + 5))
        let labelFont = Font.system(size: 11, weight: .medium)
        for k in ticks(w.xmin, w.xmax, gx) {
            let x = X(Double(k) * gx); if x < 14 || x > W - 14 { continue }
            c.draw(Text(label(Double(k) * gx)).font(labelFont).foregroundColor(Theme.plotInk), at: CGPoint(x: x, y: lyx), anchor: .top)
        }
        for k in ticks(w.ymin, w.ymax, gy) {
            let y = Y(Double(k) * gy); if y < 10 || y > H - 10 { continue }
            c.draw(Text(label(Double(k) * gy)).font(labelFont).foregroundColor(Theme.plotInk), at: CGPoint(x: lxy, y: y), anchor: .leading)
        }
        let axisFont = Font.system(size: 15, design: .serif).italic()
        if ay >= 0 && ay <= H { c.draw(Text("x").font(axisFont).foregroundColor(Theme.plotInk), at: CGPoint(x: W - 6, y: ay - 2), anchor: .bottomTrailing) }
        if ax >= 0 && ax <= W { c.draw(Text("y").font(axisFont).foregroundColor(Theme.plotInk), at: CGPoint(x: ax + 6, y: 4), anchor: .topLeading) }

        for curve in data.curves {
            var p = Path()
            for seg in curve.segs where seg.count >= 2 {
                p.move(to: CGPoint(x: seg[0], y: seg[1]))
                stride(from: 2, to: seg.count - 1, by: 2).forEach { p.addLine(to: CGPoint(x: seg[$0], y: seg[$0 + 1])) }
            }
            let dash = Theme.dashes[min(curve.i, Theme.dashes.count - 1)]
            c.stroke(p, with: .color(Theme.curve(curve.i)),
                     style: StrokeStyle(lineWidth: 2.4, lineCap: dash.isEmpty ? .round : .butt, lineJoin: .round, dash: dash))
        }

        if let pick = data.pick {
            var p = Path(); p.move(to: CGPoint(x: px(pick), y: 0)); p.addLine(to: CGPoint(x: px(pick), y: H))
            c.stroke(p, with: .color(Theme.plotInk), style: StrokeStyle(lineWidth: 1, dash: [3, 4]))
        }
        if let t = data.trace {
            var p = Path(); p.move(to: CGPoint(x: px(t.x), y: 0)); p.addLine(to: CGPoint(x: px(t.x), y: H))
            c.stroke(p, with: .color(Theme.plotInk.opacity(0.5)), style: StrokeStyle(lineWidth: 1, dash: [3, 4]))
            let dot = Path(ellipseIn: CGRect(x: t.x - 6.5, y: t.y - 6.5, width: 13, height: 13))
            c.fill(dot, with: .color(Theme.curve(t.fi)))
            c.stroke(dot, with: .color(Theme.plotBg), lineWidth: 2.5)
        }
    }

    /// Non-zero multiples k of step g with k·g inside lo…hi (empty when none).
    private func ticks(_ lo: Double, _ hi: Double, _ g: Double) -> [Int] {
        guard g > 0, lo.isFinite, hi.isFinite else { return [] }
        let a = (lo / g).rounded(.up), b = (hi / g).rounded(.down)
        guard a <= b, b - a < 400 else { return [] }
        return (Int(a)...Int(b)).filter { $0 != 0 }
    }

    private func nice(_ v: Double) -> Double {
        let p = pow(10, floor(log10(v))), m = v / p
        return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p
    }

    private func label(_ v: Double) -> String {
        let s = String(format: "%.6g", v)
        return s.replacingOccurrences(of: "-", with: "−")
    }
}

private struct ZoomButton: View {
    let system: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: system)
                .font(.system(size: 14, weight: .semibold))
                .frame(width: 34, height: 34)
                .background(Circle().fill(Theme.surface.opacity(0.92)))
                .overlay(Circle().strokeBorder(Theme.line))
                .foregroundStyle(Theme.ink)
        }
        .buttonStyle(.plain)
    }
}

private struct ReadoutCard: View {
    @EnvironmentObject private var engine: Engine
    let r: Readout
    var body: some View {
        HStack(spacing: 8) {
            if let title = r.title {
                Text(title).font(.system(size: 13, weight: .bold)).foregroundStyle(Theme.ink)
            }
            if let sub = r.sub {
                Text(sub).font(.system(size: 12)).foregroundStyle(Theme.muted)
            }
            MathView(r.html, size: 15)
            if r.stepper {
                HStack(spacing: 2) {
                    StepButton(system: "chevron.left") { engine.tap("step", -1) }
                    StepButton(system: "chevron.right") { engine.tap("step", 1) }
                }
            }
            if r.go {
                Button("決定") { engine.tap("go") }
                    .font(.system(size: 13, weight: .bold))
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(Capsule().fill(Theme.accent))
                    .foregroundStyle(Theme.accentInk)
                    .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 10).padding(.vertical, 7)
        .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Theme.surface.opacity(0.94)))
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(Theme.line))
    }
}

private struct StepButton: View {
    let system: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: system).font(.system(size: 12, weight: .bold))
                .frame(width: 28, height: 26)
                .background(RoundedRectangle(cornerRadius: 7).fill(Theme.surface2))
                .foregroundStyle(Theme.ink)
        }
        .buttonStyle(.plain)
    }
}
