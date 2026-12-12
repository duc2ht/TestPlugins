/* Phim Ngắn HDC (phimnganhdc.com) — Bản tối ưu Native Player & Headers */
Park.register({
  key: 'phimnganhdc',
  name: 'Phim Ngắn HDC',
  version: '1.0.5',
  minAppVersion: '0.13.6',
  type: 'video',
  category: 'shortvideo',
  language: 'vi',
  color: '#e5355f',
  homepage: 'https://phimnganhdc.com/',
  domains: ['phimnganhdc.com'],
  network: { mode: 'native' },
  media: { mode: 'native', scope: 'session', origin: 'https://phimnganhdc.com' },
  linkPatterns: ['phimnganhdc\\.com/([\\w-]+-\\d+)'],
  idPattern: '^[\\w-]+-\\d+$',
  imageHeaders: { 
    Referer: 'https://phimnganhdc.com/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  },
  browseLayout: 'grid',
  defaultFeed: 'ranking',
  feeds: [
    { key: 'ranking', label: 'Mới cập nhật' },
    { key: 'completed', label: 'Phim Full' },
    { key: 'upcoming', label: 'Sắp chiếu' },
  ],

  FEEDS: {
    ranking: '/danh-sach/bang-xep-hang',
    completed: '/danh-sach/phim-hoan-thanh',
    upcoming: '/danh-sach/phim-sap-chieu',
  },

  validId(value) {
    const id = String(value || '').trim().replace(/^\//, '');
    if (!/^[A-Za-z0-9][\w-]*-[0-9]{1,10}$/.test(id)) throw Park.error('NOT_FOUND', 'Không tìm thấy phim');
    return id;
  },

  bodyText(r) {
    if (!r) return '';
    let b = r.body;
    if (b == null && typeof r.text === 'function') { try { b = r.text(); } catch (_) { b = null; } }
    if (b == null) return '';
    if (typeof b === 'string') return b;
    if (typeof b === 'object' && typeof b.text === 'string' && !Array.isArray(b.data)) return b.text;
    let bytes = null;
    try {
      if (typeof ArrayBuffer !== 'undefined' && b instanceof ArrayBuffer) bytes = new Uint8Array(b);
      else if (b && b.buffer && b.byteLength) bytes = new Uint8Array(b.buffer, b.byteOffset || 0, b.byteLength);
    } catch (_) { bytes = null; }
    if (!bytes) {
      const arr = Array.isArray(b) ? b : (b && Array.isArray(b.data) ? b.data : null);
      if (arr) bytes = Uint8Array.from(arr);
    }
    if (bytes) {
      try { return new TextDecoder('utf-8').decode(bytes); } catch (_) {}
      try { return String.fromCharCode.apply(null, bytes); } catch (_) {}
    }
    if (typeof b.toString === 'function') { try { return String(b.toString('utf8') ?? b.toString()); } catch (_) {} }
    return String(b);
  },

  bodyJson(r) {
    try { return JSON.parse(this.bodyText(r)); } catch (_) { return null; }
  },

  async html(url) {
    let last = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let r;
      try {
        r = await this.http.get(url, { 
          timeout: 30000, 
          responseType: 'text', 
          headers: { 
            'Accept-Language': 'vi,en;q=0.8',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          } 
        });
      } catch (e) {
        last = { status: 0 };
        continue;
      }
      const status = Number(r && r.status) || 0;
      if (status === 404) throw Park.error('NOT_FOUND', 'Không tìm thấy phim');
      if (status === 403 || status === 503 || status === 429) throw Park.error('CLOUDFLARE', 'Bị trang web chặn');
      if (status && (status < 200 || status >= 300)) { last = r; continue; }
      const text = this.bodyText(r);
      if (text && text.indexOf('<') >= 0 && text.length > 200) return text;
      last = r;
    }
    const status = Number(last && last.status) || 0;
    if (status && (status < 200 || status >= 300)) throw Park.error('HTTP', 'Lỗi kết nối', { status });
    throw Park.error('PARSE', 'Không thể đọc dữ liệu');
  },

  items(doc) {
    const seen = new Set();
    return [...doc.querySelectorAll('li.item')].map((el) => {
      const a = el.querySelector('a[href]');
      if (!a) return null;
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
      const item = { id, title, cover: img ? Park.url.site(this, img.getAttribute('src')) : '', mediaKind: 'video' };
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

  async feed(key, { page = 1 } = {}) {
    const path = this.FEEDS[key] || this.FEEDS.ranking;
    const url = `https://phimnganhdc.com${path}${page > 1 ? `?page=${page}` : ''}`;
    const doc = Park.html.parse(await this.html(url));
    return { items: this.items(doc), hasNext: this.page(doc) };
  },

  unaccent(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/\s+/g, ' ').trim();
  },

  async search({ keyword, page = 1 } = {}) {
    const kw = String(keyword || '').trim();
    if (!kw) return { items: [], hasNext: false };
    const latin = this.unaccent(kw);
    const longest = latin.split(' ').sort((a, b) => b.length - a.length)[0] || '';
    const tried = [...new Set([kw, latin, longest].filter(Boolean))];
    let last = { items: [], hasNext: false };
    for (const term of tried) {
      const url = `https://phimnganhdc.com/?search=${encodeURIComponent(term)}${page > 1 ? `&page=${page}` : ''}`;
      const doc = Park.html.parse(await this.html(url));
      last = { items: this.items(doc), hasNext: this.page(doc) };
      if (last.items.length) return last;
    }
    return last;
  },

  async detail(value) {
    const id = this.validId(value);
    const url = `https://phimnganhdc.com/${id}`;
    const html = await this.html(url);
    const doc = Park.html.parse(html);
    if (!doc.querySelector('.sf-detail-h1') && !doc.querySelector('.sf-detail-shell')) throw Park.error('NOT_FOUND', 'Không tìm thấy phim');
    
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
    if (chapters.length > 1) detail.chapters = chapters;
    else detail.singleChapterId = (chapters[0] && chapters[0].id) || (html.match(/\/(tap-(?:full|\d+)-\d+)/) || [])[1] || '_';
    return detail;
  },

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
      out.push({ id: m[1], title: this.epTitle(a, n), _n: n });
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
        const r = await this.http.get(url, { 
          timeout: 30000, 
          headers: { 
            'X-Requested-With': 'XMLHttpRequest',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          } 
        });
        const status = Number(r && r.status) || 0;
        if (status >= 200 && status < 300) {
          const data = this.bodyJson(r) || {};
          const arr = Array.isArray(data.episodes) ? data.episodes : [];
          const byId = new Map(list.map((c) => [c.id, c]));
          for (const ep of arr) {
            const m = String(ep.url || '').match(/\/(tap-(full|\d+)-(\d+))\/?$/);
            if (!m || byId.has(m[1])) continue;
            const n = m[2] === 'full' ? 1 : Number(m[2]);
            const name = String(ep.name || '').replace(/^\s*\d+\s*-\s*/, '').trim();
            byId.set(m[1], { id: m[1], title: name || (n === 1 ? 'Full' : `Tập ${n}`), _n: n });
          }
          list = [...byId.values()].sort((x, y) => x._n - y._n);
        }
      } catch (_) {}
    }
    return list.map(({ id: cid, title }) => ({ id: cid, title }));
  },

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
    
    if (!ep || !/^tap-(?:full|\d+)-\d+$/.test(ep)) throw Park.error('NOT_FOUND', 'Không tìm thấy tập phim');
    
    const watchUrl = `https://phimnganhdc.com/${slug}/${ep}`;
    const url = this.resolveWatchUrl(await this.html(watchUrl), ep);
    
    if (!url) throw Park.error('PARSE', 'Không thể giải mã link video');
    
    return [{ 
      quality: 0, 
      label: 'Vietsub', 
      url, 
      format: 'hls', 
      headers: { 
        Referer: watchUrl, 
        Origin: 'https://phimnganhdc.com',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      } 
    }];
  },
});
