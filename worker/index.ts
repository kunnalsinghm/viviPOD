type Env = { DB: D1Database; MEDIA: R2Bucket; ADMIN_PASSWORD?: string };
const AUDIO = ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/ogg', 'audio/flac'];
const IMAGE = ['image/jpeg', 'image/png', 'image/webp'];
const fail = (status: number, error: string) => Response.json({ error }, { status });

const enc = new TextEncoder();
const hmacKey = (secret: string) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const sign = async (secret: string, data: string) =>
  [...new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(data)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function isAdmin(req: Request, env: Env) {
  const m = /(?:^|; )session=(\d+)\.([0-9a-f]{64})/.exec(req.headers.get('Cookie') ?? '');
  if (!m || !env.ADMIN_PASSWORD || Number(m[1]) < Date.now()) return false;
  const mac = new Uint8Array(m[2].match(/../g)!.map((h) => parseInt(h, 16)));
  return crypto.subtle.verify('HMAC', await hmacKey(env.ADMIN_PASSWORD), mac, enc.encode(m[1]));
}

const cookie = (req: Request, value: string, age: number) =>
  `session=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;

async function login(req: Request, env: Env) {
  const secret = env.ADMIN_PASSWORD;
  if (!secret || secret.length < 12) return fail(503, 'Set ADMIN_PASSWORD (12 or more characters) first');
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local', since = Date.now() - 15 * 60e3;
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_fails WHERE ip = ? AND at > ?').bind(ip, since).first<{ n: number }>();
  if (row!.n >= 5) return fail(429, 'Too many tries. Wait 15 minutes.');
  const { password } = await req.json<{ password?: string }>();
  if ((await sign(String(password), 'login')) !== (await sign(secret, 'login'))) {
    await env.DB.prepare('INSERT INTO login_fails (ip, at) VALUES (?, ?)').bind(ip, Date.now()).run();
    return fail(401, 'Wrong password');
  }
  const exp = String(Date.now() + 8 * 3600e3);
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie(req, `${exp}.${await sign(secret, exp)}`, 8 * 3600) } });
}

async function media(req: Request, env: Env, key: string, type: string) {
  const head = await env.MEDIA.head(key);
  if (!head) return fail(404, 'File missing');
  const size = head.size;
  const headers = new Headers({ 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' });
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('Range') ?? '');
  let start = 0, end = size - 1, status = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); }
    else start = Math.max(0, size - Number(m[2]));
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    status = 206;
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  headers.set('Content-Length', String(end - start + 1));
  const obj = await env.MEDIA.get(key, { range: { offset: start, length: end - start + 1 } });
  return new Response(obj!.body, { status, headers });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname, searchParams: q } = new URL(req.url);
    const admin = pathname.startsWith('/api/admin/');
    // a custom header forces a CORS preflight, which blocks cross-site writes
    if (admin && req.method !== 'GET' && req.headers.get('X-Admin') !== '1') return fail(403, 'Forbidden');
    if (req.method === 'POST' && pathname === '/api/admin/login') return login(req, env);
    if (req.method === 'POST' && pathname === '/api/admin/logout') return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie(req, '', 0) } });
    if (admin && !(await isAdmin(req, env))) return fail(401, 'Please sign in');
    const [, , a, b, c] = pathname.split('/'); // /api/{a}/{b}/{c}

    if (req.method === 'GET' && (pathname === '/api/songs' || pathname === '/api/admin/songs')) {
      const { results } = await env.DB.prepare(`SELECT * FROM songs ${admin ? '' : 'WHERE published = 1'} ORDER BY title`).all();
      return Response.json(results);
    }
    const kind = admin ? b : a, id = admin ? c : b;
    if (req.method === 'GET' && (kind === 'media' || kind === 'art') && id) {
      const s = await env.DB.prepare('SELECT * FROM songs WHERE id = ?').bind(id).first<{ type: string; art_type: string | null; published: number }>();
      if (!s || (!admin && !s.published) || (kind === 'art' && !s.art_type)) return fail(404, 'Not found');
      return media(req, env, `${kind}/${id}`, kind === 'art' ? s.art_type! : s.type);
    }
    if (!admin) return fail(404, 'Not found');

    const type = req.headers.get('Content-Type') ?? '';
    const size = Number(req.headers.get('Content-Length'));
    if (req.method === 'POST' && b === 'songs') {
      const title = q.get('title')?.trim(), artist = q.get('artist')?.trim() || 'Unknown Artist', album = q.get('album')?.trim() || 'Unknown Album';
      if (!title || !AUDIO.includes(type) || !size || size > 50e6 || !req.body) return fail(400, 'Need a title and an audio file up to 50 MB');
      const newId = crypto.randomUUID();
      await env.MEDIA.put(`media/${newId}`, req.body);
      await env.DB.prepare('INSERT INTO songs (id,title,artist,album,type,size) VALUES (?,?,?,?,?,?)').bind(newId, title, artist, album, type, size).run();
      return Response.json({ id: newId }, { status: 201 });
    }
    if (req.method === 'PUT' && b === 'art' && c) {
      if (!IMAGE.includes(type) || !size || size > 5e6 || !req.body) return fail(400, 'Cover must be JPG, PNG or WebP up to 5 MB');
      if (!(await env.DB.prepare('SELECT id FROM songs WHERE id = ?').bind(c).first())) return fail(404, 'Not found');
      await env.MEDIA.put(`art/${c}`, req.body);
      await env.DB.prepare('UPDATE songs SET art_type = ? WHERE id = ?').bind(type, c).run();
      return Response.json({ ok: true });
    }
    if (req.method === 'PATCH' && b === 'songs' && c) {
      const body = await req.json<{ published?: boolean; title?: string; artist?: string; album?: string }>();
      const sets: string[] = [], vals: (string | number)[] = [];
      for (const k of ['title', 'artist', 'album'] as const) {
        if (body[k] === undefined) continue;
        const v = String(body[k]).trim();
        if (!v || v.length > 200) return fail(400, `${k} must be 1 to 200 characters`);
        sets.push(`${k} = ?`); vals.push(v);
      }
      if (body.published !== undefined) { sets.push('published = ?'); vals.push(body.published ? 1 : 0); }
      if (!sets.length) return fail(400, 'Nothing to change');
      await env.DB.prepare(`UPDATE songs SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, c).run();
      return Response.json({ ok: true });
    }
    if (req.method === 'DELETE' && b === 'songs' && c) {
      await env.DB.prepare('DELETE FROM songs WHERE id = ?').bind(c).run();
      await env.MEDIA.delete([`media/${c}`, `art/${c}`]);
      return Response.json({ ok: true });
    }
    return fail(404, 'Not found');
  },
};
