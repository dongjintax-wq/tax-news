import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, parseDate, merge, group, categorize, isTaxNews } from '../lib/news.js';

const NOW = Date.parse('2026-12-29T18:00:00+09:00');
const art = (id, title, o = {}) => ({ id, title, link: 'https://a.kr', source: 's', summary: '', time: NOW - 1000, ...o });

test('시간대 없는 날짜는 한국시간으로 읽는다', () => {
  assert.equal(parseDate('2026-12-29 15:00:00'), Date.parse('2026-12-29T06:00:00Z'));
});

test('RSS 해석: 엔티티, CDATA, 언론사 꼬리표, 위험한 링크', () => {
  const xml = `<rss><item><title>&quot;세금&quot; 기사 - 조세일보</title><link>https://x.kr/?a=1&amp;b=2</link><source url="u">조세일보</source><pubDate>Tue, 29 Dec 2026 01:00:00 GMT</pubDate></item>
  <item><title>국세청</title><link>https://y.kr</link><description><![CDATA[<b>요약</b> 본문]]></description><pubDate>2026-12-29 10:00:00</pubDate></item>
  <item><title>나쁜 링크</title><link>javascript:alert(1)</link><pubDate>2026-12-29 10:00:00</pubDate></item></rss>`;
  const r = parseFeed(xml, '세정일보', NOW);
  assert.equal(r.length, 2);
  assert.equal(r[0].title, '"세금" 기사');
  assert.equal(r[0].link, 'https://x.kr/?a=1&b=2');
  assert.equal(r[1].summary, '요약 본문');
  assert.equal(r[1].source, '세정일보');
});

test('세무와 무관한 기사는 거르고 오래된 기사는 지운다', () => {
  assert.equal(isTaxNews(art('1', '삼양그룹, 연말 이웃사랑성금 기탁')), false);
  assert.equal(isTaxNews(art('2', '해킹 정보 공유', { summary: '(조세금융신문=홍길동 기자) 은행과 보험' })), false);
  assert.equal(isTaxNews(art('3', '유튜버 창업', { summary: '(조세금융신문=홍길동 기자) 법인세 감면' })), true);
  const old = art('o', '세금', { time: NOW - 31 * 86400000, firstSeen: 1 });
  const kept = art('k', '세금 소식', { firstSeen: 5 });
  const r = merge([old, kept], [art('k', '세금 소식'), art('n', '국세청 발표')], NOW);
  assert.deepEqual(r.map((a) => [a.id, a.firstSeen]).sort(), [['k', 5], ['n', NOW]]);
});

test('같은 사건 기사를 묶는다', () => {
  const g = group([
    art('1', "경찰, '세무냥이' 여자친구 압수수색…영장에 공범 지목"),
    art('2', '경찰, ‘세무냥이’ 여자친구 압수수색‥압수영장에 공범 적시', { summary: '요약' }),
    art('3', '연말정산 달라지는 점'),
  ]);
  assert.equal(g.length, 2);
  assert.equal(g.find((x) => x.related.length).id, '2');
});

test('분류', () => {
  assert.equal(categorize(art('1', '대법 "법인세 부과 취소"')), 'ruling');
  assert.equal(categorize(art('2', '연말정산 꿀팁')), 'filing');
  assert.equal(categorize(art('3', '세무사회 업무협약')), 'etc');
});

test('원문 링크가 구글뉴스 링크보다 우선한다', () => {
  const direct = art('1', '세금', { link: 'https://press.kr/1' });
  const google = art('1', '세금', { link: 'https://news.google.com/rss/articles/x' });
  assert.equal(merge([], [direct, google], NOW)[0].link, 'https://press.kr/1');
  assert.equal(merge([], [google, direct], NOW)[0].link, 'https://press.kr/1');
});
