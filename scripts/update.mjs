// 毎日の更新: 収集 → NG 除外 → LLM(無ければルール)で判定 → data/ に保存。
import { readFile, writeFile } from 'node:fs/promises';
import { SOURCES, fetchWikipediaMemeTitles } from './lib/sources.mjs';
import { classify } from './lib/llm.mjs';
import { classifyByRules } from './lib/rules.mjs';
import { mergeMemes } from './lib/merge.mjs';
import { collectEmbeds } from './lib/embeds.mjs';
import { MAX_CANDIDATES } from './lib/config.mjs';
import { isNg } from './lib/util.mjs';

const MEMES_PATH = new URL('../data/memes.json', import.meta.url);
const STATUS_PATH = new URL('../data/status.json', import.meta.url);

const db = JSON.parse(await readFile(MEMES_PATH, 'utf8'));

// 1. 収集(情報源ごとに失敗を隔離する)
const sourceStatus = [];
let candidates = [];
for (const s of SOURCES) {
  try {
    const items = await s.run();
    candidates.push(...items);
    sourceStatus.push({ id: s.id, label: s.label, ok: true, count: items.length });
  } catch (e) {
    sourceStatus.push({ id: s.id, label: s.label, ok: false, count: 0, error: e.message });
  }
}
let wikiTitles = [];
try { wikiTitles = await fetchWikipediaMemeTitles(); } catch { /* リンクが付かないだけ */ }

// 2. NG 除外と絞り込み(重みの高い順)
candidates = candidates
  .filter((c) => !isNg(c.title))
  .sort((a, b) => b.weight - a.weight)
  .slice(0, MAX_CANDIDATES);

// 3. 判定
let mode = 'none';
let picked = [];
const errors = [];
if (candidates.length > 0) {
  const r = await classify(candidates);
  errors.push(...r.errors);
  if (r.memes) {
    picked = r.memes;
    mode = `llm:${r.provider}`;
  } else {
    picked = classifyByRules(candidates);
    mode = 'rules';
  }
}

// 4. 統合して保存。収集が全滅した日は既存データを触らない。
if (candidates.length === 0) {
  console.error('候補が 0 件のため更新しません');
  await writeFile(STATUS_PATH, JSON.stringify({ ...JSON.parse(await readFile(STATUS_PATH, 'utf8')), checkedAt: new Date().toISOString(), sources: sourceStatus, errors }, null, 2) + '\n');
  process.exit(1);
}
// 判定が通ったものだけ、埋め込みを集める(NG のものに通信しない)
const embedsByName = new Map();
for (const p of picked) {
  if (isNg(`${p.name} ${p.summary}`)) continue;
  embedsByName.set(p.name, await collectEmbeds(p.evidence.map((i) => candidates[i]).filter(Boolean)));
}
const merged = mergeMemes(db, picked, candidates, { wikiTitles, embedsByName });
await writeFile(MEMES_PATH, JSON.stringify(merged.db, null, 2) + '\n');
await writeFile(
  STATUS_PATH,
  JSON.stringify(
    { updatedAt: merged.db.updatedAt, mode, sources: sourceStatus, errors, added: merged.added, total: merged.db.memes.length },
    null,
    2,
  ) + '\n',
);
console.log(`mode=${mode} candidates=${candidates.length} picked=${picked.length} added=${merged.added} total=${merged.db.memes.length}`);
for (const s of sourceStatus) console.log(`  ${s.ok ? 'ok ' : 'NG '} ${s.id} ${s.count}${s.error ? ' ' + s.error : ''}`);
for (const e of errors) console.log(`  llm-error ${e}`);
