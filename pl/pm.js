/* Phim Ngắn (phimngan.net) — Bản fix API Video & Phân trang */
Park.register({
  key: 'phimngan',
  name: 'Phim Ngắn',
  version: '1.0.1',
  minAppVersion: '0.13.6',
  type: 'video',
  category: 'shortvideo',
  language: 'vi',
  homepage: 'https://phimngan.net/',
  domains: ['phimngan.net'],
  network: { mode: 'native' },
  media: { mode: 'native' },
  linkPatterns: ['phimngan\\.net/([\\w-]+)'],
  idPattern: '^[\\w-]+$',
  imageHeaders: { Referer: 'https://phimngan.net/' },
  browseLayout: 'grid',
  defaultFeed: 'moi-cap-nhat',
  feeds: [{ key: 'moi-cap-nhat', label: 'Mới cập nhật' }],

  async feed(key, { page = 1 } = {}) {
    // Trang chủ mặc định, nếu có page thì thêm param
    const url = page > 1 ? `https://phimngan.net/page/${page}/` : `https://phimngan.net/`;
    const html = await this.http.text(url);
    const doc = Park.html.parse(html);
    const items = [];
    const seen = new Set();
    
    // Lấy các bài viết (phim) trong danh sách
    const nodes = doc.querySelectorAll('.post-item, .movie-item, article');
    for (const el of nodes) {
      const a = el.querySelector('a');
      if (!a) continue;
      const href = a.getAttribute('href') || '';
      const slug = href.split('/').filter(Boolean).pop();
      if (!slug || seen.has(slug)) continue;
      
      const img = el.querySelector('img');
      const title = el.querySelector('.entry-title, h2, h3')?.textContent.trim() || slug;
      
      if (img) {
        seen.add(slug);
        items.push({
          id: slug,
          title: title,
          cover: img.getAttribute('data-src') || img.getAttribute('src') || '',
          mediaKind: 'video'
        });
      }
    }
    
    // Kiểm tra xem có nút Next không
    const hasNext = !!doc.querySelector('.pagination .next, a.next');
    return { items, hasNext };
  },

  async detail(value) {
    const id = value.trim();
    const url = `https://phimngan.net/${id}`;
    const html = await this.http.text(url);
    const doc = Park.html.parse(html);

    const cover = doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
    const title = doc.querySelector('h1')?.textContent.trim() || id;
    
    return {
      id, 
      title, 
      cover, 
      mediaKind: 'video',
      chapters: [{ id: 'full', title: 'Xem Phim' }],
      singleChapterId: 'full'
    };
  },

  async videos(value) {
    const id = value.trim();
    const url = `https://phimngan.net/${id}`;
    const html = await this.http.text(url);
    
    // 1. Tìm iframe (thường là player của bên thứ 3)
    let iframeUrl = '';
    const doc = Park.html.parse(html);
    const iframe = doc.querySelector('iframe[src]');
    if (iframe) {
      iframeUrl = iframe.getAttribute('src');
    }

    // 2. Nếu có iframe, app sẽ báo lỗi "Content not found" nếu cố dùng player native
    // Ta cần trích xuất link video thật từ iframe đó
    if (iframeUrl) {
      try {
        const iframeHtml = await this.http.text(iframeUrl);
        // Tìm link m3u8 hoặc mp4 trong mã nguồn của iframe
        const m3u8Match = iframeHtml.match(/(https?:\/\/[^\s"']+\.m3u8[^\s"']*)/i);
        if (m3u8Match) {
          return [{ quality: 0, label: 'Vietsub', url: m3u8Match[1], format: 'hls' }];
        }
        const mp4Match = iframeHtml.match(/(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i);
        if (mp4Match) {
          return [{ quality: 0, label: 'Vietsub', url: mp4Match[1], format: 'mp4' }];
        }
      } catch (e) {
        // Nếu không đọc được iframe, trả về iframe để dùng WebView
        return [{ quality: 0, label: 'Iframe Player', url: iframeUrl, format: 'iframe' }];
      }
    }

    // 3. Tìm link trực tiếp trong HTML chính
    const m3u8Match = html.match(/(https?:\/\/[^\s"']+\.m3u8[^\s"']*)/i);
    if (m3u8Match) return [{ quality: 0, label: 'Vietsub', url: m3u8Match[1], format: 'hls' }];
    
    const mp4Match = html.match(/(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i);
    if (mp4Match) return [{ quality: 0, label: 'Vietsub', url: mp4Match[1], format: 'mp4' }];

    throw Park.error('NOT_FOUND', 'Không tìm thấy link video');
  }
});
