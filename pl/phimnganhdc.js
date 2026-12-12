Park.register({
  key: 'phimnganhdc',
  name: 'Phim Ngắn HDC',
  version: '1.0.2', // tăng version để app nhận diện code mới
  minAppVersion: '0.9.2',
  type: 'video', 
  category: 'anime', 
  homepage: 'https://phimnganhdc.com',
  domains: ['phimnganhdc.com'],
  defaultFeed: 'moi-cap-nhat',
  feeds: [
    { key: 'moi-cap-nhat', label: 'Mới cập nhật' },
    { key: 'phim-full', label: 'Phim Full' },
  ],

  async feed(key, { page = 1 }) {
    const base = 'https://phimnganhdc.com';
    const path = key === 'phim-full' ? `/danh-sach/phim-hoan-thanh?page=${page}` : `/?page=${page}`;
    const html = await this.http.text(base + path);
    const doc = Park.html.parse(html);

    let nodes = doc.querySelectorAll('.sf-trending-item');
    if (nodes.length === 0) nodes = doc.querySelectorAll('a[href*="-"]');

    const items = [];
    for (const el of nodes) {
      const href = el.getAttribute('href') || '';
      if (!href || href.includes('/the-loai/') || href.includes('/quoc-gia/')) continue;
      
      const titleEl = el.querySelector('.sf-trend-title') || el;
      const title = titleEl.textContent.trim();
      if (!title || title.length < 2) continue;
      
      const slug = href.split('/').filter(Boolean).pop();
      if (!slug) continue;

      // Bắt ảnh bìa chuẩn xác (xử lý lazy-load)
      let cover = '';
      const img = el.querySelector('img');
      if (img) {
        cover = img.getAttribute('data-src') || 
                img.getAttribute('data-original') || 
                img.getAttribute('src') || '';
      }
      // Nếu không có thẻ img, thử tìm background-image
      if (!cover) {
        const bgEl = el.querySelector('[style*="background-image"]');
        if (bgEl) {
          const match = bgEl.getAttribute('style').match(/url\(["']?([^"']+)["']?\)/);
          if (match) cover = match[1];
        }
      }

      items.push({ id: slug, title: title, cover: cover, url: base + href });
    }

    return { items: items, hasNext: items.length > 0 };
  },

  async detail(id) {
    const base = 'https://phimnganhdc.com';
    const html = await this.http.text(`${base}/${id}`);
    const doc = Park.html.parse(html);

    let title = doc.querySelector('h1')?.textContent.trim() || 
                doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || id;
    
    let cover = doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
    
    let description = doc.querySelector('.sf-film-description, .description, .film-info')?.textContent.trim() || '';

    // Bắt buộc phải có ít nhất 1 chapter để app hiện nút Play
    let chapters = [];
    const epNodes = doc.querySelectorAll('.episode-list a, .server-list a, a[href*="tap"]');
    for (const ep of epNodes) {
      const epHref = ep.getAttribute('href') || '';
      const epTitle = ep.textContent.trim() || epHref.split('/').pop();
      const epId = epHref.split('/').filter(Boolean).pop();
      if (epId) chapters.push({ id: epId, title: epTitle });
    }

    // Nếu không tìm thấy danh sách tập, gán cứng 1 chapter là "Xem Phim"
    if (chapters.length === 0) {
      chapters = [{ id: id, title: 'Xem Phim (Full)' }];
    }

    return {
      id: id,
      title: title,
      cover: cover,
      description: description,
      chapters: chapters,
    };
  },

  async chapter(id, chapterId) {
    const base = 'https://phimnganhdc.com';
    
    // Thử các URL có thể chứa video
    const urlsToTry = [
      `${base}/${id}/${chapterId}`,
      `${base}/${id}/tap-${chapterId}`,
      `${base}/${id}`, // fallback về trang gốc
    ];

    let html = '';
    for (const u of urlsToTry) {
      try {
        const res = await this.http.text(u);
        if (res && res.length > 1000) { html = res; break; }
      } catch (e) {}
    }

    if (!html) throw new Error('Không tải được trang phim');

    // 1. Tìm thẻ iframe (thường các web phim ngắn nhúng iframe player)
    const doc = Park.html.parse(html);
    const iframe = doc.querySelector('iframe[src]');
    if (iframe) {
      const src = iframe.getAttribute('src');
      if (src.includes('http')) {
        return { pages: [{ url: src, type: 'iframe' }] };
      }
    }

    // 2. Tìm link m3u8 hoặc mp4 ẩn trong code
    const m3u8Match = html.match(/(https?:\/\/[^\s"']+\.m3u8[^\s"']*)/i);
    if (m3u8Match) return { pages: [{ url: m3u8Match[1], type: 'hls' }] };

    const mp4Match = html.match(/(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i);
    if (mp4Match) return { pages: [{ url: mp4Match[1], type: 'mp4' }] };

    throw new Error('Không tìm thấy link stream video');
  }
});
