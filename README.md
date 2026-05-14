# Teams Caption Collector

Microsoft Teams ブラウザ版のキャプション（字幕）を、重複排除しながら収集する Chrome 拡張機能です。
## 特徴

- 会議中のキャプションを自動で検出して `chrome.storage.local` に保存
- 最後の1件はストリーミング認識中として扱い、3秒間テキスト変化が無ければ確定扱いで記録
- 300ms デバウンスで MutationObserver の連打を抑制
- ページをリロードしてもログが残る
- JSON (`[{time, author, text}, ...]`) とテキスト (`HH:MM:SS author: text`) の両形式でエクスポート可能

## インストール

1. このリポジトリを任意の場所に clone または展開する
2. Chrome / Edge で `chrome://extensions/` （Edge は `edge://extensions/`）を開く
3. 「デベロッパーモード」を ON にする
4. 「パッケージ化されていない拡張機能を読み込む」をクリックし、このディレクトリを選択する

## 使い方

1. Teams ブラウザ版（`https://teams.microsoft.com/` もしくは `https://teams.live.com/`）で会議に参加
2. 会議画面右上のメニューから「ライブ キャプションをオンにする」を選択
3. 拡張のアイコンをクリックしてポップアップを開き、「開始」を押す
4. 発言が自動でログに溜まっていく（ポップアップに件数と最新の発言が表示される）
5. 会議後に「JSON で保存」または「テキストで保存」を押してダウンロード

再度会議をするときも、前回のログは保持されます。不要になったら「ログ削除」で消してください。

## 動作環境

- Microsoft Teams ブラウザ版（2026-04 時点の DOM 構造）
- Chrome / Edge などの Chromium 系ブラウザ（Manifest V3 対応）

## DOM が変わって動作しなくなったら

Teams の UI 変更によりセレクタが変わった場合は、`content.js` 先頭の `SELECTORS` を修正してください。

```js
const SELECTORS = {
  wrapper: '[data-tid="closed-caption-renderer-wrapper"]',
  item: '.fui-ChatMessageCompact__body',
  author: '[data-tid="author"]',
  text: '[data-tid="closed-caption-text"]'
};
```

## ファイル構成

| ファイル | 役割 |
| --- | --- |
| `manifest.json` | Manifest V3 の設定 |
| `content.js` | Teams ページに注入されるキャプション検出ロジック |
| `background.js` | `chrome.storage.local` 管理・popup ↔ content 中継 |
| `popup.html` / `popup.js` / `popup.css` | 操作 UI |
| `icons/` | ツールバー用アイコン（プレースホルダー） |

## 注意事項

- 社内ポリシーや会議参加者の同意に従って利用してください。会話ログは個人情報を含む可能性があります
- 音声認識の精度は Teams のキャプション機能そのものの精度に依存します
