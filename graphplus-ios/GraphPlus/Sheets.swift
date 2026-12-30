import SwiftUI

/// 関数と変数 (from f(x) / 2nd 変数).
struct FunctionSheet: View {
    @EnvironmentObject private var engine: Engine
    let model: SheetModel

    var body: some View {
        NavigationStack {
            ScrollView {
                if model.tab == "fn" {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 130), spacing: 8)], spacing: 8) {
                        ForEach(model.cats) { c in
                            Button { engine.insert("I:" + c.k) } label: {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(c.s).font(.system(size: 17, design: .serif)).foregroundStyle(Theme.ink)
                                    Text(c.d).font(.caption).foregroundStyle(Theme.muted)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(10)
                                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Theme.surface2))
                                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Theme.line))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(16)
                } else {
                    VStack(spacing: 0) {
                        VarRow(name: "Ans", value: model.ans, store: nil) { engine.insert("ans") }
                        ForEach(model.vars) { v in
                            VarRow(name: v.k, value: v.v, store: { engine.storeVar(v.k) }) { engine.insert(v.ins) }
                        }
                    }
                    .padding(.horizontal, 16)
                }
            }
            .background(Theme.surface)
            .navigationTitle("関数と変数")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    Segmented(items: ["関数", "変数"], selected: model.tab == "fn" ? 0 : 1) { engine.sheetTab($0 == 0 ? "fn" : "var") }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { engine.closeSheet() } label: { Image(systemName: "xmark").font(.system(size: 14, weight: .bold)) }
                        .accessibilityLabel(Text("閉じる"))
                }
            }
        }
    }
}

private struct VarRow: View {
    let name: String
    let value: String
    let store: (() -> Void)?
    let insert: () -> Void
    var body: some View {
        HStack(spacing: 10) {
            Text(name).font(.system(size: 20, design: .serif)).italic().frame(width: 44, alignment: .leading)
            Text(value).monospacedDigit().foregroundStyle(Theme.muted).lineLimit(1).truncationMode(.tail)
            Spacer(minLength: 0)
            if let store {
                Button("Ans を保存", action: store)
                    .font(.system(size: 12, weight: .bold))
                    .padding(.horizontal, 10).padding(.vertical, 6)
                    .background(RoundedRectangle(cornerRadius: 8).fill(Theme.keyFn))
                    .buttonStyle(.plain)
            }
            Button("挿入", action: insert)
                .font(.system(size: 12, weight: .bold))
                .padding(.horizontal, 10).padding(.vertical, 6)
                .background(RoundedRectangle(cornerRadius: 8).fill(Theme.accentSoft))
                .foregroundStyle(Theme.accent)
                .buttonStyle(.plain)
        }
        .padding(.vertical, 8)
        .overlay(alignment: .bottom) { Rectangle().fill(Theme.line).frame(height: 1) }
    }
}

/// 設定: angle unit, answer form, exponent display, clearing history and variables.
struct SettingsSheet: View {
    @EnvironmentObject private var engine: Engine
    @State private var confirmHist = false
    @State private var confirmVars = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("角度の単位", selection: binding("angle", engine.state.angle)) {
                        Text("RAD").tag("Rad"); Text("DEG").tag("Deg"); Text("GRAD").tag("Grad")
                    }
                    Picker("答えの形", selection: binding("exact", engine.state.exact ? "1" : "0")) {
                        Text("厳密（分数・√・π）").tag("1"); Text("小数").tag("0")
                    }
                    Picker("指数表示", selection: binding("norm", engine.state.norm)) {
                        Text("Norm1（0.01 未満）").tag("Norm1"); Text("Norm2（10⁻⁹ 未満）").tag("Norm2")
                    }
                } footer: {
                    Text("角度の単位は三角関数と ° の換算に使います。")
                }
                Section {
                    Button("計算履歴を消去", role: .destructive) { confirmHist = true }
                    Button("変数（A〜Z・x・y・Ans）を 0 に戻す", role: .destructive) { confirmVars = true }
                }
            }
            .navigationTitle("設定")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("完了") { engine.closeSheet() } }
            }
            .confirmationDialog("計算履歴を消去しますか？", isPresented: $confirmHist, titleVisibility: .visible) {
                Button("消去", role: .destructive) { engine.clearHist() }
            }
            .confirmationDialog("変数を 0 に戻しますか？", isPresented: $confirmVars, titleVisibility: .visible) {
                Button("0 に戻す", role: .destructive) { engine.clearVars() }
            }
        }
    }

    private func binding(_ key: String, _ value: String) -> Binding<String> {
        Binding(get: { value }, set: { engine.setting(key, $0) })
    }
}
