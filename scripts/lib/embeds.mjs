// 公式の埋め込み(iframe)だけを扱う。画像や動画そのものは転載・直リンクしない。
import { FETCH_TIMEOUT_MS, USER_AGENT } from './config.mjs';
import { isNg } from './util.mjs';

export const MAX_EMBEDS = 3;

// 埋め込みを許す Mastodon サーバー。/embed が枠付き表示を許すことを実機で確かめた mstdn.jp だけにする。
// (他のサーバーは未確認。Misskey は埋め込みが 404 / X-Frame-Options: SAMEORIGIN で使えない)
export const MASTODON_HOSTS = ['mstdn.jp'];

// サイト側でも iframe の読み込み先をこの許可リストで再検査する
export const EMBED_HOSTS = [
  'www.youtube-nocookie.com',
  'embed.nicovideo.jp',
  'platform.twitter.com',
  ...MASTODON_HOSTS,
];

const YT_ID = /^[\w-]{11}$/;

// URL が公式埋め込みに対応していれば {type, url, embedUrl, label} を返す。非対応は null。
export function toEmbed(rawUrl) {
  let u;
  try { u = new URL(rawUrl); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^www\.|^m\./, '');
  const path = u.pathname;

  // YouTube
  let yt = null;
  if (host === 'youtube.com') {
    if (path === '/watch') yt = u.searchParams.get('v');
    else yt = path.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1] ?? null;
  } else if (host === 'youtu.be') {
    yt = path.slice(1, 12);
  }
  if (yt && YT_ID.test(yt)) {
    return { type: 'youtube', url: `https://www.youtube.com/watch?v=${yt}`, embedUrl: `https://www.youtube-nocookie.com/embed/${yt}`, label: 'YouTube の動画' };
  }

  // ニコニコ動画
  if (host === 'nicovideo.jp') {
    const id = path.match(/^\/watch\/((?:sm|nm|so)\d+)/)?.[1];
    if (id) return { type: 'niconico', url: `https://www.nicovideo.jp/watch/${id}`, embedUrl: `https://embed.nicovideo.jp/watch/${id}`, label: 'ニコニコ動画' };
  }

  // X(旧 Twitter)
  if (host === 'x.com' || host === 'twitter.com') {
    const id = path.match(/^\/\w+\/status\/(\d{5,25})/)?.[1];
    if (id) return { type: 'x', url: `https://x.com/i/status/${id}`, embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`, label: 'X の投稿' };
  }

  // Mastodon の投稿
  if (MASTODON_HOSTS.includes(host)) {
    const m = path.match(/^\/@[\w.]+\/(\d{5,25})$/);
    if (m) return { type: 'mastodon', url: `https://${host}${path}`, embedUrl: `https://${host}${path}/embed`, label: 'Mastodon の投稿' };
  }
  return null;
}

// Mastodon のタグ別タイムラインから、画像・動画付きの投稿を拾う(センシティブ・NG は除く)。
// 他サーバーから連合した投稿は反応数が 0 になるので、反応数では絞らない。
export function parseMastodonPosts(json) {
  return json
    .filter((s) => s && !s.sensitive && !s.spoiler_text && s.media_attachments?.length > 0)
    .filter((s) => !isNg(String(s.content ?? '').replace(/<[^>]+>/g, '')))
    .sort((a, b) => (b.favourites_count + b.reblogs_count) - (a.favourites_count + a.reblogs_count))
    .map((s) => toEmbed(s.url))
    .filter(Boolean);
}

export async function fetchMastodonTagPosts(tag, host = 'mstdn.jp') {
  const res = await fetch(`https://${host}/api/v1/timelines/tag/${encodeURIComponent(tag)}?local=true&limit=40`, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseMastodonPosts(await res.json());
}

// 1 つのミームに付ける埋め込みを集める。fetchPosts は差し替えられる(テスト用)。
export async function collectEmbeds(evidence, fetchPosts = fetchMastodonTagPosts) {
  const found = [];
  for (const c of evidence) {
    const e = toEmbed(c.url);
    if (e) found.push(e);
  }
  for (const c of evidence) {
    if (c.source !== 'mastodon-tags' || found.length >= MAX_EMBEDS) continue;
    try {
      found.push(...(await fetchPosts(c.title.replace(/^#/, ''))));
    } catch { /* 埋め込みが付かないだけ。更新は止めない */ }
  }
  const seen = new Set();
  return found.filter((e) => !seen.has(e.url) && seen.add(e.url)).slice(0, MAX_EMBEDS);
}
