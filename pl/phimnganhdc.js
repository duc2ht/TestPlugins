/*
 * Phim Ngắn HDC (phimnganhdc.com) — plugin HentaiPark.
 * Danh sách/搜索 qua /danh-sach/* và /?search=.
 * Video HLS nằm ở play.streamxemphimhd.site; site giấu link bằng
 * _0xData + atob/reverse, plugin tự giải mã (hàm resolveWatchUrl).
 */
const ORIGIN = 'https://phimnganhdc.com';
const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

const FEEDS = {
  ranking:   '/danh-sach/bang-xep-hang',
  completed: '/danh-sach/phim-hoan-thanh',
  upcoming:  '/danh-sach/phim-sap-chieu',
};

function abs(u) { return !u ? '' : (u.indexOf('http') === 0 ? u : ORIGIN + (u[0] === '/' ? u : '/' + u)); }
function unesc(s) {
  return String(s == null ? '' : s)
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim();
}
function stripTags(s) { return unesc(String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')); }
function first(html, re) { const m = html.match(re); return m ? (m[1] != null ? m[1] : m[0]) : ''; }

// HTTP: chấp nhận cả Park.http.get lẫn fetch toàn cục.
async function request(url, headers) {
  const opts = { headers: headers || {} };
  let res;
  if (typeof Park !== 'undefined' && Park.http && typeof Park.http.get === 'function') res = await Park.http.get(url, opts);
  else if (typeof Park !== 'undefined' && typeof Park.fetch === 'function') res = await Park.fetch(url, opts);
  else res = await fetch(url, opts);
  if (typeof res === 'string') return res;
  if (res == null) return '';
  if (typeof res.text === 'function') return await res.text();
  if (typeof res.body === 'string') return res.body;
  if (typeof res.data === 'string') return res.data;
  return '';
}
async function getHtml(url, referer) {
  const h = { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'vi,en;q=0.8' };
  if (referer) h.Referer = referer;
  return await request(url, h);
}

function parseItems(html) {
  const items = [], seen = {};
  const parts = html.split('<li class="item">');
  for (let i = 1; i < parts.length; i++) {
    const c = parts[i];
    const a = c.match(/<a href="(https?:\/\/phimnganhdc\.com\/[^"]+)"[^>]*title="([^"]*)"/);
    if (!a) continue;
    const idm = a[1].match(/-(\d+)\/?$/);
    if (!idm) continue;
    const id = idm[1];
    if (seen[id]) continue;
    seen[id] = 1;
    const img = c.match(/<img[^>]*class="[^"]*img-film[^"]*"[^>]*src="([^"]+)"/) ||
                c.match(/<img[^>]*src="([^"]+)"[^>]*class="[^"]*img-film/);
    items.push({ id: id, url: a[1], title: unesc(a[2]), cover: abs(img ? img[1] : '') });
  }
  return items;
}
function hasNext(html, page) {
  return /rel="next"/.test(html) || new RegExp('\\?page=' + (page + 1) + '[^0-9]').test(html);
}

// Giải mã link HLS do site giấu.
function decodeToken(chunks, secret) {
  try { return atob(chunks.join('').split('').reverse().join('').replace(secret, '')); }
  catch (e) { return ''; }
}
function resolveWatchUrl(html, epId) {
  const direct = html.match(/https:\/\/play\.streamxemphimhd\.site\/hls\/[A-Za-z0-9]+\/master\.txt/);
  if (direct) return direct[0];
  const secret = first(html, /_0xS\s*=\s*"([^"]*)"/);
  const b64 = first(html, /JSON\.parse\(atob\("([^"]+)"\)\)/);
  if (!secret || !b64) return '';
  let data;
  try { data = JSON.parse(atob(b64)); } catch (e) { return ''; }
  const pid = (String(epId || '').match(/-(\d+)$/) || [])[1];
  if (pid && data[pid]) { const u = decodeToken(data[pid], secret); if (u) return u; }
  for (const k in data) { const u = decodeToken(data[k], secret); if (u) return u; }
  return '';
}

function parseChapters(html) {
  const seen = {}, list = [];
  const re = /href="https?:\/\/phimnganhdc\.com\/([^"\/]+)\/tap-(\d+)-(\d+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const num = parseInt(m[2], 10);
    if (seen[num]) continue;
    seen[num] = 1;
    list.push({ id: 'tap-' + num + '-' + m[3], title: 'Tập ' + num, _n: num });
  }
  list.sort(function (a, b) { return a._n - b._n; });
  return list.map(function (x) { return { id: x.id, title: x.title }; });
}

