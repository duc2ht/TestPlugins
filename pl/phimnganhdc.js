// phimnganhdc.js — HeNTAIPark plugin
// key không đổi sau khi cài
Park.register({
  key: 'phimnganhdc',
  name: 'Phim Ngắn HDC',
  version: '1.0.0',
  minAppVersion: '0.9.2',
  type: 'video',                // trang xem phim ngắn
  category: 'anime',            // xếp vào mục anime / movie tuỳ mày
  homepage: 'https://phimnganhdc.com',
  domains: ['phimnganhdc.com'],
  defaultFeed: 'moi-cap-nhat',
  feeds: [
    { key: 'moi-cap-nhat', label: 'Mới cập nhật' },
    { key: 'phim-full', label: 'Phim Full' },
  ],

  // ============================================================
  // 1. FEED — danh sách phim
  // ============================================================
  async feed(key, { page = 1 }) {
    const base = 'https://phimnganhdc.com';
    let path;
    if (key === 'phim-full') {
      path = `/danh-sach/phim-hoan-thanh?page=${page}`;
    } else {
      path = `/?page=${page}`; // trang chủ mặc định là mới cập nhật
    }

    const html = await this.http.text(base + path);
    const doc = Park.html.parse(html);

    // Selector chính: các item phim trên trang chủ / danh sách
    // Dùng .sf-trending-item nếu trang chủ, hoặc .sf-item nếu có
    let nodes = doc.querySelectorAll('.sf-trending-item');
    if (nodes.length === 0) {
      // fallback: tìm tất cả link có href chứa dấu gạch và số cuối
      nodes = doc.querySelectorAll('a[href*="-"]');
    }

    const items = [];
    for (const el of nodes) {
      const href = el.getAttribute('href') || '';
      if (!href || href.includes('/the-loai/') || href.includes('/quoc-gia/')) continue;
      const titleEl = el.querySelector('.sf-trend-title') || el;
      const title = titleEl.textContent.trim();
      if (!title || title.length < 2) continue;

      // slug = phần cuối của href, ví dụ "nang-tua-vu-son-36513"
      const slug = href.split('/').filter(Boolean).pop();
      if (!slug) continue;

      // cover: tìm ảnh trong item, hoặc dùng ảnh placeholder
      const img = el.querySelector('img');
      const cover = img ? (img.getAttribute('data-src') || img.src) : '';

      items.push({
        id: slug,
        title: title,
        cover: cover,
        url: base + href,
      });
    }

    return {
      items: items,
      hasNext: items.length > 0, // nếu có item thì giả định còn trang sau
    };
  },

  // ============================================================
  // 2. DETAIL — chi tiết phim + danh sách tập
  // ============================================================
  async detail(id) {
    const base = 'https://phimnganhdc.com';
    const url = `${base}/${id}`;
    const html = await this.http.text(url);
    const doc = Park.html.parse(html);

    // Lấy title từ thẻ h1 hoặc og:title
    let title = '';
    const h1 = doc.querySelector('h1');
    if (h1) title = h1.textContent.trim();
    if (!title) {
      const og = doc.querySelector('meta[property="og:title"]');
      if (og) title = og.getAttribute('content');
    }

    // Cover từ og:image
    let cover = '';
    const ogImg = doc.querySelector('meta[property="og:image"]');
    if (ogImg) cover = ogImg.getAttribute('content');

    // Description
    const descEl = doc.querySelector('.sf-film-description, .description, .film-info');
    const description = descEl ? descEl.textContent.trim() : '';

    // Danh sách tập: thường nằm trong .episode-list, .server-list, hoặc các link chứa "tap"
    let chapters = [];
    const epNodes = doc.querySelectorAll('.episode-list a, .server-list a, a[href*="tap"]');
    for (const ep of epNodes) {
      const epHref = ep.getAttribute('href') || '';
      const epTitle = ep.textContent.trim() || epHref.split('/').pop();
      const epId = epHref.split('/').filter(Boolean).pop();
      if (epId) {
        chapters.push({ id: epId, title: epTitle });
      }
    }

    // Nếu không tìm thấy chapters → phim single-chapter
    if (chapters.length === 0) {
      chapters = null;
    }

    return {
      id: id,
      title: title || id,
      cover: cover,
      description: description,
      chapters: chapters,
      singleChapterId: chapters === null ? id : undefined,
    };
  },

  // ============================================================
  // 3. CHAPTER — lấy stream URL (m3u8 / mp4)
  // ============================================================
  async chapter(id, chapterId) {
    const base = 'https://phimnganhdc.com';
    // URL tập phim có thể là /{slug}/tap-{n} hoặc /{slug}/{chapterId}
    // Ta thử cả hai
    const possibleUrls = [
      `${base}/${id}/${chapterId}`,
      `${base}/${id}/tap-${chapterId}`,
      `${base}/${chapterId}`, // nếu chapterId là slug đầy đủ
    ];

    let html = null;
    for (const u of possibleUrls) {
      try {
        const res = await this.http.text(u);
        if (res && res.length > 500) {
          html = res;
          break;
        }
      } catch (e) {
        // thử URL tiếp theo
      }
    }

    if (!html) {
      throw new Error('Không tìm thấy trang xem phim');
    }

    const doc = Park.html.parse(html);

    // Tìm iframe player hoặc link m3u8 trong source
    let streamUrl = '';
    const iframe = doc.querySelector('iframe[src*="player"], iframe[src*="embed"]');
    if (iframe) {
      streamUrl = iframe.getAttribute('src');
    }

    // Nếu không có iframe, tìm thẻ source hoặc script chứa m3u8
    if (!streamUrl) {
      const m3u8Regex = /(https?:\/\/[^\s"']+\.m3u8[^\s"']*)/i;
      const match = html.match(m3u8Regex);
      if (match) {
        streamUrl = match[1];
      }
    }

    // Nếu vẫn không có, thử tìm mp4
    if (!streamUrl) {
      const mp4Regex = /(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i;
      const match = html.match(mp4Regex);
      if (match) {
        streamUrl = match[1];
      }
    }

    // Trả về pages: HLS hoặc MP4
    if (streamUrl && streamUrl.includes('.m3u8')) {
      return {
        pages: [{ url: streamUrl, type: 'hls' }],
      };
    } else if (streamUrl) {
      return {
        pages: [{ url: streamUrl, type: 'mp4' }],
      };
    } else {
      // fallback: trả về iframe
      return {
        pages: [{ url: streamUrl, type: 'iframe' }],
      };
    }
  },

  // ============================================================
  // 4. SEARCH — tìm kiếm (tuỳ chọn)
  // ============================================================
  async search(query, { page = 1 }) {
    const base = 'https://phimnganhdc.com';
    const url = `${base}/?search=${encodeURIComponent(query)}&page=${page}`;
    const html = await this.http.text(url);
    const doc = Park.html.parse(html);

    const nodes = doc.querySelectorAll('.sf-trending-item, .sf-item, a[href*="-"]');
    const items = [];
    for (const el of nodes) {
      const href = el.getAttribute('href') || '';
      if (!href || href.includes('/the-loai/') || href.includes('/quoc-gia/')) continue;
      const titleEl = el.querySelector('.sf-trend-title') || el;
      const title = titleEl.textContent.trim();
      if (!title) continue;
      const slug = href.split('/').filter(Boolean).pop();
      if (!slug) continue;
      const img = el.querySelector('img');
      const cover = img ? (img.getAttribute('data-src') || img.src) : '';
      items.push({ id: slug, title, cover, url: base + href });
    }

    return {
      items: items,
      hasNext: items.length > 0,
    };
  },
});
