Park.register({
  key: 'phimnganhdc',
  name: 'Phim Ngắn HDC',
  version: '1.0.3',
  minAppVersion: '0.9.2',
  type: 'video', // Bắt buộc để app hiểu đây là nội dung video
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

      let cover = '';
      const img = el.querySelector('img');
      if (img) {
        cover = img.getAttribute('data-src') || img.getAttribute('data-original') || img.getAttribute('src') || '';
      }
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

    // Trả về thông tin cơ bản, KHÔNG cần chapters cho video đơn
    return {
      id: id,
      title: title,
      cover: cover,
      description: description,
      chapters: null, // Phim ngắn không có danh sách tập
      singleChapterId: id
    };
  },

  // HÀM BẮT BUỘC CHO VIDEO: Trả về mảng stream
  async videos(id) {
    const base = 'https://phimnganhdc.com';
    // Tải trang detail để tìm link nhúng
    const html = await this.http.text(`${base}/${id}`);
    
    // 1. Tìm iframe (thường là player)
    const iframeRegex = /<iframe[^>]+src="([^"]+)"/i;
    const iframeMatch = html.match(iframeRegex);
    if (iframeMatch) {
      return [{ url: iframeMatch[1], format: 'iframe' }];
    }

    // 2. Tìm link m3u8 ẩn trong code
    const m3u8Regex = /(https?:\/\/[^\s"']+\.m3u8[^\s"']*)/i;
    const m3u8Match = html.match(m3u8Regex);
    if (m3u8Match) {
      return [{ url: m3u8Match[1], format: 'hls' }];
    }

    // 3. Tìm link mp4 ẩn
    const mp4Regex = /(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i;
    const mp4Match = html.match(mp4Regex);
    if (mp4Match) {
      return [{ url: mp4Match[1], format: 'mp4' }];
    }

    // 4. Nếu không tìm thấy, trả về mảng rỗng (app sẽ hiện nút Open Original Site)
    return [];
  }
});
