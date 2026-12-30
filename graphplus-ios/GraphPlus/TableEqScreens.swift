import SwiftUI

/// 表: values of the visible graph functions.
struct TableScreen: View {
    @EnvironmentObject private var engine: Engine
    let model: TableModel

    var body: some View {
        VStack(spacing: 10) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 14) { startControl; Spacer(minLength: 0); stepControl }
                VStack(alignment: .leading, spacing: 8) { startControl; stepControl }
            }
            .padding(.horizontal, 12)
            .padding(.top, 12)

            if model.cols.isEmpty {
                Spacer()
                Text("グラフ画面で関数を入力すると、ここに値の表が出ます。")
                    .font(.footnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center).padding(24)
                Spacer()
            } else {
                ScrollView {
                    Grid(horizontalSpacing: 0, verticalSpacing: 0) {
                        GridRow {
                            header("<i>x</i>", nil)
                            ForEach(model.cols, id: \.self) { i in header("<i>y</i><sub>\(i + 1)</sub>", i) }
                        }
                        Divider().gridCellUnsizedAxes(.horizontal)
                        ForEach(Array(model.rows.enumerated()), id: \.offset) { r, row in
                            GridRow {
                                ForEach(Array(row.enumerated()), id: \.offset) { c, v in
                                    Text(v).font(.system(size: 15, weight: c == 0 ? .semibold : .regular))
                                        .monospacedDigit()
                                        .frame(maxWidth: .infinity, alignment: .trailing)
                                        .padding(.vertical, 7).padding(.horizontal, 10)
                                }
                            }
                            .background(r % 2 == 1 ? Theme.surface2 : Color.clear)
                        }
                    }
                }
            }
        }
    }

    private var startControl: some View {
        HStack(spacing: 6) {
            Text("開始").font(.caption.weight(.semibold)).foregroundStyle(Theme.muted)
            SmallButton(title: "−") { engine.tap("tstart", -1) }
            Text(model.start).font(.system(size: 15, weight: .semibold)).monospacedDigit().frame(minWidth: 36)
            SmallButton(title: "+") { engine.tap("tstart", 1) }
        }
    }

    private var stepControl: some View {
        HStack(spacing: 6) {
            Text("刻み").font(.caption.weight(.semibold)).foregroundStyle(Theme.muted)
            Segmented(items: model.steps.map { fmt($0) }, selected: model.steps.firstIndex(of: model.step) ?? -1) {
                engine.tap("tstep", model.steps[$0])
            }
        }
    }

    private func header(_ html: String, _ i: Int?) -> some View {
        MathView(html, size: 17)
            .environment(\.mathInk, i.map { Theme.curve($0) } ?? Theme.ink)
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.vertical, 8).padding(.horizontal, 10)
    }

    private func fmt(_ v: Double) -> String {
        v == v.rounded() ? String(Int(v)) : String(v)
    }
}

/// 方程式: coefficients in cells, solved live.
struct EqScreen: View {
    @EnvironmentObject private var engine: Engine
    let model: EqModel

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Segmented(items: model.types, selected: model.ti) { engine.tap("eqt", $0) }
                    .padding(.top, 10)
                MathView(model.template, size: 19)

                Grid(horizontalSpacing: 6, verticalSpacing: 6) {
                    ForEach(0..<model.rows, id: \.self) { r in
                        GridRow {
                            if model.rows > 1 {
                                Text("式\(r + 1)").font(.caption.weight(.semibold)).foregroundStyle(Theme.muted)
                            }
                            ForEach(model.cells[(r * model.cols)..<((r + 1) * model.cols)]) { cell in
                                EqCellView(cell: cell)
                            }
                        }
                    }
                }
                .padding(.horizontal, 12)