Park.register({
  key: 'phimnganhdc',
  name: 'Phim Ngắn HDC',
  version: '0.0.1',
  minAppVersion: '0.9.2',
  type: 'video',
  category: 'shortvideo',
  color: '#E5355F',
  description: '越南短剧聚合站：排行榜、已完结、搜索与 HLS 播放。',
  homepage: ORIGIN,
  domains: ['phimnganhdc.com'],
  linkPatterns: ['phimnganhdc\\.com/([\\w-]+-\\d+)'],
  idPattern: '^[\\w-]+-\\d+$',
  imageHeaders: { Referer: ORIGIN + '/' },
  media: {
    mode: 'browser',
    origin: 'https://play.streamxemphimhd.site',
    domains: ['play.streamxemphimhd.site', 'tiktok.phimhdc.com'],
  },
  browseLayout: 'grid',
  defaultFeed: 'ranking',
  searchHint: '输入片名或关键词，例如：霸总 / 复仇',
  feeds: [
    { key: 'ranking',   name: '排行榜' },
    { key: 'completed', name: '已完结' },
    { key: 'upcoming',  name: '即将上映' },
  ],
  i18n: {
    'zh-Hant': { '已完结': '已完結', '即将上映': '即將上映', '找不到可播放的剧集': '找不到可播放的劇集', '未能解析播放地址': '未能解析播放位址', '原画': '原畫' },
    en: { '排行榜': 'Ranking', '已完结': 'Completed', '即将上映': 'Upcoming', '找不到可播放的剧集': 'No playable episode found', '未能解析播放地址': 'Failed to resolve the playback URL', '原画': 'Original' },
  },

  async feed(key, req) {
    req = req || {};
    const page = Math.max(1, req.page || 1);
    const url = ORIGIN + (FEEDS[key] || FEEDS.ranking) + (page > 1 ? '?page=' + page : '');
    const html = await getHtml(url, ORIGIN + '/');
    return { items: parseItems(html), hasNext: hasNext(html, page) };
  },

  async search(req) {
    req = req || {};
    const kw = String(req.keyword || '').trim();
    const page = Math.max(1, req.page || 1);
    if (!kw) return { items: [], hasNext: false };
    let url = ORIGIN + '/?search=' + encodeURIComponent(kw);
    if (page > 1) url += '&page=' + page;
    const html = await getHtml(url, ORIGIN + '/');
    return { items: parseItems(html), hasNext: hasNext(html, page) };
  },

  async detail(id) {
    const clean = String(id).replace(/^\//, '');
    const url = clean.indexOf('http') === 0 ? clean : ORIGIN + '/' + clean;
    const html = await getHtml(url, ORIGIN + '/');
    if (!/sf-detail|movie-episode-state/.test(html)) throw Park.error('NOT_FOUND', '作品不存在或已下架');
    const title = unesc(first(html, /<h1 class="sf-detail-h1"><span class="title" itemprop="name">([^<]*)<\/span>/)) || unesc(first(html, /<h1[^>]*>([^<]*)<\/h1>/));
    const altTitle = unesc(first(html, /<h2 class="sf-detail-h2"><span class="real-name">([^<]*)<\/span>/));
    const cover = abs(first(html, /<img itemprop="image" src="([^"]+)"/));
    const rating = parseFloat(first(html, /<span class="sf-chip-gold">\s*[^\d]*([\d.]+)</)) || 0;
    const yearM = html.match(/<span class="sf-chip-outline">(19\d\d|20\d\d)<\/span>/);
    const tags = [];
    const gre = /<a href="[^"]*\/the-loai\/[^"]*"[^>]*class="sf-chip-cat"[^>]*>([^<]*)</g;
    let gm; while ((gm = gre.exec(html))) { const t = unesc(gm[1]); if (t && tags.indexOf(t) < 0) tags.push(t); }
    const desc = stripTags(first(html, /<div class="sf-detail-content"[^>]*>([\s\S]*?)<\/div>/) || first(html, /itemprop="description">([\s\S]*?)<\/span>/));
    const chapters = parseChapters(html);
    const detail = { id: id, url: url, title: title, altTitle: altTitle, cover: cover, rating: rating, tags: tags, year: yearM ? parseInt(yearM[1], 10) : 0, description: desc, mediaKind: 'video' };
    if (chapters.length) detail.chapters = chapters; else detail.singleChapterId = '_';
    return detail;
  },

  async videos(id, episodeId) {
    const slug = String(id).replace(/-\d+$/, '').replace(/^\//, '');
    let ep = episodeId && episodeId !== '_' ? String(episodeId) : '';
    if (!ep) { const d = await this.detail(id); if (d.chapters && d.chapters.length) ep = d.chapters[0].id; }
    if (!ep) throw Park.error('NOT_FOUND', '找不到可播放的剧集');
    const watchUrl = ORIGIN + '/' + slug + '/' + ep;
    const html = await getHtml(watchUrl, ORIGIN + '/');
    const resolved = resolveWatchUrl(html, ep);
    if (!resolved) throw Park.error('PARSE', '未能解析播放地址');
    const item = { quality: 0, label: '原画', url: resolved, headers: { Referer: watchUrl, Origin: ORIGIN } };
    if (/master\.txt|\.m3u8/.test(resolved)) item.format = 'hls';
    return [item];
  },
});
