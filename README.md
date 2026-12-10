# MineMOD HUB (GitHub port)

**v0.1-beta** — Muse Space版「MineMOD HUB」のコア機能だけを移植した、静的ファイル版です。

Minecraft の MOD が、選択した Minecraft バージョン＋ローダーに対応しているかどうかを [Modrinth API](https://api.modrinth.com/v2) でチェックします。

## 機能（コアのみ）

- デフォルトプリセット「Legendary」（Sodium / Fabric API / Fabric Language Kotlin / Iris / YetAnotherConfigLib / Zoomify / Cloth Config / MaLiLib / MiniHUD / Advancements Reloaded）
- Minecraft バージョン（リリースのみ）とローダー（Fabric / Quilt / NeoForge / Forge）を選んで一括チェック
  - 各 MOD の対応可否、最新対応バージョン、リリース種別（release / beta / alpha）を表示
- **前提MODの紐づけ**: 対応バージョンの依存関係を読み、「前提: ○○」を表示
  - 前提MODがリストに無い場合は「前提MOD不足」の警告
  - 前提MODが未対応の場合は「まだ使えません」と表示
- MOD の追加（Modrinth スラッグ直接入力、または名前で検索）と削除
- MOD リストと選択中のバージョン／ローダーはブラウザの localStorage に保存

Space版にあるおすすめ機能・一括ダウンロード・毎日の自動チェック等は、この移植版には含みません。

## 動かし方

ビルド不要の素の HTML / CSS / JS です。

- ローカル: `index.html` をブラウザで開く（Modrinth API への通信が必要です）
- GitHub Pages: このリポジトリをそのまま Pages で公開すれば動作します

## 注意

- ベータ版（0.1）です。Modrinth API の仕様変更で動かなくなることがあります。
- データは各ブラウザの localStorage にのみ保存され、端末間では共有されません。
