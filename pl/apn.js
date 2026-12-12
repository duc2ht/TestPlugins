/* Phim Ngắn (phimngan.net) — Sử dụng Public API chính thức */
Park.register({
  key: 'phimngan',
  name: 'Phim Ngắn',
  version: '2.0.0',
  minAppVersion: '0.13.6',
  type: 'video',
  category: 'shortvideo',
  language: 'vi',
  homepage: 'https://phimngan.net/',
  domains: ['phimngan.net', 'api.phimngan.net'],
  network: { mode: 'native' },
  media: { mode: 'native' },
  linkPatterns: ['phimngan\\.net/([\\w-]+)'],
  idPattern: '^[\\w-]+$',
  imageHeaders: { Referer: 'https://phimngan.net/' },
  browseLayout: 'grid',
  defaultFeed: 'moi-cap-nhat',
  feeds: [{ key: 'moi-cap-nhat', label: 'Mới cập nhật' }],

  API_BASE: 'https://api.phimngan.net',

  async feed(key, { page = 1 } = {}) {
    const limit = 36;
    const offset = (page - 1) * limit;
    const url = `${this.API_BASE}/api/videos?view=card&limit=${limit}&offset=${offset}`;
    
    const res = await this.http.get(url);
    const data = this.bodyJson(res);
    
    if (!Array.isArray(data)) return { items: [], hasNext: false };

    const items = data.map(item => ({
      id: item.slug, // Dùng slug làm id để gọi detail
      title: item.title,
      cover: item.poster_url || item.poster_url_hd || '',
      mediaKind: 'video',
      // Có thể lưu sẵn manifest_url_vietsub nếu muốn, nhưng detail sẽ lấy lại cho chắc
    }));

    return {
      items,
      hasNext: data.length >= limit // Nếu trả về đủ limit thì còn trang sau
    };
  },

  async detail(value) {
    const slug = value.trim();
    // Gọi API chi tiết bằng slug
    const url = `${this.API_BASE}/api/videos/${slug}`;
    const res = await this.http.get(url);
    const data = this.bodyJson(res);

    if (!data || !data.id) {
      throw Park.error('NOT_FOUND', 'Không tìm thấy phim');
    }

    return {
      id: data.slug || slug,
      title: data.title,
      cover: data.poster_url || data.poster_url_hd || '',
      description: data.description || data.synopsis_short || '',
      // Phim ngắn thường chỉ có 1 tập, hoặc API trả về total_episodes
      // Ta để singleChapterId để app hiện nút Play ngay
      chapters: null,
      singleChapterId: 'full',
      mediaKind: 'video',
    };
  },

  async videos(value) {
    const slug = value.trim();
    const url = `${this.API_BASE}/api/videos/${slug}`;
    const res = await this.http.get(url);
    const data = this.bodyJson(res);

    if (!data) {
      throw Park.error('NOT_FOUND', 'Không tìm thấy phim');
    }

    // API trả về manifest_url_vietsub trực tiếp trong object Video
    const hlsUrl = data.manifest_url_vietsub || data.manifest_url_thuyet_minh;

    if (!hlsUrl) {
      throw Park.error('PARSE', 'Không tìm thấy link video');
    }

    // Trả về link HLS cho ExoPlayer
    return [{
      quality: 0,
      label: 'Vietsub',
      url: hlsUrl,
      format: 'hls'
    }];
  }
});
