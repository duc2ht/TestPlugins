Park.register({
  key: 'phimngan',
  name: 'Phim Ngắn',
  version: '1.0.0',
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
    const url = `https://phimngan.net/?page=${page}`;
    const html = await this.http.text(url);
    const doc = Park.html.parse(html);
    const items = [];
    // Quét các thẻ phim phổ biến
    const nodes = doc.querySelectorAll('a[href*="/"]');
    const seen = new Set();
    for (const el of nodes) {
      const href = el.getAttribute('href') || '';
      if (href.includes('/the-loai/') || href.includes('/quoc-gia/') || href === '/') continue;
      const slug = href.split('/').filter(Boolean).pop();
      if (!slug || seen.has(slug)) continue;
      
      const img = el.querySelector('img');
      const title = el.querySelector('h3, .title')?.textContent.trim() || slug;
      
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
    return { items, hasNext: items.length > 0 };
  },

  async detail(value) {
    const id = value.trim();
    const url = `https://phimngan.net/${id}`;
    const html = await this.http.text(url);
    const doc = Park.html.parse(html);

    const cover = doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
    const title = doc.querySelector('h1')?.textContent.trim() || id;
    
    // Tìm link xem phim
    let watchUrl = url;
    const iframe = doc.querySelector('iframe[src]');
    if (iframe) {
      watchUrl = iframe.getAttribute('src');
    } else {
      // Thử tìm link mp4 trong source
      const mp4Match = html.match(/(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i);
      if (mp4Match) watchUrl = mp4Match[1];
    }

    return {
      id, title, cover, mediaKind: 'video',
      chapters: [{ id: 'full', title: 'Xem Phim' }],
      singleChapterId: 'full'
    };
  },

  async videos(value) {
    const url = `https://phimngan.net/${value}`;
    const html = await this.http.text(url);
    
    // 1. Ưu tiên tìm link MP4 trực tiếp (player app phát được ngay)
    const mp4Match = html.match(/(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i);
    if (mp4Match) {
      return [{ quality: 0, label: 'Full HD', url: mp4Match[1], format: 'mp4' }];
    }
    
    // 2. Tìm link m3u8
    const m3u8Match = html.match(/(https?:\/\/[^\s"']+\.m3u8[^\s"']*)/i);
    if (m3u8Match) {
      return [{ quality: 0, label: 'HLS', url: m3u8Match[1], format: 'hls' }];
    }

    // 3. Fallback: Nếu là iframe (nhúng web khác)
    const doc = Park.html.parse(html);
    const iframe = doc.querySelector('iframe[src]');
    if (iframe) {
      return [{ quality: 0, label: 'Iframe', url: iframe.getAttribute('src'), format: 'iframe' }];
    }

    throw Park.error('NOT_FOUND', 'Không tìm thấy link video');
  }
});
