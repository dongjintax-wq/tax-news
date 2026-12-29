// 휴대폰 배포용 사이트를 dist/에 만듭니다. GitHub Actions가 매시간 실행합니다.
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile, mkdir, cp } from 'node:fs/promises';
import { SOURCES, CATEGORIES, OTHER } from '../lib/config.js';
import { collect } from '../lib/collect.js';
import { merge, group } from '../lib/news.js';

const root = new URL('../', import.meta.url);
const store = new URL('published/articles.json', root);
const dist = new URL('dist/', root);

// 공개 배포판은 언론사가 직접 제공하는 RSS만 쓰고, 제목과 원문 링크만 싣습니다.
const sources = SOURCES.filter((s) => !s.url.includes('news.google.com'));

let old = { updatedAt: 0, articles: [] };
try {
  old = JSON.parse(await readFile(store, 'utf8'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}

const { incoming, failed, allFailed } = await collect(sources);
if (allFailed && !old.articles.length) throw new Error('모든 소스 수집 실패');
const articles = merge(old.articles, incoming).map((a) => ({ ...a, summary: '' }));
const updatedAt = allFailed ? old.updatedAt : Date.now();

await mkdir(new URL('published/', root), { recursive: true });
await writeFile(store, JSON.stringify({ updatedAt, articles }, null, 1));
await cp(new URL('public/', root), dist, { recursive: true });

// 앱 파일이 바뀌면 버전도 바뀌어, 설치된 앱이 스스로 새 버전을 받습니다.
const hash = createHash('sha256');
for (const f of (await readdir(new URL('public/', root))).sort()) hash.update(f).update(await readFile(new URL(`public/${f}`, root)));
const sw = await readFile(new URL('public/sw.js', root), 'utf8');
if (!sw.includes("'taxnews-dev'")) throw new Error('sw.js에서 버전 자리를 찾지 못함');
await writeFile(new URL('sw.js', dist), sw.replace("'taxnews-dev'", `'taxnews-${hash.digest('hex').slice(0, 10)}'`));

await writeFile(new URL('news.json', dist), JSON.stringify({
  updatedAt, failed, sourceCount: sources.length,
  categories: [...CATEGORIES, OTHER].map(({ id, name }) => ({ id, name })),
  news: group(articles),
}));
console.log(`배포용 생성 완료: 기사 ${articles.length}건, 실패 ${failed.length}/${sources.length}`);
