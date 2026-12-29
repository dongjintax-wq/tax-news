const $ = (id) => document.getElementById(id);
const PAGE = 40;
const DAY = 86400000;

const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장 불가 환경 */ }
};

let data = null;
let tab = 'all';
let limit = PAGE;
const read = new Set(load('read', []));
const saved = new Map(load('saved', []).map((a) => [a.id, a])); // 보관 기간이 지나도 남도록 기사째 저장
const lastVisit = load('lastVisit', 0);

function el(tagName, props = {}, ...children) {
  const node = Object.assign(document.createElement(tagName), props);
  node.append(...children);
  return node;
}

const kst = (t, opt) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', ...opt }).format(t);
const dayKey = (t) => kst(t, { year: 'numeric', month: '2-digit', day: '2-digit' });

function dayLabel(t) {
  const label = kst(t, { month: 'long', day: 'numeric', weekday: 'long' });
  if (dayKey(t) === dayKey(Date.now())) return `오늘 · ${label}`;
  if (dayKey(t) === dayKey(Date.now() - DAY)) return `어제 · ${label}`;
  return label;
}

function ago(t) {
  const min = Math.floor((Date.now() - t) / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  if (dayKey(t) === dayKey(Date.now())) return `${Math.floor(min / 60)}시간 전`;
  return kst(t, { hour: '2-digit', minute: '2-digit', hour12: false });
}

function link(a, className) {
  const node = el('a', { href: a.link, target: '_blank', rel: 'noopener noreferrer', textContent: a.title, className });
  node.addEventListener('click', () => {
    read.add(a.id);
    save('read', [...read].slice(-2000));
    node.closest('article')?.classList.add('read');
  });
  return node;
}

function card(a) {
  const meta = el('div', { className: 'meta' });
  if (lastVisit && a.firstSeen > lastVisit && !read.has(a.id)) meta.append(el('span', { className: 'new', textContent: '새 기사' }));
  const cat = data.categories.find((c) => c.id === a.category);
  if (cat) meta.append(el('span', { className: 'cat', textContent: cat.name }));
  meta.append(el('span', { textContent: a.source }), el('time', { textContent: ago(a.time), title: kst(a.time, { dateStyle: 'medium', timeStyle: 'short' }) }));

  const star = el('button', { type: 'button', className: 'star' });
  const paint = () => {
    const on = saved.has(a.id);
    star.textContent = on ? '★' : '☆';
    star.setAttribute('aria-pressed', on);
    star.setAttribute('aria-label', on ? '저장 취소' : '기사 저장');
  };
  star.addEventListener('click', () => {
    if (!saved.delete(a.id)) saved.set(a.id, a);
    save('saved', [...saved.values()]);
    paint();
    renderTabs();
    if (tab === 'saved') renderList();
  });
  paint();

  const body = el('div', { className: 'body' }, meta, el('h3', {}, link(a)));
  if (a.summary) body.append(el('p', { className: 'summary', textContent: a.summary }));
  if (a.related?.length) {
    body.append(el('details', {},
      el('summary', { textContent: `관련 기사 ${a.related.length}건` }),
      el('ul', {}, ...a.related.map((r) => el('li', {}, link(r), el('span', { textContent: r.source }))))));
  }
  const tile = el('article', { className: read.has(a.id) ? 'read' : '' }, body, star);
  tile.dataset.cat = a.category;
  return tile;
}

function matches(a, words) {
  const text = [a.title, a.summary, a.source, ...(a.related ?? []).flatMap((r) => [r.title, r.source])].join(' ').toLowerCase();
  return words.every((w) => text.includes(w));
}

function renderTabs() {
  const tabs = [{ id: 'all', name: '전체' }, ...data.categories, { id: 'saved', name: `저장 ${saved.size}` }];
  $('tabs').replaceChildren(...tabs.map((t) => {
    const b = el('button', { type: 'button', textContent: t.name });
    b.dataset.cat = t.id;
    b.setAttribute('aria-pressed', t.id === tab);
    b.addEventListener('click', () => { tab = t.id; limit = PAGE; renderTabs(); renderList(); scrollTo(0, 0); });
    return b;
  }));
}

function renderList() {
  const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const pool = tab === 'saved' ? [...saved.values()].sort((a, b) => b.time - a.time)
    : data.news.filter((a) => tab === 'all' || a.category === tab);
  const items = pool.filter((a) => matches(a, words));
  const nodes = [];
  let day = '';
  let grid;
  for (const a of items.slice(0, limit)) {
    if (dayKey(a.time) !== day) {
      day = dayKey(a.time);
      grid = el('div', { className: 'grid' });
      nodes.push(el('h2', { textContent: dayLabel(a.time) }), grid);
    }
    const tile = card(a);
    if (a === items[0] && tab !== 'saved' && !words.length) tile.classList.add('lead'); // 최신 기사는 큰 칸으로
    grid.append(tile);
  }
  if (!items.length) {
    const text = words.length ? '검색 결과가 없습니다.'
      : tab === 'saved' ? '저장한 기사가 없습니다. 기사 옆의 ☆를 누르면 여기에 모입니다.'
      : '아직 기사가 없습니다.';
    nodes.push(el('p', { className: 'empty', textContent: text }));
  }
  $('list').replaceChildren(...nodes);
  $('more').hidden = items.length <= limit;
}

function renderStatus() {
  let text = data.updatedAt
    ? `${kst(data.updatedAt, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })} 업데이트`
    : '기사를 가져오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.';
  if (data.updatedAt && data.failed.length === data.sourceCount) text += ' · 새 기사를 가져오지 못해 저장된 기사를 보여드립니다';
  else if (data.updatedAt && data.failed.length) text += ` · 일부 소스 수집 실패: ${data.failed.join(', ')}`;
  $('status').textContent = text;
}

async function update(query = '') {
  $('refresh').disabled = true;
  $('refresh').textContent = '확인 중…';
  try {
    const res = await fetch(`news.json${query}`);
    if (!res.ok) throw new Error(res.status);
    const next = await res.json();
    const changed = !data || next.updatedAt !== data.updatedAt;
    data = next;
    if (changed) { renderTabs(); renderList(); }
    renderStatus();
  } catch {
    $('status').textContent = '새 기사를 확인하지 못했습니다. 인터넷 연결을 확인해 주세요.';
  } finally {
    $('refresh').disabled = false;
    $('refresh').textContent = '새로고침';
  }
}

function today() {
  $('today').textContent = kst(Date.now(), { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
}

$('refresh').addEventListener('click', () => update('?force=1'));
$('search').addEventListener('input', () => { limit = PAGE; if (data) renderList(); });
$('more').addEventListener('click', () => { limit += PAGE; renderList(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  today();
  update();
  navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); // 앱 새 버전 확인
});
setInterval(() => { if (!document.hidden) { today(); update(); } }, 10 * 60 * 1000);

// 앱 설치 안내
function setupInstall() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone || load('installClosed', false)) return;
  const show = (text, label, action) => {
    $('install-text').textContent = text;
    $('install-go').hidden = !action;
    $('install-go').textContent = label;
    $('install-go').onclick = action;
    $('install').hidden = false;
  };
  $('install-close').addEventListener('click', () => { $('install').hidden = true; save('installClosed', true); });
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) {
    // 카카오톡 안에서는 설치가 안 되므로 기본 브라우저로 보냅니다.
    show('카카오톡 안에서는 설치할 수 없습니다. 브라우저로 열어 설치해 주세요.', '브라우저로 열기',
      () => { location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`; });
  } else if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
    show('홈 화면에 설치하려면 브라우저의 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택하세요.');
  }
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    show('세무뉴스를 홈 화면에 설치하면 앱처럼 바로 열 수 있습니다.', '앱 설치', async () => {
      $('install').hidden = true;
      await e.prompt();
    });
  });
  addEventListener('appinstalled', () => { $('install').hidden = true; });
}

setupInstall();
navigator.serviceWorker?.register('sw.js').catch((e) => console.warn('오프라인 기능을 켜지 못했습니다:', e.message));
today();
await update('?cached=1'); // 저장된 기사를 먼저 보여주고
await update(); // 최신 기사로 갱신
save('lastVisit', Date.now());
