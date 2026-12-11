/* Phim Ngắn HDC（phimnganhdc.com）：越南短剧目录、搜索与 HLS 播放。
 * 播放页用 _0xData + _0xS 混淆，由 resolveWatchUrl() 还原 master.txt。 */
Park.register({
  i18n: {
    en: {'排行榜':'Ranking','已完结':'Completed','即将上映':'Upcoming',
      '作品不存在或已下架':'Work not found or removed','找不到可播放的剧集':'No playable episode found',
      '未能解析播放地址':'Failed to resolve the playback URL','原画':'Original'},
    'zh-Hant': {'已完结':'已完結','即将上映':'即將上映','原画':'原畫'},
  },
  key: 'phimnganhdc',
  name: 'Phim Ngắn HDC',
  version: '0.0.1',
  minAppVersion: '0.13.6',
  type: 'video',
  category: 'shortvideo',
  language: 'vi',
  color: '#e5355f',
  homepage: 'https://phimnganhdc.com/',
  description: '越南短剧目录、搜索与 HLS 播放',
  domains: ['phimnganhdc.com'],
  network: {mode: 'native'},
  media: {mode: 'browser', origin: 'https://phimnganhdc.com'},
  linkPatterns: ['phimnganhdc\\.com/([\\w-]+-\\d+)'],
  idPattern: '^[\\w-]+-\\d+$',
  imageHeaders: {Referer: 'https://phimnganhdc.com/'},
  browseLayout: 'grid',
  defaultFeed: 'ranking',
  searchHint: '输入短剧名或关键词，例如：霸总 / 复仇',
  feeds: [
    {key: 'ranking', label: '排行榜'},
    {key: 'completed', label: '已完结'},
    {key: 'upcoming', label: '即将上映'},
  ],
  FEEDS: {
    ranking: '/danh-sach/bang-xep-hang',
    completed: '/danh-sach/phim-hoan-thanh',
    upcoming: '/danh-sach/phim-sap-chieu',
  },
  validId(value) {
    const id = String(value || '').trim().replace(/^\//, '');
    if (!/^[A-Za-z0-9][\w-]*-[0-9]{1,10}$/.test(id)) throw Park.error('NOT_FOUND', '作品不存在或已下架');
    return id;
  },
  async html(url) {
    const r = await this.http.get(url, {timeout: 30000});
    if (r.status === 404) throw Park.error('NOT_FOUND', '作品不存在或已下架');
    if (r.status === 403 || r.status === 503) throw Park.error('CLOUDFLARE', '请求被站点拦截');
    if (!r.ok) throw Park.error('HTTP', '请求失败', {status: r.status});
    try { return r.text(); } catch (_) { throw Park.error('PARSE', '返回内容无法读取'); }
  },
  items(doc) {
    const seen = new Set();
    return [...doc.querySelectorAll('li.item')].map((el) => {
      const a = el.querySelector('a[href]');
      if (!a) return null;
      const id = (a.getAttribute('href').match(/-([0-9]{1,10})\/?$/) || [])[1];
      if (!id || seen.has(id)) return null;
      seen.add(id);
      const img = el.querySelector('img.img-film') || el.querySelector('img');
      const title = a.getAttribute('title') || Park.html.text(a) || '';
      const item = {id, title, cover: img ? Park.url.site(this, img.getAttribute('src')) : '', mediaKind: 'video'};
      const badge = el.querySelector('.sf-pill-ep');
      if (badge) item.badge = Park.html.text(badge);
      return item;
    }).filter(Boolean);
  },
  page(doc) { return !!doc.querySelector('a[rel="next"]'); },
  async feed(key, {page = 1} = {}) {
    const path = this.FEEDS[key] || this.FEEDS.ranking;
    const url = `https://phimnganhdc.com${path}${page > 1 ? `?page=${page}` : ''}`;
    const doc = Park.html.parse(await this.html(url));
    return {items: this.items(doc), hasNext: this.page(doc)};
  },
  async search({keyword, page = 1} = {}) {
    const kw = String(keyword || '').trim();
    if (!kw) return {items: [], hasNext: false};
    const url = `https://phimnganhdc.com/?search=${encodeURIComponent(kw)}${page > 1 ? `&page=${page}` : ''}`;
    const doc = Park.html.parse(await this.html(url));
    return {items: this.items(doc), hasNext: this.page(doc)};
  },
  async detail(value) {
    const id = this.validId(value);
    const url = `https://phimnganhdc.com/${id}`;
    const doc = Park.html.parse(await this.html(url));
    if (!doc.querySelector('.sf-detail-h1')) throw Park.error('NOT_FOUND', '作品不存在或已下架');
    const coverEl = doc.querySelector('img[itemprop="image"]');
    const ratingNum = (Park.html.text(doc.querySelector('.sf-chip-gold')).match(/([0-9]+(?:\.[0-9]+)?)/) || [])[1];
    const year = (Park.html.text(doc.querySelector('.sf-chip-outline')) || '').match(/\b(19|20)\d\d\b/);
    const detail = {
      id,
      title: Park.html.text(doc.querySelector('.sf-detail-h1 .title')),
      subtitle: Park.html.text(doc.querySelector('.sf-detail-h2 .real-name')),
      cover: coverEl ? Park.url.site(this, coverEl.getAttribute('src')) : '',
      rating: ratingNum ? Number(ratingNum) : undefined,
      tags: [...doc.querySelectorAll('.sf-chip-cat')].map((el) => el.getAttribute('title') || Park.html.text(el)).filter(Boolean),
      year: year ? Number(year[0]) : undefined,
      description: Park.html.strip((doc.querySelector('.movie-content-text') || {}).innerHTML || ''),
      mediaKind: 'video',
    };
    const chapters = [], seen = new Set();
    for (const a of doc.querySelectorAll('a[href*="/tap-"]')) {
      const m = (a.getAttribute('href') || '').match(/\/(tap-\d+-(\d+))\/?$/);
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      chapters.push({id: m[1], title: Park.html.text(a) || `Tập ${Number(m[2])}`, _n: Number(m[2])});
    }
    chapters.sort((x, y) => x._n - y._n);
    if (chapters.length) detail.chapters = chapters.map(({id: cid, title}) => ({id: cid, title}));
    else detail.singleChapterId = '_';
    return detail;
  },
  // atob(JSON) → 拼接 → 反转 → 去 _0xS → atob → https URL
  resolveWatchUrl(html, epId) {
    const direct = html.match(/https:\/\/play\.streamxemphimhd\.site\/hls\/[A-Za-z0-9]+\/master\.txt/);
    if (direct) return direct[0];
    const secret = (html.match(/_0xS\s*=\s*"([^"]*)"/) || [])[1];
    const payload = (html.match(/JSON\.parse\(atob\("([A-Za-z0-9+/=]+)"\)\)/) || [])[1];
    if (!secret || !payload) return '';
    let data;
    try { data = JSON.parse(atob(payload)); } catch (_) { return ''; }
    const decode = (chunks) => {
      try {
        const out = atob(chunks.join('').split('').reverse().join('').replace(secret, ''));
        return /^https:\/\//.test(out) ? out : '';
      } catch (_) { return ''; }
    };
    const pid = (String(epId).match(/-(\d+)$/) || [])[1];
    if (pid && data[pid]) { const hit = decode(data[pid]); if (hit) return hit; }
    for (const key of Object.keys(data)) { const hit = decode(data[key]); if (hit) return hit; }
    return '';
  },
  async videos(value, episodeId = '_') {
    const id = this.validId(value);
    const slug = id.replace(/-[0-9]+$/, '');
    let ep = episodeId && episodeId !== '_' ? String(episodeId) : '';
    if (!ep) {
      const d = await this.detail(id);
      if (d.chapters && d.chapters.length) ep = d.chapters[0].id;
    }
    if (!ep) throw Park.error('NOT_FOUND', '找不到可播放的剧集');
    const watchUrl = `https://phimnganhdc.com/${slug}/${ep}`;
    const url = this.resolveWatchUrl(await this.html(watchUrl), ep);
    if (!url) throw Park.error('PARSE', '未能解析播放地址');
    return [{quality: 0, label: '原画', url, format: 'hls', headers: {Referer: watchUrl, Origin: 'https://phimnganhdc.com'}}];
  },
});
