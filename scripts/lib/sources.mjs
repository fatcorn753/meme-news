// 情報源ごとの取得。どれか 1 つが落ちても全体は止めない(collect が個別に捕まえる)。
import { FETCH_TIMEOUT_MS, USER_AGENT } from './config.mjs';
import { splitItems, tagText, clamp } from './util.mjs';

async function get(url, accept = '*/*') {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res;
}

// 順位から 0〜1 の重みを作る(上位ほど 1 に近い)
const rankWeight = (i, n) => 1 - i / Math.max(n, 1) * 0.8;

const HATENA = [
  { id: 'hatena-fun', label: 'はてブ 面白ネタ', url: 'https://b.hatena.ne.jp/hotentry/fun.rss' },
  { id: 'hatena-ent', label: 'はてブ エンタメ', url: 'https://b.hatena.ne.jp/hotentry/entertainment.rss' },
  { id: 'hatena-all', label: 'はてブ 総合', url: 'https://b.hatena.ne.jp/hotentry/all.rss' },
];

export function parseHatena(xml, src) {
  const items = splitItems(xml);
  return items.map((it, i) => ({
    source: src.id,
    sourceLabel: src.label,
    title: clamp(tagText(it, 'title'), 120),
    url: tagText(it, 'link'),
    weight: rankWeight(i, items.length),
    detail: clamp(tagText(it, 'description'), 120),
  })).filter((x) => x.title && x.url);
}

export function parseTrends(xml) {
  const items = splitItems(xml);
  return items.map((it, i) => {
    const traffic = parseInt(tagText(it, 'ht:approx_traffic').replace(/\D/g, ''), 10) || 0;
    const title = clamp(tagText(it, 'title'), 80);
    return {
      source: 'gtrends',
      sourceLabel: 'Google トレンド',
      title,
      url: `https://www.google.com/search?q=${encodeURIComponent(title)}`,
      weight: Math.min(1, rankWeight(i, items.length) * 0.6 + Math.log10(traffic + 1) / 10),
      detail: traffic ? `検索 ${traffic.toLocaleString('ja-JP')}+` : '',
    };
  }).filter((x) => x.title);
}

export function parseMastodonTags(json, host) {
  return json.map((t, i) => {
    const uses = (t.history ?? []).slice(0, 2).reduce((a, h) => a + Number(h.uses || 0), 0);
    return {
      source: 'mastodon-tags',
      sourceLabel: 'Mastodon タグ',
      title: `#${t.name}`,
      url: t.url ?? `https://${host}/tags/${encodeURIComponent(t.name)}`,
      weight: Math.min(1, rankWeight(i, json.length) * 0.7 + Math.log10(uses + 1) / 10),
      detail: uses ? `直近の投稿 ${uses} 件` : '',
    };
  });
}

export function parseMastodonLinks(json) {
  return json.map((l, i) => ({
    source: 'mastodon-links',
    sourceLabel: 'Mastodon 話題リンク',
    title: clamp(l.title || l.url, 120),
    url: l.url,
    weight: rankWeight(i, json.length),
    detail: clamp(l.description, 120),
  })).filter((x) => x.title && x.url);
}

export const SOURCES = [
  ...HATENA.map((src) => ({
    id: src.id,
    label: src.label,
    run: async () => parseHatena(await (await get(src.url)).text(), src),
  })),
  {
    id: 'gtrends',
    label: 'Google トレンド',
    run: async () => parseTrends(await (await get('https://trends.google.com/trending/rss?geo=JP')).text()),
  },
  {
    id: 'mastodon-tags',
    label: 'Mastodon タグ',
    run: async () => parseMastodonTags(await (await get('https://mstdn.jp/api/v1/trends/tags?limit=20', 'application/json')).json(), 'mstdn.jp'),
  },
  {
    id: 'mastodon-links',
    label: 'Mastodon 話題リンク',
    run: async () => parseMastodonLinks(await (await get('https://mstdn.jp/api/v1/trends/links?limit=20', 'application/json')).json()),
  },
];

// Wikipedia の「インターネット・ミーム」カテゴリ。実在する記事なら詳細ページにリンクする。
export async function fetchWikipediaMemeTitles() {
  const url =
    'https://ja.wikipedia.org/w/api.php?action=query&list=categorymembers&format=json&cmlimit=500&cmnamespace=0&cmtitle=' +
    encodeURIComponent('Category:インターネット・ミーム');
  const json = await (await get(url, 'application/json')).json();
  return (json.query?.categorymembers ?? []).map((m) => m.title);
}
