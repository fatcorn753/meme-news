import { createHash } from 'node:crypto';
import { NG_WORDS } from './config.mjs';

export function decodeEntities(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

// <tag>…</tag> の中身を 1 つ取り出す(名前空間付きタグも可)
export function tagText(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? decodeEntities(m[1]).trim() : '';
}

export function splitItems(xml) {
  return xml.match(/<item[\s>][\s\S]*?<\/item>/g) ?? [];
}

// 同じ話題を同じ ID に寄せるためのキー(全半角・大小文字・記号・空白の差を無視)
export function normalizeKey(name) {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

export function idFor(name) {
  return createHash('sha1').update(normalizeKey(name)).digest('hex').slice(0, 10);
}

export function isNg(text) {
  return NG_WORDS.test(text.normalize('NFKC'));
}

export function today(now = new Date()) {
  // 日本時間の日付
  return new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function clamp(s, n) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
