/* lvguodjj.com：站点数据全部来自同源 JSON 接口 /api/v1/page?path=，
   播放地址来自 /api/v1/play/{视频 id}/{集数}.m3u8（AES-128 加密，密钥为清单内相对地址）。
   站点同一套模板还挂在多个镜像域名下，换域名只需改 BASE 与 domains。 */
const BASE = 'https://lvguodjj.com';
const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
const CATEGORIES = [
  {value: 'yuandou', label: '成人短剧'},
  {value: 'aiman-manju', label: '漫剧'},
  {value: 'aiman-kongbu-guaitan', label: '恐怖怪谈'},
  {value: 'aiman-kongbu-gushi', label: '恐怖故事'},
  {value: 'real', label: '真人短剧'},
  {value: 'cbdj', label: '擦边短剧'},
  {value: 'mgdj', label: '魔改短剧'},
];

function validSlug(value) {
  const id = String(value ?? '').trim().replace(/\.html$/, '');
  if (!SLUG.test(id)) throw Park.error('NOT_FOUND', '作品地址无效');
  return id;
}

function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}

function pageOf(value) {
  if (value === undefined || value === null || value === '') return 1;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 10000) throw Park.error('CONFIG', '页码无效');
  return n;
}

function httpError(res) {
  if (res.status === 404) return Park.error('NOT_FOUND', '作品不存在或已下架');
  if (res.status === 403 || res.status === 451) return Park.error('BLOCKED', '站点拒绝访问');
  return Park.error('HTTP', '站点返回 HTTP {status}', {status: res.status, params: {status: res.status}});
}

async function loadPage(http, path) {
  const res = await http.get(BASE + '/api/v1/page?path=' + encodeURIComponent(path));
  if (!res.ok) throw httpError(res);
  const body = typeof res.body === 'string' ? res.body : String(res.body ?? '');
  if (body.length > 4 * 1024 * 1024) throw Park.error('PARSE', '站点返回的数据过大');
  let data;
  try {
    data = JSON.parse(body);
  } catch (_) {
    throw Park.error('PARSE', '站点返回了无效数据');
  }
  if (!data || typeof data !== 'object') throw Park.error('PARSE', '站点返回了无效数据');
  if (data.page === 'error') {
    const code = data.error && data.error.code;
    if (code === 'not_found') throw Park.error('NOT_FOUND', '作品不存在或已下架');
    throw Park.error('PARSE', '站点返回了错误页面');
  }
  const payload = data.data;
  if (!payload || typeof payload !== 'object') throw Park.error('PARSE', '站点返回了无效数据');
  return payload;
}

function coverOf(raw) {
  const url = typeof raw === 'string' ? raw : '';
  return /^https:\/\/[^\s]+$/i.test(url) ? url : '';
}

function toItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title ?? '').trim();
  let slug = String(raw.slug ?? '').trim().replace(/\.html$/, '');
  if (!slug && typeof raw.watchUrl === 'string') {
    slug = raw.watchUrl.split('/watch/details/')[1]?.replace(/\.html$/, '') ?? '';
  }
  if (!SLUG.test(slug) || !title) return null;
  const w = Number(raw.coverWidth), h = Number(raw.coverHeight);
  const item = {
    id: slug,
    title,
    cover: coverOf(raw.cover),
    mediaKind: 'video',
  };
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) item.coverAspect = w / h;
  const subtitle = String(raw.episodeText ?? '').trim() || String(raw.channel ?? '').trim();
  if (subtitle) item.subtitle = subtitle;
  const published = String(raw.publishDate ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(published)) item.uploaded = published;
  return item;
}

function listOf(payload) {
  const list = payload.list;
  const raw = Array.isArray(list) ? list : (list && Array.isArray(list.items) ? list.items : []);
  return raw.map(toItem).filter(Boolean);
}

