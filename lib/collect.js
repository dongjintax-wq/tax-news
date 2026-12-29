import { parseFeed } from './news.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const request = (url) => fetch(url, {
  headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TaxNewsReader/1.0)' },
  signal: AbortSignal.timeout(12000),
});

// 구글뉴스는 동시에 여러 번 요청하면 429로 거절하므로 간격을 두고, 거절되면 한 번만 재시도합니다.
async function fetchSource(s, i) {
  if (s.url.includes('news.google.com')) await sleep(i * 400);
  let res = await request(s.url);
  if (res.status === 429) {
    await sleep(3000);
    res = await request(s.url);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  const charset = head.match(/encoding=["']([\w-]+)["']/i)?.[1] ?? 'utf-8'; // 조세일보 등 EUC-KR 대응
  const xml = new TextDecoder(charset).decode(bytes);
  if (!/<(rss|feed)[\s>]/.test(xml)) throw new Error('RSS 형식이 아님');
  return parseFeed(xml, s.name);
}

export async function collect(sources) {
  const results = await Promise.allSettled(sources.map(fetchSource));
  const failed = [];
  const incoming = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') incoming.push(...r.value);
    else {
      failed.push(sources[i].name);
      console.warn(`수집 실패 - ${sources[i].name}: ${r.reason.message}`);
    }
  });
  return { incoming, failed, allFailed: failed.length === sources.length };
}
