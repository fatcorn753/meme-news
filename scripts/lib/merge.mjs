// 今回の判定結果を、蓄積データ(data/memes.json)に統合する。
import { HISTORY_DAYS } from './config.mjs';
import { idFor, isNg, today } from './util.mjs';

const MAX_LINKS = 6;

const MAX_EMBEDS = 3;

export function mergeMemes(db, picked, candidates, { now = new Date(), wikiTitles = [], embedsByName = new Map() } = {}) {
  const day = today(now);
  const byId = new Map(db.memes.map((m) => [m.id, m]));
  const wiki = new Set(wikiTitles);
  let added = 0;

  for (const p of picked) {
    if (isNg(`${p.name} ${p.summary} ${p.origin} ${p.usage}`)) continue;
    const evidence = p.evidence.map((i) => candidates[i]).filter(Boolean);
    if (evidence.some((c) => isNg(c.title))) continue;

    const heat = Math.round(evidence.reduce((a, c) => a + c.weight, 0) * 100) / 100;
    const links = evidence
      .map((c) => ({ title: c.title, url: c.url, source: c.sourceLabel }))
      .slice(0, MAX_LINKS);
    if (wiki.has(p.name)) {
      links.push({
        title: p.name,
        url: `https://ja.wikipedia.org/wiki/${encodeURIComponent(p.name)}`,
        source: 'Wikipedia',
      });
    }

    const id = idFor(p.name);
    let m = byId.get(id);
    if (!m) {
      m = {
        id, name: p.name, genre: p.genre, summary: p.summary, origin: p.origin, usage: p.usage,
        firstSeen: day, lastSeen: day, history: [], links: [],
      };
      byId.set(id, m);
      added++;
    }
    // 説明は LLM が書いたものを優先する(ルール判定の空文字で消さない)
    if (p.summary) m.summary = p.summary;
    if (p.origin) m.origin = p.origin;
    if (p.usage) m.usage = p.usage;
    if (p.genre !== 'その他' || !m.genre) m.genre = p.genre;
    m.lastSeen = day;

    const h = m.history.find((x) => x.d === day);
    if (h) h.h = Math.max(h.h, heat);
    else m.history.push({ d: day, h: heat });
    m.history = m.history.slice(-HISTORY_DAYS);

    // 埋め込みは新しく見つかったものを先頭に、重複を除いて最大 3 件まで
    const seenEmbed = new Set();
    m.embeds = [...(embedsByName.get(p.name) ?? []), ...(m.embeds ?? [])]
      .filter((e) => !seenEmbed.has(e.url) && seenEmbed.add(e.url))
      .slice(0, MAX_EMBEDS);

    const seen = new Set(m.links.map((l) => l.url));
    m.links = [...links.filter((l) => !seen.has(l.url)), ...m.links].slice(0, MAX_LINKS * 2);
  }

  const memes = [...byId.values()].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
  return { db: { updatedAt: now.toISOString(), memes }, added };
}