Park.register({
  key: 'lvguodjj',
  name: 'lvguodjj.com',
  version: '0.0.2',
  minAppVersion: '0.13.6',
  type: 'video',
  category: 'aiDrama',
  color: '#E5355F',
  description: 'AI 短剧、漫剧与真人短剧，分集在线播放',
  homepage: BASE + '/',
  domains: ['lvguodjj.com'],
  language: 'zh',
  linkPatterns: ['lvguodjj\\.com/(?:watch|series)/details/([a-z0-9-]+?)(?:\\.html)?(?:[?#]|$)'],
  idPattern: '^[a-z0-9][a-z0-9-]{0,119}$',
  idExample: 'dafengdagengren-tb',
  network: {mode: 'auto', vpnHint: true},
  media: {mode: 'native', scope: 'session', origin: BASE},
  defaultFeed: 'recommend',
  feeds: [
    {key: 'recommend', label: '推荐'},
    {key: 'hot', label: '热门'},
    {key: 'category', label: '分类', options: [
      {key: 'category', label: '分类', type: 'select', default: 'yuandou',
        values: CATEGORIES.map(c => ({value: c.value, label: c.label}))},
    ]},
  ],
  searchHint: '输入剧名关键词，例如：大奉',

  async feed(key, req) {
    const page = pageOf(req?.page);
    const options = req?.options ?? {};
    let path;
    if (key === 'recommend') {
      path = page === 1 ? '/' : `/page/${page}/`;
    } else if (key === 'hot') {
      path = page === 1 ? '/?sort=SORT_VIEW' : `/page/${page}/?sort=SORT_VIEW`;
    } else if (key === 'category') {
      const category = String(options.category ?? 'yuandou');
      if (!CATEGORIES.some(c => c.value === category)) throw Park.error('CONFIG', '未知分类');
      path = page === 1 ? `/category/${category}/` : `/category/${category}/page/${page}/`;
    } else {
      throw Park.error('CONFIG', '未知列表');
    }
    const payload = await loadPage(this.http, path);
    const items = listOf(payload);
    const pagination = payload.pagination ?? {};
    const totalPages = positiveInt(pagination.totalPages, 0);
    return {
      items,
      page,
      hasNext: page < totalPages || Boolean(pagination.nextUrl),
      total: positiveInt(pagination.totalCount, undefined),
    };
  },

  async search(req) {
    const keyword = String(req?.keyword ?? '').trim();
    if (!keyword) throw Park.error('CONFIG', '请输入搜索关键词');
    if (keyword.length > 100) throw Park.error('CONFIG', '关键词过长');
    const page = pageOf(req?.page);
    const query = '?keyword=' + encodeURIComponent(keyword);
    const path = page === 1 ? '/search/' + query : `/search/page/${page}/` + query;
    const payload = await loadPage(this.http, path);
    const items = listOf(payload);
    const pagination = payload.pagination ?? {};
    const totalPages = positiveInt(pagination.totalPages, 0);
    return {
      items,
      page,
      hasNext: page < totalPages,
      total: positiveInt(pagination.totalCount, undefined),
    };
  },

  async detail(id) {
    const slug = validSlug(id);
    const payload = await loadPage(this.http, `/watch/details/${slug}.html`);
    const item = payload.item;
    if (!item || !item.title) throw Park.error('NOT_FOUND', '作品不存在或已下架');
    const episodes = Array.isArray(payload.episodes) ? payload.episodes : [];
    const chapters = episodes
      .filter(ep => Number.isSafeInteger(Number(ep.seq)) && Number(ep.seq) > 0)
      .map(ep => ({
        id: String(Number(ep.seq)),
        title: String(ep.playerLabel ?? ep.title ?? `第${ep.seq}集`).trim() || `第${ep.seq}集`,
      }));
    const related = (Array.isArray(payload.guess) ? payload.guess : [])
      .map(toItem).filter(Boolean).slice(0, 24);
    const result = {
      id: slug,
      title: String(item.title).trim(),
      cover: coverOf(item.cover) || coverOf(payload.videoCover),
      url: `${BASE}/watch/details/${slug}.html`,
      description: String(item.description ?? '').trim(),
      mediaKind: 'video',
      authors: [],
      chapters: chapters.length ? chapters : null,
      related,
    };
    if (!chapters.length) result.singleChapterId = '_';
    return result;
  },

  async videos(id, episodeId = '_') {
    const slug = validSlug(id);
    const payload = await loadPage(this.http, `/watch/details/${slug}.html`);
    const item = payload.item ?? {};
    const videoId = String(item.id ?? '').trim();
    if (!/^[a-z0-9]{16,32}$/.test(videoId)) throw Park.error('PARSE', '作品标识无效');
    const episodes = Array.isArray(payload.episodes) ? payload.episodes : [];
    const seq = String(episodeId === '_' || episodeId == null || episodeId === ''
      ? (episodes[0]?.seq ?? 1)
      : episodeId);
    if (!/^[1-9][0-9]{0,3}$/.test(seq)) throw Park.error('CONFIG', '分集编号无效');
    const episode = episodes.find(ep => String(ep.seq) === seq);
    if (!episode) throw Park.error('NOT_FOUND', '该集不存在');
    if (episode.free === false && Number(episode.payPrice ?? 0) > 0) {
      throw Park.error('LOGIN_REQUIRED', '该集需要在原站解锁后播放');
    }
    return [{
      url: `${BASE}/api/v1/play/${videoId}/${seq}.m3u8`,
      format: 'hls',
      quality: 720,
      label: '原画',
      preferred: true,
      headers: {Referer: `${BASE}/watch/details/${slug}.html`},
    }];
  },
});