                if let err = model.err { ResultCard { Text(err).font(.footnote.weight(.semibold)) } }
                if let msg = model.out.msg {
                    ResultCard { Text(msg).font(.footnote.weight(.semibold)) }
                } else {
                    ResultCard {
                        VStack(alignment: .leading, spacing: 6) {
                            Text([model.out.title, model.out.note].compactMap { $0 }.joined(separator: " · "))
                                .font(.caption.weight(.bold)).foregroundStyle(Theme.muted)
                            ResultRows(rows: model.out.rows ?? [])
                        }
                    }
                    if let extra = model.out.extra {
                        ResultCard {
                            VStack(alignment: .leading, spacing: 6) {
                                Text(extra.title).font(.caption.weight(.bold)).foregroundStyle(Theme.muted)
                                ResultRows(rows: extra.rows)
                            }
                        }
                    }
                }
            }
            .padding(.bottom, 14)
        }
    }
}

private struct EqCellView: View {
    @EnvironmentObject private var engine: Engine
    let cell: EqCell
    var body: some View {
        Button { engine.tap("cell", cell.i) } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(cell.lab).font(.system(size: 12, weight: .semibold, design: .serif)).italic()
                    .foregroundStyle(Theme.muted)
                ScrollView(.horizontal, showsIndicators: false) {
                    MathView(cell.html, size: 19)
                }
                .frame(maxWidth: .infinity, alignment: .trailing)
            }
            .padding(.horizontal, 8).padding(.vertical, 6)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(cell.sel ? Theme.surface : Theme.surface2))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous)
                .strokeBorder(cell.sel ? Theme.accent : Theme.line, lineWidth: cell.sel ? 1.6 : 1))
        }
        .buttonStyle(.plain)
    }
}

/// Solutions in one line when they fit, otherwise one per line.
private struct ResultRows: View {
    let rows: [EqRow]
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 22) { ForEach(Array(rows.enumerated()), id: \.offset) { _, r in ResultRow(row: r, compact: true) } }
            VStack(alignment: .leading, spacing: 6) { ForEach(Array(rows.enumerated()), id: \.offset) { _, r in ResultRow(row: r, compact: false) } }
        }
    }
}

private struct ResultRow: View {
    let row: EqRow
    let compact: Bool
    var body: some View {
        HStack(spacing: 8) {
            MathView(label, size: 17).environment(\.mathInk, Theme.muted)
                .frame(minWidth: compact ? 0 : 30, alignment: .leading)
            Text("=").font(.system(size: 17, design: .serif)).foregroundStyle(Theme.muted)
            MathView("<span class=\"m\">" + row.h + "</span>", size: 21)
            if !compact { Spacer(minLength: 0) }
        }
    }
    /// "x<sub>1</sub>" → italic x with subscript
    private var label: String {
        guard let f = row.l.first, f.isLetter else { return row.l }
        return "<i>\(f)</i>" + row.l.dropFirst()
    }
}

private struct ResultCard<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 14).padding(.vertical, 10)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.surface2))
            .padding(.horizontal, 12)
    }
}

struct SmallButton: View {
    let title: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title).font(.system(size: 16, weight: .semibold))
                .frame(width: 30, height: 28)
                .background(RoundedRectangle(cornerRadius: 8).fill(Theme.keyFn))
                .foregroundStyle(Theme.ink)
        }
        .buttonStyle(.plain)
    }
}

/// The web app's pill segmented control.
struct Segmented: View {
    let items: [String]
    let selected: Int
    let onSelect: (Int) -> Void
    var body: some View {
        HStack(spacing: 2) {
            ForEach(Array(items.enumerated()), id: \.offset) { i, t in
                Button { onSelect(i) } label: {
                    Text(t).font(.system(size: 13, weight: .semibold))
                        .lineLimit(1).fixedSize()
                        .padding(.horizontal, 9).padding(.vertical, 6)
                        .background(Capsule().fill(i == selected ? Theme.surface : Color.clear)
                            .shadow(color: .black.opacity(i == selected ? 0.08 : 0), radius: 1, y: 1))
                        .foregroundStyle(i == selected ? Theme.ink : Theme.muted)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(3)
        .background(Capsule().fill(Theme.accentSoft))
    }
}
