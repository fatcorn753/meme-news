import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toEmbed, parseMastodonPosts, collectEmbeds, EMBED_HOSTS } from '../scripts/lib/embeds.mjs';
import { mergeMemes } from '../scripts/lib/merge.mjs';

test('toEmbed: YouTube の各 URL 形式', () => {
  for (const u of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10',
    'https://youtu.be/dQw4w9WgXcQ?si=x',
    'https://m.youtube.com/shorts/dQw4w9WgXcQ',
  ]) {
    const e = toEmbed(u);
    assert.equal(e.type, 'youtube', u);
    assert.equal(e.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  }
});

test('toEmbed: ニコニコ・X・Mastodon', () => {
  assert.equal(toEmbed('https://www.nicovideo.jp/watch/sm9').embedUrl, 'https://embed.nicovideo.jp/watch/sm9');
  assert.match(toEmbed('https://twitter.com/user/status/1234567890123').embedUrl, /^https:\/\/platform\.twitter\.com\/embed\/Tweet\.html\?id=1234567890123/);
  assert.equal(toEmbed('https://mstdn.jp/@abc/112233445566').embedUrl, 'https://mstdn.jp/@abc/112233445566/embed');
});

test('toEmbed: 非対応・危険な URL は null', () => {
  for (const u of [
    'http://www.youtube.com/watch?v=dQw4w9WgXcQ', // http
    'https://www.youtube.com/watch?v=short', // ID が不正
    'https://evil.example/@abc/112233445566', // 許可リスト外の Mastodon 風 URL
    'https://example.com/',
    'not a url',
    'javascript:alert(1)',
  ]) assert.equal(toEmbed(u), null, u);
});

test('toEmbed: 返す embedUrl のホストは必ず許可リスト内', () => {
  for (const u of ['https://youtu.be/dQw4w9WgXcQ', 'https://www.nicovideo.jp/watch/sm9', 'https://x.com/a/status/1234567890', 'https://mstdn.jp/@a/1234567']) {
    assert.ok(EMBED_HOSTS.includes(new URL(toEmbed(u).embedUrl).hostname), u);
  }
});

test('parseMastodonPosts: 画像付き・非センシティブ・NG なし・mstdn.jp だけ', () => {
  const post = (o) => ({ url: 'https://mstdn.jp/@a/11111111', content: '<p>おもしろい</p>', media_attachments: [{}], favourites_count: 5, reblogs_count: 0, ...o });
  const out = parseMastodonPosts([
    post({}),
    post({ url: 'https://mstdn.jp/@a/22222222', sensitive: true }),
    post({ url: 'https://mstdn.jp/@a/33333333', media_attachments: [] }),
    post({ url: 'https://misskey.io/notes/abc123' }),
    post({ url: 'https://mstdn.jp/@a/55555555', content: '<p>有名人が逮捕</p>' }),
    post({ url: 'https://mstdn.jp/@a/66666666', spoiler_text: 'CW' }),
  ]);
  assert.deepEqual(out.map((e) => e.url), ['https://mstdn.jp/@a/11111111']);
});

test('collectEmbeds: 証拠の URL と Mastodon タグから集め、重複を除き、取得失敗でも止まらない', async () => {
  const ev = [
    { source: 'hatena-fun', title: 'a', url: 'https://youtu.be/dQw4w9WgXcQ' },
    { source: 'mastodon-tags', title: '#ねた', url: 'https://mstdn.jp/tags/ねた' },
  ];
  const ok = await collectEmbeds(ev, async (tag) => {
    assert.equal(tag, 'ねた');
    return [toEmbed('https://youtu.be/dQw4w9WgXcQ'), toEmbed('https://mstdn.jp/@a/11111111')];
  });
  assert.deepEqual(ok.map((e) => e.type), ['youtube', 'mastodon']);
  const failed = await collectEmbeds(ev, async () => { throw new Error('boom'); });
  assert.equal(failed.length, 1);
});

test('mergeMemes: 埋め込みは新しい順・重複なし・最大 3 件', () => {
  const cands = [{ source: 's', sourceLabel: 'S', title: 't', url: 'https://x.example/1', weight: 1, detail: '' }];
  const picked = [{ name: 'ねた', genre: 'その他', summary: '', origin: '', usage: '', evidence: [0] }];
  const e = (id) => toEmbed(`https://mstdn.jp/@a/${id}`);
  let { db } = mergeMemes({ updatedAt: null, memes: [] }, picked, cands, { embedsByName: new Map([['ねた', [e(11111111), e(22222222)]]]) });
  ({ db } = mergeMemes(db, picked, cands, { embedsByName: new Map([['ねた', [e(33333333), e(11111111), e(44444444)]]]) }));
  assert.deepEqual(db.memes[0].embeds.map((x) => x.url.split('/').pop()), ['33333333', '11111111', '44444444']);
});
