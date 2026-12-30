# Graph+ for iPhone（ネイティブ版）

Web 版 `graphplus/` と同じ計算ロジックを、SwiftUI の画面で動かす iPhone / iPad アプリです。
WebView（ブラウザ）は使っていません。

## しくみ

| 部分 | 担当 |
| --- | --- |
| 画面・キーパッド・グラフ描画・シート | SwiftUI（`GraphPlus/*.swift`） |
| 計算・数式エディタ・グラフ解析・方程式・保存データ | Web 版の JavaScript を **JavaScriptCore** で実行（`GraphPlus/Engine/`） |

- `Engine/web-core.js` … `graphplus/index.html` の `<script>` をそのまま切り出したもの（自動生成）
- `Engine/dom-shim.js` … Web 版が触るブラウザの部品（DOM・localStorage など）の代役。保存先は UserDefaults
- `Engine/bridge.js` … Swift から呼ぶ API。状態を JSON で返し、数式は小さな HTML 断片で渡す
- `MathMarkup.swift` … その HTML 断片を解析して、分数・√・指数を教科書の形でネイティブに描画

Web 版を直したら、次のコマンドで iOS 版にも反映します。

```sh
python3 graphplus-ios/scripts/sync_engine.py
```

## iPhone に入れる手順

1. Mac で `graphplus-ios/GraphPlus.xcodeproj` を Xcode で開く
2. 左のプロジェクト一覧で **GraphPlus** ターゲット → **Signing & Capabilities** を開き、
   **Team** に自分の Apple ID（Personal Team）を選ぶ
   - 「Bundle Identifier が使えない」と出たら、`io.github.lethaeian.graphplus` の末尾を少し変える（例: `.graphplus2`）
3. iPhone を USB で Mac につなぎ、上部のデバイス選択で自分の iPhone を選ぶ
4. ▶（Run）を押す
5. 初回だけ iPhone 側で
   - **設定 → プライバシーとセキュリティ → デベロッパモード** をオン（再起動あり）
   - **設定 → 一般 → VPN とデバイス管理** で自分の Apple ID を「信頼」

無料の Apple ID の場合、アプリは 7 日で期限切れになるので、そのつど Mac から ▶ で入れ直します。
有料の Apple Developer Program なら 1 年有効で、TestFlight での配布もできます。

## ファイルの追加・削除

Xcode プロジェクトはスクリプトで生成しています。Swift ファイルなどを増減したら再生成します。

```sh
python3 graphplus-ios/scripts/gen_xcodeproj.py
```

（Xcode 上で直接ファイルを追加しても動きますが、その場合は以後 Xcode で管理してください。）

## 自動ビルド

`.github/workflows/ios-build.yml` が push のたびに macOS 上でシミュレータ向けビルドを行い、
4 つの画面をライト／ダークでスクリーンショットします。
