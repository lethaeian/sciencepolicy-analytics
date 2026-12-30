import Foundation
import JavaScriptCore
import SwiftUI
import UIKit

/// Runs the web app's calculator logic in JavaScriptCore (no WebView) and publishes the
/// state SwiftUI draws. All JS lives in Engine/: dom-shim.js, web-core.js (generated from
/// graphplus/index.html), bridge.js.
private let storagePrefix = "graphplus."

@MainActor
final class Engine: ObservableObject {
    @Published private(set) var state: AppState
    /// Bumped when only the graph window moved, so the plot redraws without a full refresh.
    @Published private(set) var plotTick = 0
    let keys: KeyLayout

    private let ctx: JSContext
    private let gp: JSValue

    init() {
        let ctx = JSContext()!
        ctx.name = "Graph+ engine"
        ctx.exceptionHandler = { _, exc in
            print("JS error:", exc?.toString() ?? "?", exc?.objectForKeyedSubscript("stack")?.toString() ?? "")
        }
        let native = JSValue(newObjectIn: ctx)!
        let get: @convention(block) (String) -> String? = { UserDefaults.standard.string(forKey: storagePrefix + $0) }
        let set: @convention(block) (String, String) -> Void = { UserDefaults.standard.set($1, forKey: storagePrefix + $0) }
        native.setObject(get, forKeyedSubscript: "get" as NSString)
        native.setObject(set, forKeyedSubscript: "set" as NSString)
        ctx.setObject(native, forKeyedSubscript: "__native" as NSString)
        for name in ["dom-shim", "web-core", "bridge"] {
            guard let url = Bundle.main.url(forResource: name, withExtension: "js"),
                  let src = try? String(contentsOf: url, encoding: .utf8) else {
                fatalError("missing engine script \(name).js")
            }
            ctx.evaluateScript(src, withSourceURL: url)
        }
        let gp: JSValue = ctx.objectForKeyedSubscript("GP")
        self.ctx = ctx
        self.gp = gp
        self.keys = Engine.decode(KeyLayout.self, gp.invokeMethod("keys", withArguments: []))
            ?? KeyLayout(f: [], n: [])
        self.state = Engine.decode(AppState.self, gp.invokeMethod("state", withArguments: [])) ?? .empty
    }

    private static func decode<T: Decodable>(_ type: T.Type, _ v: JSValue?) -> T? {
        guard let s = v?.toString(), let d = s.data(using: .utf8) else { return nil }
        do { return try JSONDecoder().decode(type, from: d) } catch {
            print("decode \(type) failed:", error)
            return nil
        }
    }

    private func call(_ method: String, _ args: [Any] = []) {
        gp.invokeMethod(method, withArguments: args)
        refresh()
    }

    func refresh() {
        if let s = Engine.decode(AppState.self, gp.invokeMethod("state", withArguments: [])) { state = s }
    }

    // MARK: keypad and display actions

    func press(_ key: KeyDef) {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        call("press", [key.a, key.a2 as Any? ?? NSNull()])
    }
    func action(_ a: String) { call("action", [a]) }
    func setMode(_ m: String) { call("setMode", [m]) }
    func tap(_ kind: String, _ value: Any = "") { call("tap", [kind, value]) }

    // sheets and settings
    func openSheet(_ kind: String, tab: String? = nil) { call("sheet", [kind, tab as Any? ?? NSNull()]) }
    func closeSheet() { call("closeSheet") }
    func sheetTab(_ t: String) { call("sheetTab", [t]) }
    func insert(_ a: String) { call("insert", [a]) }
    func storeVar(_ k: String) { call("storeVar", [k]) }
    func setting(_ k: String, _ v: String) { call("setting", [k, v]) }
    func clearHist() { call("clearHist") }
    func clearVars() { call("clearVars") }

    // MARK: graph

