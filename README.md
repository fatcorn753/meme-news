# ミームずかん

日本のネットミームを毎日自動でまとめる静的サイト。

## 使い方

```bash
npm install
npm run update   # 収集と判定(data/ を更新)
npm run dev      # http://localhost:4321
npm run build    # dist/ に出力
npm test
```

## 仕組み

1. `scripts/lib/sources.mjs`: はてブ・Google トレンド・Mastodon・Wikipedia から候補を集める
2. `scripts/lib/config.mjs`: 除外語(`NG_WORDS`)・ジャンル・件数の上限
3. `scripts/lib/llm.mjs`: LLM で判定・ジャンル付け・要約。失敗したら `rules.mjs` のルール判定へ
4. `scripts/lib/embeds.mjs`: YouTube・ニコニコ・X・mstdn.jp の公式埋め込みを判定して集める(許可リスト方式。押すまで読み込まない)
5. `scripts/lib/merge.mjs`: `data/memes.json` に統合(熱量の履歴を 30 日残す)
6. `.github/workflows/site.yml`: 毎日 06:00(JST)に 1〜5 を実行し、サイトを公開する

## 公開の手順(GitHub Pages)

1. GitHub にリポジトリを作って push する
2. Settings → Pages → Source を「GitHub Actions」にする
3. (任意)Settings → Secrets に `GEMINI_API_KEY` を登録する。無ければ GitHub Models、それも無ければルール判定になる
4. Actions の「更新と公開」を手動で 1 回実行する

## 環境変数

| 名前 | 用途 |
|---|---|
| `GEMINI_API_KEY` | Gemini 無料枠。モデルは `GEMINI_MODEL`(既定 `gemini-2.5-flash`) |
| `GITHUB_TOKEN` / `MODELS_TOKEN` | GitHub Models。モデルは `GITHUB_MODEL`(既定 `openai/gpt-4.1-mini`) |
| `SITE_URL` / `BASE_PATH` | 公開先の URL とパス(Actions が自動で設定) |
