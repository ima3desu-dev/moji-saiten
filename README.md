# もじ さいてん

小学生・中学生向けの、字の練習を採点するWebアプリです。

1. アプリから練習用紙(A4)を印刷する
2. 用紙に鉛筆で書く
3. スマホやタブレットで撮影する
4. 1文字ずつの点数・合計点・ひとことアドバイスが出る

採点は**端末の中だけ**で行います。写真を外部に送ることはありません。一度開けば、オフラインでも使えます。

## 使い方のポイント

- 1台を兄弟で使えます。アプリを開くと「だれが れんしゅうする?」で子どもを選びます。記録や「前回より +○点」は子どもごとに分かれます。
- 印刷は「実際のサイズ(100%)」がおすすめです。白黒印刷でも大丈夫です。
- 撮影するときは、用紙の四隅の ■ がすべて写るようにします。

## 開発

```bash
npm install
npm run dev        # 開発サーバー(OpenCV.js を public/opencv/ にコピーしてから起動)
npm test           # 単体テスト(Vitest、合成した「撮影写真」を使う)
npm run e2e        # ビルドして画面のテスト(Playwright)
npm run build      # dist/ に静的ファイルを出力(どの静的ホスティングにも置ける)
```

補助スクリプト:

- `python3 scripts/build-font.py` で、お手本フォント(Klee One)のサブセットを作り直します。練習する文字を増やしたときに使います(`pip install fonttools brotli` が必要)。
- `npx tsx e2e/make-fixture.mts` で、画面テスト用の写真を作り直します。
- `npx tsx scripts/make-icons.mts` で、アイコンのPNGを作り直します。
- `npm run sheets` で、印刷用の PDF(`public/sheets/`)を作り直します。用紙のレイアウトや練習セットを変えたら必ず実行してコミットしてください(古いままだとテストが失敗します)。

## 公開(GitHub Pages)

`master` に取り込まれるたびに、`.github/workflows/deploy-pages.yml` がテストとビルドをして、GitHub Pages に公開します。

最初に1回だけ、リポジトリの「Settings」→「Pages」の「Source」で「GitHub Actions」を選んでください(無料プランでは、リポジトリが Public である必要があります)。公開先は `https://<ユーザー名>.github.io/moji-saiten/` です。

## 公開(Cloudflare Pages を使う場合)

GitHub のリポジトリを Private のままで公開できます。

| 設定 | 値 |
|---|---|
| Framework preset | None |
| Build command | `npm run build` |
| Build output directory | `dist` |
| 環境変数 | `NODE_VERSION` = `22` |

`master` に push するたびに、自動で公開し直されます。カメラで直接撮れるのは、この普通のWebサイト版です(claude.ai のページ版ではカメラを起動できません)。

## しくみ

| 場所 | 役割 |
|---|---|
| `src/data/sets.ts` | 練習セット(ひらがな6セット、1年の漢字10セット)。文字を足すときはここに追加し、フォントを作り直す |
| `src/sheet/` | 用紙のレイアウト(唯一の定義)、用紙ID、印刷用SVG |
| `src/reader/` | 写真から用紙を探して補正し(OpenCV.js)、用紙IDを読み、マスを切り出す |
| `src/scoring/` | 採点(形50点+大きさ・位置25点+バランス25点)、アドバイス、集計 |
| `src/scoring/config.ts` | 点数の換算式としきい値。点数の感覚を調整するときはここだけを直す |
| `src/store/` | 子どもの登録と記録(ブラウザのストレージ。使えない環境ではメモリで動く) |
| `src/ui/` | 画面 |

### 点数の調整について

今の採点基準は、合成したテスト画像で調整しています。実際の子どもの字の写真が手に入ったら、それを使って `src/scoring/config.ts` を調整し直してください。

### AI講評を足すときは

採点は `Scorer` インターフェース(`src/scoring/types.ts`)で差し替えられます。AI講評(例: Claude API)を足すときは、次のようにします。

- 新しい `Scorer` を実装するか、画像比較の結果に講評を足す処理として実装します。
- APIキーはアプリに入れず、中継サーバーに置きます。
- 写真が外部に送られることになるので、保護者が設定でオンにする形にします。

## ライセンス

お手本フォント **Klee One**(Fontworks)は SIL Open Font License 1.1 で配布されています。全文は `public/fonts/OFL.txt` にあります。
