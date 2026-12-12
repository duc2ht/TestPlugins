/* Phim Ngắn HDC（phimnganhdc.com）：越南短剧目录、搜索与 HLS 播放。
 * 列表/搜索走 /danh-sach/* 与 /?search=；播放页用 _0xData + _0xS 混淆，
 * 由 resolveWatchUrl() 还原出 play.streamxemphimhd.site 的 master.txt。 */
Park.register({
  i18n: {
    'zh-Hant': {
      '越南短剧目录、搜索与 HLS 播放': '越南短劇目錄、搜尋與 HLS 播放',
      '排行榜': '排行榜', '已完结': '已完結', '即将上映': '即將上映',
      '作品不存在或已下架': '作品不存在或已下架', '找不到可播放的剧集': '找不到可播放的劇集',
      '未能解析播放地址': '未能解析播放位址', '原画': '原畫',
    },
    ja: {
      '越南短剧目录、搜索与 HLS 播放': 'ベトナム短編ドラマの一覧・検索・HLS 再生',
      '作品不存在或已下架': '作品が存在しないか配信終了', '找不到可播放的剧集': '再生可能なエピソードがない',
      '未能解析播放地址': '再生 URL を解析できない', '原画': '原画',
    },
    ko: {
      '越南短剧目录、搜索与 HLS 播放': '베트남 단편 드라마 목록, 검색 및 HLS 재생',
      '作品不存在或已下架': '작품이 없거나 내려감', '找不到可播放的剧集': '재생 가능한 에피소드 없음',
      '未能解析播放地址': '재생 주소를 해석하지 못함', '原画': '원화',
    },
    en: {
      '越南短剧目录、搜索与 HLS 播放': 'Vietnamese short-drama catalog, search and HLS playback',
      '排行榜': 'Ranking', '已完结': 'Completed', '即将上映': 'Upcoming',
      '作品不存在或已下架': 'Work not found or removed', '找不到可播放的剧集': 'No playable episode found',
      '未能解析播放地址': 'Failed to resolve the playback URL', '原画': 'Original',
    },
    es: {
      '越南短剧目录、搜索与 HLS 播放': 'Catálogo de microdramas vietnamitas, búsqueda y HLS',
      '作品不存在或已下架': 'Obra inexistente o retirada', '找不到可播放的剧集': 'No hay episodio reproducible',
      '未能解析播放地址': 'No se pudo resolver la URL de reproducción', '原画': 'Original',
    },
    ru: {
      '越南短剧目录、搜索与 HLS 播放': 'Каталог вьетнамских микродрам, поиск и HLS',
      '作品不存在或已下架': 'Работа не найдена или удалена', '找不到可播放的剧集': 'Нет доступного эпизода',
      '未能解析播放地址': 'Не удалось разрешить адрес воспроизведения', '原画': 'Оригинал',
    },
    ar: {
      '越南短剧目录、搜索与 HLS 播放': 'دليل الدراما القصيرة الفيتنامية والبحث وHLS',
      '作品不存在或已下架': 'العمل غير موجود أو محذوف', '找不到可播放的剧集': 'لا توجد حلقة قابلة للتشغيل',
      '未能解析播放地址': 'تعذر استخراج رابط التشغيل', '原画': 'أصلي',
    },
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
      // href 形如 https://phimnganhdc.com/co-mot-la-thu-gui-tu-thanh-pho-cang-34136
      let id = '';
      try {
        id = new URL(a.getAttribute('href'), 'https://phimnganhdc.com/').pathname.replace(/^\/+|\/+$/g, '');
      } catch (_) {
        id = String(a.getAttribute('href') || '').replace(/^\/+|\/+$/g, '');
      }
      if (!/^[A-Za-z0-9][\w-]*-[0-9]{1,10}$/.test(id) || seen.has(id)) return null;
      seen.add(id);
      const img = el.querySelector('img.img-film') || el.querySelector('img');
      const nameLink = el.querySelector('.name a');
      const title = Park.html.text(nameLink) || a.getAttribute('title') || Park.html.text(img) || '';
      const item = {id, title, cover: img ? Park.url.site(this, img.getAttribute('src')) : '', mediaKind: 'video'};
      const origin = Park.html.text(el.querySelector('.sf-card-origin'));
      if (origin) item.subtitle = origin;
      const badge = el.querySelector('.sf-pill-ep');
      if (badge) item.badge = Park.html.text(badge);
      return item;
    }).filter(Boolean);
  },

  page(doc) {
    const next = doc.querySelector('a[rel="next"], .pagination a.next, .pagination a[href*="page="]');
    return !!next;
  },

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
    const html = await this.html(url);
    const doc = Park.html.parse(html);
    if (!doc.querySelector('.sf-detail-h1') && !doc.querySelector('.sf-detail-shell')) throw Park.error('NOT_FOUND', '作品不存在或已下架');
    const coverEl = doc.querySelector('img[itemprop="image"]');
    const ratingText = Park.html.text(doc.querySelector('.sf-chip-gold'));
    const ratingNum = (ratingText.match(/([0-9]+(?:\.[0-9]+)?)/) || [])[1];
    const year = (Park.html.text(doc.querySelector('.sf-chip-outline')) || '').match(/\b(19|20)\d\d\b/);
    const detail = {
      id,
      title: Park.html.text(doc.querySelector('.sf-detail-h1 .title')) || Park.html.text(doc.querySelector('h1')),
      subtitle: Park.html.text(doc.querySelector('.sf-detail-h2 .real-name')),
      cover: coverEl ? Park.url.site(this, coverEl.getAttribute('src')) : '',
      rating: ratingNum ? Number(ratingNum) : undefined,
      tags: [...doc.querySelectorAll('.sf-chip-cat')].map((el) => el.getAttribute('title') || Park.html.text(el)).filter(Boolean),
      year: year ? Number(year[0]) : undefined,
      description: Park.html.strip((doc.querySelector('.movie-content-text') || {}).innerHTML || ''),
      mediaKind: 'video',
    };
    const chapters = await this.episodes(id, doc);
    // 单集作品不展开选集列表，交给 singleChapterId 走直链。
    if (chapters.length > 1) detail.chapters = chapters;
    else detail.singleChapterId = (chapters[0] && chapters[0].id) || (html.match(/\/(tap-(?:full|\d+)-\d+)/) || [])[1] || '_';
    return detail;
  },

  // 只取第一个服务器分集面板（多服务器会造成重复）；分集过多时回退 AJAX 接口。
  epTitle(a, n) {
    const full = a.querySelector('.sf-ep-full');
    const t = (full && Park.html.text(full)) || a.getAttribute('title') || '';
    return t || (n === 1 ? 'Full' : `Tập ${n}`);
  },
  collectEpisodes(scope) {
    const out = [], seen = new Set();
    if (!scope) return out;
    for (const a of scope.querySelectorAll('a[href*="/tap-"]')) {
      const m = (a.getAttribute('href') || '').match(/\/(tap-(full|\d+)-(\d+))\/?$/);
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]);
      const raw = Number(a.getAttribute('data-ep-raw'));
      const n = m[2] === 'full' ? 1 : (Number.isFinite(raw) && raw > 0 ? raw : Number(m[2]));
      out.push({id: m[1], title: this.epTitle(a, n), _n: n});
    }
    return out.sort((x, y) => x._n - y._n);
  },
  async episodes(id, doc) {
    const grids = [...doc.querySelectorAll('.js-episode-list')];
    const first = grids[0];
    let list = this.collectEpisodes(first || doc);
    const total = Number((first && first.getAttribute('data-total')) || 0);
    const needsHydrate = first && first.getAttribute('data-needs-hydrate') === '1';
    if (first && (needsHydrate || (total > list.length && total > 100))) {
      const slug = id.replace(/-\d+$/, '');
      const server = first.getAttribute('data-server') || 'Vietsub #1';
      const url = `https://phimnganhdc.com/ajax/episodes/${slug}?server=${encodeURIComponent(server)}&offset=0&limit=${Math.min(total || 200, 500)}`;
      try {
        const r = await this.http.get(url, {timeout: 30000, headers: {'X-Requested-With': 'XMLHttpRequest'}});
        if (r.ok) {
          const data = JSON.parse(r.text());
          const arr = Array.isArray(data.episodes) ? data.episodes : [];
          const byId = new Map(list.map((c) => [c.id, c]));
          for (const ep of arr) {
            const m = String(ep.url || '').match(/\/(tap-(full|\d+)-(\d+))\/?$/);
            if (!m || byId.has(m[1])) continue;
            const n = m[2] === 'full' ? 1 : Number(m[2]);
            const name = String(ep.name || '').replace(/^\s*\d+\s*-\s*/, '').trim();
            byId.set(m[1], {id: m[1], title: name || (n === 1 ? 'Full' : `Tập ${n}`), _n: n});
          }
          list = [...byId.values()].sort((x, y) => x._n - y._n);
        }
      } catch (_) { /* 保留静态分集 */ }
    }
    return list.map(({id: cid, title}) => ({id: cid, title}));
  },

  // 站点把 HLS 地址藏在 atob(JSON) + 反转 + 去盐里；优先抓已渲染的明文。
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
        const raw = chunks.join('').split('').reverse().join('').replace(secret, '');
        const out = atob(raw);
        return /^https:\/\//.test(out) ? out : '';
      } catch (_) { return ''; }
    };
    const pid = (String(epId).match(/-(\d+)$/) || [])[1];
    if (pid && data[pid]) {
      const hit = decode(data[pid]);
      if (hit) return hit;
    }
    for (const key of Object.keys(data)) {
      const hit = decode(data[key]);
      if (hit) return hit;
    }
    return '';
  },

  async videos(value, episodeId = '_') {
    const id = this.validId(value);
    const slug = id.replace(/-[0-9]+$/, '');
    let ep = episodeId && episodeId !== '_' ? String(episodeId) : '';
    if (!ep) {
      const html = await this.html(`https://phimnganhdc.com/${id}`);
      const doc = Park.html.parse(html);
      const list = await this.episodes(id, doc);
      ep = (list.length && list[0].id) || (html.match(/\/(tap-(?:full|\d+)-\d+)/) || [])[1] || '';
    }
    if (!ep || !/^tap-(?:full|\d+)-\d+$/.test(ep)) throw Park.error('NOT_FOUND', '找不到可播放的剧集');
    const watchUrl = `https://phimnganhdc.com/${slug}/${ep}`;
    const url = this.resolveWatchUrl(await this.html(watchUrl), ep);
    if (!url) throw Park.error('PARSE', '未能解析播放地址');
    return [{quality: 0, label: '原画', url, format: 'hls', headers: {Referer: watchUrl, Origin: 'https://phimnganhdc.com'}}];
  },
});
