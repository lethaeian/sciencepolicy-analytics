import SwiftUI

@main
struct GraphPlusApp: App {
    @StateObject private var engine = Engine()
    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(engine)
                .onAppear {
                    // CI screenshots launch with "-gpMode graph" etc.
                    if let m = UserDefaults.standard.string(forKey: "gpMode") { engine.setMode(m) }
                }
        }
    }
}

/// One screen: header with the four modes, the display card, and the keypad.
struct ContentView: View {
    @EnvironmentObject private var engine: Engine
    private let modes = [("calc", "計算"), ("graph", "グラフ"), ("table", "表"), ("eq", "方程式")]

    var body: some View {
        GeometryReader { geo in
            VStack(spacing: 10) {
                header
                display
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Theme.surface))
                    .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Theme.line.opacity(0.6)))
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                if engine.state.keys {
                    Keypad(screenHeight: geo.size.height + geo.safeAreaInsets.top + geo.safeAreaInsets.bottom)
                        .padding(.bottom, 4)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 6)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
            .animation(.easeInOut(duration: 0.2), value: engine.state.keys)
        }
        .background(Theme.bg.ignoresSafeArea())
        .foregroundStyle(Theme.ink)
        .sheet(isPresented: Binding(get: { engine.state.sheet != nil }, set: { if !$0 { engine.closeSheet() } })) {
            Group {
                if let s = engine.state.sheet, s.kind == "fn" {
                    FunctionSheet(model: s)
                } else {
                    SettingsSheet()
                }
            }
            .environmentObject(engine)
            .presentationDetents([.medium, .large])
        }
    }

    private var header: some View {
        HStack(spacing: 10) {
            (Text("Graph").font(.system(size: 19, weight: .bold)) + Text("+").font(.system(size: 21, weight: .heavy)))
                .tracking(-0.3)
            Spacer(minLength: 4)
            HStack(spacing: 2) {
                ForEach(modes, id: \.0) { m in
                    let on = engine.state.mode == m.0
                    Button { engine.setMode(m.0) } label: {
                        Text(m.1).font(.system(size: 13, weight: on ? .bold : .semibold))
                            .padding(.horizontal, 11).padding(.vertical, 7)
                            .background(Capsule().fill(on ? Theme.surface : Color.clear)
                                .shadow(color: .black.opacity(on ? 0.08 : 0), radius: 1, y: 1))
                            .foregroundStyle(on ? Theme.ink : Theme.muted)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(3)
            .background(Capsule().fill(Theme.accentSoft))
            Button { engine.openSheet("set") } label: {
                Image(systemName: "gearshape").font(.system(size: 17, weight: .medium))
                    .frame(width: 34, height: 34)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text("設定"))
        }
    }

    @ViewBuilder private var display: some View {
        let s = engine.state
        if let m = s.calc { CalcScreen(model: m) }
        else if let m = s.graph { GraphScreen(model: m) }
        else if let m = s.table { TableScreen(model: m) }
        else if let m = s.eq { EqScreen(model: m) }
        else { Color.clear }
    }
}
