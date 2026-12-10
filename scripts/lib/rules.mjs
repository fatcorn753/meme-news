// LLM が使えないときの代替。精度は落ちるが、止まらずに更新する。
import { MEME_WORDS, MAX_MEMES_PER_RUN } from './config.mjs';

function guessGenre(c) {
  const t = c.title;
  if (/動画|ショート|TikTok|YouTube|ダンス/i.test(t)) return '動画・ショート';
  if (/曲|音|BGM|歌|ボイス|サウンド/.test(t)) return '音ネタ・曲';
  if (/ゲーム|アニメ|ポケモン|マイクラ|原神|ガチャ/.test(t)) return 'ゲーム・アニメ';
  if (/構文|語録|流行語|言い回し|スラング/.test(t)) return '言葉・スラング';
  if (/画像|イラスト|コラ|写真|絵/.test(t)) return '画像・コラ';
  if (/チャレンジ|#/.test(t)) return '投稿の型・チャレンジ';
  return 'その他';
}

export function classifyByRules(candidates) {
  const picked = [];
  candidates.forEach((c, i) => {
    // Mastodon のタグは、それ自体が「いま広まっている話題」なので上位だけ採る
    // 日本語を含むタグだけ(海外の定番タグは日本のミームとして紹介しにくい)
    const isHotTag = c.source === 'mastodon-tags' && c.weight > 0.5 && /[぀-ヿ一-鿿]/.test(c.title);
    const isMemeWord = c.source !== 'gtrends' && MEME_WORDS.test(c.title);
    if (!isHotTag && !isMemeWord) return;
    picked.push({
      name: c.title.replace(/^#/, '').slice(0, 40),
      genre: guessGenre(c),
      summary: '',
      origin: '',
      usage: '',
      evidence: [i],
    });
  });
  return picked.slice(0, MAX_MEMES_PER_RUN);
}
