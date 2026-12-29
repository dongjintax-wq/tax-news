// 뉴스 소스와 분류 규칙. 소스를 추가하거나 분야를 바꾸려면 이 파일만 고치면 됩니다.

const google = (q) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=KR&ceid=KR:ko`;

export const SOURCES = [
  { name: '세정일보', url: 'https://www.sejungilbo.com/rss/allArticle.xml' },
  { name: '국세신문', url: 'https://www.intn.co.kr/rss/allArticle.xml' },
  { name: '조세일보', url: 'https://www.joseilbo.com/Contents/rss/rss_total.php' },
  { name: '한국세정신문', url: 'https://www.taxtimes.co.kr/data/rss/news.xml' },
  { name: '조세금융신문', url: 'https://www.tfmedia.co.kr/data/rss/news.xml' },
  { name: '구글뉴스: 조세일보', url: google('site:joseilbo.com when:3d') },
  { name: '구글뉴스: 세무', url: google('세무 when:2d') },
  { name: '구글뉴스: 국세청', url: google('국세청 when:2d') },
  { name: '구글뉴스: 세법 개정', url: google('세법 개정 when:7d') },
  { name: '구글뉴스: 조세심판원', url: google('조세심판원 when:7d') },
];

// 이 단어가 제목(또는 요약)에 있어야 세무 기사로 봅니다.
export const TAX_WORDS =
  /세무|국세|지방세|관세|소득세|법인세|부가세|부가가치세|상속|증여|종부세|종합부동산세|양도세|취득세|재산세|주민세|교육세|개별소비세|유류세|주세법|세법|세금|세제|절세|탈세|과세|납세|조세|연말정산|세액|세율|공제(?!회)|체납|심판원|홈택스|경정청구|세정|세수|감세|증세(?!가|를 보)|가산세|원천징수|세정지원/;

// 위에서부터 먼저 맞는 분야로 분류합니다.
export const CATEGORIES = [
  { id: 'ruling', name: '판례·심판', match: /판결|대법|법원|헌재|심판|심사청구|소송|경정청구|유권해석|예규|승소|패소/ },
  { id: 'property', name: '부동산·상속·증여', match: /부동산|양도|종부세|종합부동산세|취득세|재산세|상속|증여|주택|가업승계/ },
  { id: 'law', name: '세법·제도', match: /개정|세제|세법|시행령|입법|법안|국회|기재부|재경부|과표|세율|달라지는/ },
  { id: 'audit', name: '세무조사·탈세', match: /세무조사|탈세|체납|추징|조세포탈|압수수색|밀수|검거|적발|역외/ },
  { id: 'filing', name: '신고·절세', match: /연말정산|신고|공제|절세|환급|홈택스|소득세|법인세|부가세|부가가치세|원천징수|납부/ },
];
export const OTHER = { id: 'etc', name: '세정·업계' };

export const REFRESH_MS = 10 * 60 * 1000; // 이 시간이 지나면 앱을 열 때 새로 수집
export const KEEP_DAYS = 30; // 기사 보관 기간
