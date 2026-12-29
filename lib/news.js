import { createHash } from 'node:crypto';
import { TAX_WORDS, CATEGORIES, OTHER, KEEP_DAYS } from './config.js';

const DAY = 86400000;
const ALIASES = { 'Daily NTN': '국세신문' }; // 구글뉴스 표기 → 언론사 이름
const viaGoogle = (link) => link.startsWith('https://news.google.com/');
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };

export function decode(s) {
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e) => {
    if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? all;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}

function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  if (!m) return '';
  const cdata = m[1].match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  return (cdata ? cdata[1] : decode(m[1])).trim();
}

const plain = (s) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// 국내 언론사 RSS는 시간대 표기가 없는 한국시간을 씁니다.
export function parseDate(s) {
  const m = s.match(/^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d(?::\d\d)?)$/);
  return Date.parse(m ? `${m[1]}T${m[2]}+09:00` : s);
}

const normalize = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function parseFeed(xml, sourceName, now = Date.now()) {
  const out = [];
  for (const [item] of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)) {
    const publisher = plain(tag(item, 'source'));
    let title = plain(tag(item, 'title'));
    if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -publisher.length - 3).trim();
    const link = tag(item, 'link');
    const time = parseDate(tag(item, 'pubDate') || tag(item, 'dc:date'));
    if (!title || !/^https?:\/\//.test(link) || !Number.isFinite(time)) continue;
    // 구글뉴스의 description은 제목 반복이라 버립니다.
    // 조세일보는 요약을 태그 없이 CDATA로만 넣습니다.
    const bare = item.match(/<\/category>\s*<!\[CDATA\[([\s\S]*?)\]\]>/)?.[1] ?? '';
    const summary = publisher ? '' : plain(tag(item, 'description') || bare).slice(0, 220);
    const source = ALIASES[publisher] ?? (publisher || sourceName);
    out.push({
      id: createHash('sha1').update(`${source}|${normalize(title)}`).digest('hex').slice(0, 16),
      title, link, source, summary, time: Math.min(time, now),
    });
  }
  return out;
}

// "(조세금융신문=홍길동 기자)" 같은 머리말의 신문 이름은 세무 단어로 치지 않습니다.
const withoutByline = (s) => s.replace(/^\s*[([][^)\]]*(?:신문|일보|기자)[^)\]]*[)\]]/, '');
export const isTaxNews = (a) => TAX_WORDS.test(a.title) || TAX_WORDS.test(withoutByline(a.summary).slice(0, 100));

export const categorize = (a) =>
  (CATEGORIES.find((c) => c.match.test(a.title)) ?? OTHER).id;

export function merge(old, incoming, now = Date.now()) {
  const map = new Map(old.filter((a) => !a.summary || isTaxNews(a)).map((a) => [a.id, a]));
  for (const a of incoming) {
    if (!isTaxNews(a)) continue;
    const prev = map.get(a.id);
    map.set(a.id, {
      ...a,
      link: prev && viaGoogle(a.link) ? prev.link : a.link, // 언론사 원문 링크 우선
      summary: a.summary || prev?.summary || '',
      firstSeen: prev?.firstSeen ?? now,
    });
  }
  return [...map.values()].filter((a) => now - a.time < KEEP_DAYS * DAY).sort((a, b) => b.time - a.time);
}

function bigrams(title) {
  const t = normalize(title.replace(/\[[^\]]*\]/g, '') || title); // [속보], [단독] 같은 머리말 제외
  const set = new Set();
  for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
  return set;
}

function similarity(a, b) {
  let hit = 0;
  for (const g of a) if (b.has(g)) hit++;
  return (2 * hit) / (a.size + b.size || 1);
}

// 같은 사건을 다룬 기사를 하나로 묶습니다. 요약이 있는 기사를 대표로 씁니다.
export function group(articles) {
  const groups = [];
  for (const a of articles) {
    const grams = bigrams(a.title);
    const g = groups.find((x) => Math.abs(x.time - a.time) < 2 * DAY && x.grams.some((y) => similarity(y, grams) >= 0.5));
    if (g) { g.items.push(a); g.grams.push(grams); }
    else groups.push({ grams: [grams], time: a.time, items: [a] });
  }
  return groups.map(({ items }) => {
    const lead = items.find((a) => a.summary) ?? items[0];
    return {
      ...lead,
      category: categorize(lead),
      related: items.filter((a) => a !== lead).map(({ id, title, link, source, time }) => ({ id, title, link, source, time })),
    };
  }).sort((a, b) => b.time - a.time);
}
