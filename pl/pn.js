/* Phim Ngắn (phimngan.net) — Bản fix Feed và bóc tách Iframe */
Park.register({
  key: 'phimngan',
  name: 'Phim Ngắn',
  version: '1.0.2',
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
    // Đường dẫn phân trang chuẩn của WP
    const url = page > 1 ? `https://phimngan.net/page/${page}/` : `https://phimngan.net/`;
    const html = await this.http.text(url);
    const doc = Park.html.parse(html);
    const items = [];
    const seen = new Set();
    
    // Quét TẤT CẢ các thẻ a có chứa ảnh (bao quát mọi loại theme)
    const links = doc.querySelectorAll('a[href]');
    for (const a of links) {
      const href = a.getAttribute('href') || '';
      // Bỏ qua các link menu, thể loại, quốc gia
      if (href.includes('/the-loai/') || href.includes('/quoc-gia/') || href.includes('/page/') || href === 'https://phimngan.net/') continue;
      
      const img = a.querySelector('img');
      if (!img) continue; // Chỉ lấy thẻ a có ảnh

      const slug = href.split('/').filter(Boolean).pop();
      if (!slug || seen.has(slug)) continue;
      
      // Ưu tiên lấy alt hoặc title làm tên phim
      let title = img.getAttribute('alt') || a.getAttribute('title') || slug;
      title = title.replace(/(Xem phim|Tập Full|Vietsub)/gi, '').trim();

      seen.add(slug);
      items.push({
        id: slug,
        title: title,
        cover: img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('src') || '',
        mediaKind: 'video'
      });
    }
    
    // Nếu mảng rỗng, thử fallback tìm thẻ article
    if (items.length === 0) {
      const articles = doc.querySelectorAll('article');
      for (const el of articles) {
        const a = el.querySelector('a[href]');
        const img = el.querySelector('img');
        if (!a || !img) continue;
        const href = a.getAttribute('href') || '';
        const slug = href.split('/').filter(Boolean).pop();
        if (!slug || seen.has(slug)) continue;
        seen.add(slug);
        items.push({
          id: slug,
          title: img.getAttribute('alt') || slug,
          cover: img.getAttribute('data-src') || img.getAttribute('src') || '',
          mediaKind: 'video'
        });
      }
    }

    const hasNext = !!doc.querySelector('.pagination .next, a.next, a[rel="next"]');
    return { items, hasNext };
  },

  async detail(value) {
    const id = value.trim();
    const url = `https://phimngan.net/${id}`;
    const html = await this.http.text(url);
    const doc = Park.html.parse(html);

    const cover = doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
    const title = doc.querySelector('h1')?.textContent.trim().replace(/(Xem phim|Tập Full|Vietsub)/gi, '').trim() || id;
    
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
    
    let iframeUrl = '';
    const doc = Park.html.parse(html);
    const iframe = doc.querySelector('iframe[src]');
    if (iframe) {
      iframeUrl = iframe.getAttribute('src');
    }

    // Nếu có iframe, tao sẽ gọi request vào tận bên trong iframe đó
    if (iframeUrl) {
      // Đảm bảo url iframe là tuyệt đối
      if (iframeUrl.startsWith('//')) iframeUrl = 'https:' + iframeUrl;
      
      try {
        const iframeHtml = await this.http.text(iframeUrl);
        
        // Tìm link m3u8
        const m3u8Match = iframeHtml.match(/(https?:\/\/[^\s"']+\.m3u8[^\s"']*)/i);
        if (m3u8Match) {
          return [{ quality: 0, label: 'Vietsub', url: m3u8Match[1], format: 'hls' }];
        }
        
        // Tìm link mp4
        const mp4Match = iframeHtml.match(/(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i);
        if (mp4Match) {
          return [{ quality: 0, label: 'Vietsub', url: mp4Match[1], format: 'mp4' }];
        }
      } catch (e) {
        // Nếu request iframe lỗi, trả về link iframe cho WebView
        return [{ quality: 0, label: 'Iframe Player', url: iframeUrl, format: 'iframe' }];
      }
    }

    // Trường hợp không có iframe mà link nằm thẳng trong HTML
    const directM3u8 = html.match(/(https?:\/\/[^\s"']+\.m3u8[^\s"']*)/i);
    if (directM3u8) return [{ quality: 0, label: 'Vietsub', url: directM3u8[1], format: 'hls' }];
    
    const directMp4 = html.match(/(https?:\/\/[^\s"']+\.mp4[^\s"']*)/i);
    if (directMp4) return [{ quality: 0, label: 'Vietsub', url: directMp4[1], format: 'mp4' }];

    throw Park.error('NOT_FOUND', 'Không tìm thấy link video');
  }
});
