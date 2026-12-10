// 収集元・ジャンル・除外語の設定。ここだけ直せば挙動を変えられる。

export const GENRES = [
  { slug: 'image', name: '画像・コラ' },
  { slug: 'video', name: '動画・ショート' },
  { slug: 'sound', name: '音ネタ・曲' },
  { slug: 'words', name: '言葉・スラング' },
  { slug: 'game-anime', name: 'ゲーム・アニメ' },
  { slug: 'topical', name: '時事ネタ' },
  { slug: 'format', name: '投稿の型・チャレンジ' },
  { slug: 'other', name: 'その他' },
];

export const GENRE_NAMES = GENRES.map((g) => g.name);

// ミームらしい話題を拾うルール判定用(LLM が使えないときの代替)
export const MEME_WORDS =
  /ミーム|元ネタ|ネタ|流行|バズ|チャレンジ|構文|あるある|界隈|コラ|大喜利|爆誕|ブーム|#.+ならでは/;

// 公開しない話題。タイトルと LLM の出力の両方に適用する。
export const NG_WORDS =
  /死亡|死去|殺|自殺|事件|逮捕|容疑|事故|被害者|遺体|虐待|差別|ヘイト|人種|障害者|障がい者|レイプ|性的|エロ|アダルト|R-?18|裁判|不倫|炎上|訃報/;

export const HISTORY_DAYS = 30; // 熱量の履歴を残す日数
export const MAX_CANDIDATES = 120; // LLM に渡す候補の最大件数
export const MAX_MEMES_PER_RUN = 30; // 1 回の更新で採用する最大件数
export const FETCH_TIMEOUT_MS = 15000;
export const USER_AGENT = 'meme-news-bot/0.1 (+personal static site)';
