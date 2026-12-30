import SwiftUI

/// 計算: history above, the expression being typed below with a live preview.
struct CalcScreen: View {
    @EnvironmentObject private var engine: Engine
    let model: CalcModel

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 6) {
                Spacer()
                Chip(title: engine.state.angle.uppercased(), on: true) { engine.tap("angle") }
                Chip(title: engine.state.exact ? "厳密" : "小数", on: engine.state.exact) { engine.tap("exact") }
            }
            .padding(.horizontal, 12)
            .padding(.top, 10)

            history
            Divider().overlay(Theme.line).padding(.horizontal, 14)
            input
        }
    }

    private var history: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 2) {
                    if model.hist.isEmpty {
                        Text("計算の履歴がここに並びます。式をタップすると再編集できます。")
                            .font(.footnote).foregroundStyle(Theme.muted)
                            .multilineTextAlignment(.center)
                            .padding(.top, 30).padding(.horizontal, 24)
                    }
                    ForEach(model.hist) { e in
                        VStack(alignment: .leading, spacing: 4) {
                            Button { engine.tap("load", e.i) } label: {
                                ScrollView(.horizontal, showsIndicators: false) {
                                    MathView(e.expr, size: 17).environment(\.mathInk, Theme.muted)
                                }
                            }
                            .buttonStyle(.plain)
                            HStack {
                                Spacer(minLength: 0)
                                Button { if e.multi { engine.tap("fmt", e.i) } } label: {
                                    MathView(e.res, size: 21)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, 16).padding(.vertical, 6)
                    }
                    Color.clear.frame(height: 1).id("end")
                }
            }
            .defaultScrollAnchor(.bottom)
            .onChange(of: model.hist.count) { proxy.scrollTo("end", anchor: .bottom) }
        }
    }

    private var input: some View {
        VStack(alignment: .leading, spacing: 6) {
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    MathView(model.cur.expr, size: 30)
                        .padding(.vertical, 6)
                        .padding(.horizontal, 2)
                }
                .onChange(of: model.cur.expr) { proxy.scrollTo("caret", anchor: .center) }
            }
            .frame(minHeight: 56)

            HStack(spacing: 8) {
                if let toggle = model.cur.toggle, let i = model.cur.i {
                    Button(toggle) { engine.tap("fmt", i) }
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(Capsule().fill(Theme.accentSoft))
                        .foregroundStyle(Theme.accent)
                }
                Spacer(minLength: 0)
                if let err = model.cur.err {
                    Text(err).font(.footnote.weight(.semibold)).foregroundStyle(Theme.ink)
                        .multilineTextAlignment(.trailing)
                } else if let res = model.cur.res {
                    Text("=").font(.system(size: model.cur.isFinal ? 26 : 20, design: .serif))
                        .foregroundStyle(Theme.muted)
                    MathView(res, size: model.cur.isFinal ? 30 : 21)
                        .environment(\.mathInk, model.cur.isFinal ? Theme.ink : Theme.muted)
                }
            }
            .frame(minHeight: 44)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
    }
}

struct Chip: View {
    let title: String
    let on: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 11, weight: .bold))
                .tracking(0.4)
                .padding(.horizontal, 10).padding(.vertical, 5)
                .background(Capsule().fill(on ? Theme.accentSoft : Theme.surface2))
                .foregroundStyle(on ? Theme.accent : Theme.muted)
        }
        .buttonStyle(.plain)
    }
}
