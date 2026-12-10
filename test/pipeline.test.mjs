import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeKey, idFor, isNg, tagText, today } from '../scripts/lib/util.mjs';
import { parseHatena, parseTrends, parseMastodonTags } from '../scripts/lib/sources.mjs';
import { parseLlmOutput, buildPrompt } from '../scripts/lib/llm.mjs';
import { classifyByRules } from '../scripts/lib/rules.mjs';
import { mergeMemes } from '../scripts/lib/merge.mjs';

const cand = (title, extra = {}) => ({
  source: 'hatena-fun', sourceLabel: 'はてブ 面白ネタ', title, url: `https://example.com/${encodeURIComponent(title)}`, weight: 0.9, detail: '', ...extra,
});

test('normalizeKey: 全半角・記号・大小文字の差を同一視する', () => {
  assert.equal(normalizeKey('ＡＢＣ　構文!'), normalizeKey('abc構文'));
  assert.equal(idFor('○○構文'), idFor('○○ 構文'));
  assert.notEqual(idFor('甲'), idFor('乙'));
});

test('isNg: 事件・訃報などを除外する', () => {
  assert.ok(isNg('有名人が逮捕'));
  assert.ok(isNg('訃報が流れる'));
  assert.ok(!isNg('猫ミームが流行'));
});

test('parseHatena: RSS から題名とリンクを取る(実体参照・CDATA 対応)', () => {
  const xml = `<rdf:RDF><item rdf:about="x"><title>&#x732B;ミーム &amp; 犬</title><link>https://a.example/1</link><description><![CDATA[説明文]]></description></item></rdf:RDF>`;
  const r = parseHatena(xml, { id: 'hatena-fun', label: 'はてブ 面白ネタ' });
  assert.equal(r.length, 1);
  assert.equal(r[0].title, '猫ミーム & 犬');
  assert.equal(r[0].detail, '説明文');
});

test('parseTrends: 検索数を重みと詳細に反映する', () => {
  const xml = `<rss><channel><item><title>テスト語</title><ht:approx_traffic>2000+</ht:approx_traffic></item></channel></rss>`;
  const r = parseTrends(xml);
  assert.equal(r[0].title, 'テスト語');
  assert.match(r[0].detail, /2,000\+/);
  assert.ok(r[0].weight > 0 && r[0].weight <= 1);
});

test('parseMastodonTags: 直近 2 日の投稿数を数える', () => {
  const r = parseMastodonTags([{ name: 'ねた', url: 'https://m/tags/ねた', history: [{ uses: '10' }, { uses: '5' }, { uses: '999' }] }], 'm');
  assert.equal(r[0].detail, '直近の投稿 15 件');
});

test('parseLlmOutput: 根拠なし・unsafe・範囲外の番号を捨てる', () => {
  const cands = [cand('a'), cand('b')];
  const text = '```json\n' + JSON.stringify({ memes: [
    { name: '正常', genre: '言葉・スラング', summary: 's', evidence: [0, 5], safe: true },
    { name: '根拠なし', genre: 'その他', evidence: [], safe: true },
    { name: '危険', genre: 'その他', evidence: [1], safe: false },
    { name: '不明ジャンル', genre: 'でたらめ', evidence: [1], safe: true },
  ] }) + '\n```';
  const out = parseLlmOutput(text, cands);
  assert.deepEqual(out.map((m) => m.name), ['正常', '不明ジャンル']);
  assert.deepEqual(out[0].evidence, [0]);
  assert.equal(out[1].genre, 'その他');
});

test('parseLlmOutput: JSON でなければ例外(呼び出し側がルール判定へ切り替える)', () => {
  assert.throws(() => parseLlmOutput('OK', [cand('a')]));
});

test('buildPrompt: 候補に番号が付く', () => {
  assert.match(buildPrompt([cand('甲'), cand('乙')]), /\n1\t\[はてブ 面白ネタ\]\t乙/);
});

test('classifyByRules: ミーム語を含む題名だけ拾う', () => {
  const out = classifyByRules([cand('新しいミームが話題'), cand('株価が上昇')]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].evidence, [0]);
});

test('mergeMemes: 新規追加・再登場・NG 除外・説明の保持', () => {
  const now = new Date('2026-12-10T03:00:00Z');
  const cands = [cand('猫ミーム'), cand('犯人が逮捕')];
  let { db, added } = mergeMemes({ updatedAt: null, memes: [] }, [
    { name: '猫ミーム', genre: '画像・コラ', summary: '猫の画像', origin: '', usage: '', evidence: [0] },
    { name: '不穏', genre: 'その他', summary: '', origin: '', usage: '', evidence: [1] },
  ], cands, { now });
  assert.equal(added, 1);
  assert.equal(db.memes.length, 1);
  assert.equal(db.memes[0].lastSeen, today(now));

  // 翌日に説明なし(ルール判定)で再登場しても、説明は消えない
  const next = new Date('2026-12-11T03:00:00Z');
  const r2 = mergeMemes(db, [
    { name: '猫ミーム', genre: 'その他', summary: '', origin: '', usage: '', evidence: [0] },
  ], cands, { now: next });
  assert.equal(r2.added, 0);
  assert.equal(r2.db.memes[0].summary, '猫の画像');
  assert.equal(r2.db.memes[0].genre, '画像・コラ');
  assert.equal(r2.db.memes[0].history.length, 2);
});

test('tagText: 名前空間付きタグ', () => {
  assert.equal(tagText('<ht:approx_traffic>1000+</ht:approx_traffic>', 'ht:approx_traffic'), '1000+');
});