    func plot(width: Double, height: Double) -> PlotData? {
        guard width > 0, height > 0 else { return nil }
        return Engine.decode(PlotData.self, gp.invokeMethod("plot", withArguments: [width, height]))
    }
    func window() -> Win {
        Engine.decode(Win.self, gp.invokeMethod("win", withArguments: [])) ?? Win(xmin: -1, xmax: 1, ymin: -1, ymax: 1)
    }
    func setWindow(_ w: Win) {
        gp.invokeMethod("setWin", withArguments: [w.xmin, w.xmax, w.ymin, w.ymax])
        plotTick &+= 1
    }
    func zoom(from w: Win, factor: Double, at p: CGPoint, size: CGSize) {
        gp.invokeMethod("zoomFrom", withArguments: [w.xmin, w.xmax, w.ymin, w.ymax, factor, p.x, p.y, size.width, size.height])
        plotTick &+= 1
    }
    func zoom(factor: Double, size: CGSize) {
        gp.invokeMethod("zoom", withArguments: [factor, size.width / 2, size.height / 2, size.width, size.height])
        plotTick &+= 1
        call("saveNow")
    }
    func resetWindow() { gp.invokeMethod("resetWin", withArguments: []); plotTick &+= 1; call("saveNow") }
    func windowChanged() { call("saveNow") }
    func plotTap(_ p: CGPoint, size: CGSize) {
        call("plotTap", [p.x, p.y, size.width, size.height])
        plotTick &+= 1
    }
}

// MARK: - State the bridge sends (see bridge.js)

struct AppState: Decodable {
    var mode: String
    var second: Bool
    var angle: String
    var exact: Bool
    var norm: String
    var keys: Bool
    var sheet: SheetModel?
    var calc: CalcModel?
    var graph: GraphModel?
    var table: TableModel?
    var eq: EqModel?

    static let empty = AppState(mode: "calc", second: false, angle: "Rad", exact: true, norm: "Norm1", keys: true)
}

struct CalcModel: Decodable {
    var hist: [HistEntry]
    var cur: CalcCurrent
}
struct HistEntry: Decodable, Identifiable {
    var i: Int
    var expr: String
    var res: String
    var multi: Bool
    var id: Int { i }
}
struct CalcCurrent: Decodable {
    var isFinal: Bool
    var i: Int?
    var expr: String
    var res: String?
    var toggle: String?
    var err: String?
    enum CodingKeys: String, CodingKey { case isFinal = "final", i, expr, res, toggle, err }
}

struct GraphModel: Decodable {
    var funcs: [FuncModel]
    var ferr: String?
    var tool: String?
    var tools: [ToolModel]
    var readout: Readout
}
struct FuncModel: Decodable {
    var on: Bool
    var empty: Bool
    var editing: Bool
    var html: String
}
struct ToolModel: Decodable, Identifiable {
    var k: String
    var l: String
    var id: String { k }
}
struct Readout: Decodable {
    var kind: String
    var title: String?
    var sub: String?
    var html: String
    var stepper: Bool
    var go: Bool
    var fi: Int?
}

struct TableModel: Decodable {
    var cols: [Int]
    var rows: [[String]]
    var start: String
    var step: Double
    var steps: [Double]
}

struct EqModel: Decodable {
    var types: [String]
    var ti: Int
    var template: String
    var rows: Int
    var cols: Int
    var cells: [EqCell]
    var err: String?
    var out: EqOut
}
struct EqCell: Decodable, Identifiable {
    var i: Int
    var lab: String
    var sel: Bool
    var editing: Bool
    var html: String
    var id: Int { i }
}
struct EqOut: Decodable {
    var msg: String?
    var title: String?
    var note: String?
    var rows: [EqRow]?
    var extra: EqExtra?
}
struct EqExtra: Decodable {
    var title: String
    var rows: [EqRow]
}
struct EqRow: Decodable {
    var l: String
    var h: String
}

struct SheetModel: Decodable {
    var kind: String
    var tab: String
    var ans: String
    var vars: [VarModel]
    var cats: [CatModel]
}
struct VarModel: Decodable, Identifiable {
    var k: String
    var v: String
    var ins: String
    var id: String { k }
}
struct CatModel: Decodable, Identifiable {
    var k: String
    var s: String
    var d: String
    var id: String { k }
}

struct KeyLayout: Decodable {
    var f: [[KeyDef]]
    var n: [[KeyDef]]
}
struct KeyDef: Decodable, Identifiable {
    var a: String
    var l: String
    var a2: String?
    var l2: String?
    var c: String
    var id: String { a }
    func has(_ cls: String) -> Bool { c.split(separator: " ").contains { $0 == cls } }
}

struct PlotData: Decodable {
    var win: Win
    var curves: [Curve]
    var area: [Double]?
    var trace: TracePoint?
    var pick: Double?
}
struct Win: Codable, Equatable {
    var xmin: Double
    var xmax: Double
    var ymin: Double
    var ymax: Double
}
struct Curve: Decodable {
    var i: Int
    var segs: [[Double]]
}
struct TracePoint: Decodable {
    var fi: Int
    var x: Double
    var y: Double
}
