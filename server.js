import http from 'node:http';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { SOURCES, CATEGORIES, OTHER, REFRESH_MS } from './lib/config.js';
import { collect } from './lib/collect.js';
import { merge, group } from './lib/news.js';

// Windows가 다른 프로그램에 임의로 배정하는 범위(이 PC는 1024~15000)를 피한 번호.
// 저장한 기사는 주소(포트 포함)별로 보관되므로 바꾸면 저장 목록이 새로 시작됩니다.
const PORT = Number(process.env.PORT) || 17480;
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = new URL('./data/', import.meta.url);
const DATA = new URL('news.json', DATA_DIR);

const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/icon-180.png': ['icon-180.png', 'image/png'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
};

let state = { updatedAt: 0, articles: [], failed: [] };
try {
  state = { ...state, ...JSON.parse(await readFile(DATA, 'utf8')) };
} catch (e) {
  if (e.code !== 'ENOENT') console.warn('저장된 기사를 읽지 못해 새로 수집합니다:', e.message);
}

let running = null;
let lastTry = 0;
function refresh() {
  running ??= (async () => {
    lastTry = Date.now();
    const { incoming, failed, allFailed } = await collect(SOURCES);
    state = {
      updatedAt: allFailed ? state.updatedAt : Date.now(),
      articles: merge(state.articles, incoming),
      failed,
    };
    if (!allFailed) {
      await mkdir(DATA_DIR, { recursive: true });
      const tmp = new URL('news.json.tmp', DATA_DIR);
      await writeFile(tmp, JSON.stringify(state));
      await rename(tmp, DATA);
    }
    console.log(`${new Date().toLocaleString('ko-KR')} 수집 완료: 보관 ${state.articles.length}건`);
  })()
    .catch((e) => console.error('갱신 오류:', e.message))
    .finally(() => { running = null; });
  return running;
}

const payload = () => JSON.stringify({
  updatedAt: state.updatedAt,
  failed: state.failed,
  sourceCount: SOURCES.length,
  categories: [...CATEGORIES, OTHER].map(({ id, name }) => ({ id, name })),
  news: group(state.articles),
});

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method !== 'GET') return res.writeHead(405).end();
    if (url.pathname === '/news.json') {
      // cached=1: 저장된 기사를 즉시 반환 / force=1: 새로고침 버튼 (30초 간격 제한)
      const wait = url.searchParams.has('force') ? 30000 : REFRESH_MS;
      if (!url.searchParams.has('cached') && (running || Date.now() - Math.max(state.updatedAt, lastTry) > wait)) await refresh();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(payload());
    }
    const file = STATIC[url.pathname];
    if (!file) return res.writeHead(404).end('Not found');
    const body = await readFile(new URL(`./public/${file[0]}`, import.meta.url));
    res.writeHead(200, {
      'Content-Type': file[1],
      'Cache-Control': 'no-cache',
      'Content-Security-Policy': "default-src 'self'",
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

function openBrowser() {
  if (!process.argv.includes('--open')) return;
  const url = `http://localhost:${PORT}`;
  const [cmd, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.log('이미 실행 중입니다. 브라우저만 엽니다.');
  openBrowser();
});
server.listen(PORT, HOST, () => {
  console.log(`세무뉴스 실행 중: http://localhost:${PORT}  (이 창을 닫으면 종료됩니다)`);
  openBrowser();
  setInterval(refresh, 60 * 60 * 1000); // 켜 두면 1시간마다 자동 수집
});
