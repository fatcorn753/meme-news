import memesDb from '../../data/memes.json';
import status from '../../data/status.json';

// ジャンル定義は収集側と共通(scripts/lib/config.mjs が唯一の定義)
import { GENRES } from '../../scripts/lib/config.mjs';
export { GENRES };
export const genreByName = (name) => GENRES.find((g) => g.name === name) ?? GENRES[GENRES.length - 1];

export const memes = memesDb.memes;
export { status };
export const updatedAt = memesDb.updatedAt;

// 基準日は「蓄積データの最新の登場日」。ビルドした日ではなく、データで決めるので再現できる。
export const latestDay = memes.reduce((a, m) => (m.lastSeen > a ? m.lastSeen : a), '');

const dayOffset = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function heatOn(m, day) {
  return m.history.find((h) => h.d === day)?.h ?? 0;
}

// 直近 7 日(古い→新しい)の刻み。濃さは 0〜3
export function ticks(m, days = 7) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayOffset(latestDay, -i);
    const h = heatOn(m, day);
    out.push({ day, level: h >= 1.5 ? 3 : h >= 0.8 ? 2 : h > 0 ? 1 : 0, today: i === 0 });
  }
  return out;
}

const score = (m) => heatOn(m, latestDay) + 0.5 * heatOn(m, dayOffset(latestDay, -1));

export const trending = [...memes]
  .filter((m) => m.lastSeen >= dayOffset(latestDay, -2))
  .sort((a, b) => score(b) - score(a));

export const newcomers = memes
  .filter((m) => m.firstSeen >= dayOffset(latestDay, -6))
  .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || score(b) - score(a));

export const byGenre = (name) => [...memes].filter((m) => m.genre === name).sort((a, b) => score(b) - score(a));

export const fmtDateTime = (iso) =>
  iso
    ? new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
    : '未更新';

export function modeLabel(mode) {
  if (mode?.startsWith('llm:')) return `AI 判定(${mode.slice(4)})`;
  if (mode === 'rules') return '簡易判定(AI 未使用)';
  return '未更新';
}
