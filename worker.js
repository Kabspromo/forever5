const entryPrefix = 'wish-entry:';
const maxMediaSize = 12 * 1024 * 1024;
const mediaPath = '/api/wishes/media/';

async function listWishes(kv) {
  const recent = await kv.list({ prefix: entryPrefix, limit: 100 });
  const keys = recent.keys.map(item => item.name);
  if (keys.length < 100) {
    const legacy = await kv.get('birthday-wish-ids', 'json');
    if (Array.isArray(legacy)) {
      keys.push(...legacy.slice(0, 100 - keys.length).map(id => 'birthday-wish:' + id));
    }
  }
  const values = keys.length ? await kv.get(keys, 'json') : new Map();
  return Response.json({ wishes: keys.map(key => values.get(key)).filter(Boolean) }, {
    headers: { 'Cache-Control': 'no-store' }
  });
}

async function saveWish(request, env) {
  if (Number(request.headers.get('Content-Length')) > maxMediaSize + 65536) {
    return new Response('Recording is too large.', { status: 413 });
  }
  let form;
  try { form = await request.formData(); }
  catch { return new Response('Invalid form submission.', { status: 400 }); }

  const name = String(form.get('name') || '').trim().slice(0, 40);
  const message = String(form.get('message') || '').trim().slice(0, 1000);
  const type = form.get('type') || 'text';
  const media = form.get('media');
  if (!name || !['audio', 'video', 'text'].includes(type)) {
    return new Response('Name and wish type are required.', { status: 400 });
  }
  if (type === 'text' && (!message || media)) {
    return new Response('A written message is required.', { status: 400 });
  }
  const id = crypto.randomUUID();
  let mediaUrl = null;
  if (type !== 'text') {
    if (!(media instanceof File) || !media.size) return new Response('A recording is required.', { status: 400 });
    if (media.size > maxMediaSize) return new Response('Recording is too large.', { status: 413 });
    const mime = media.type.split(';')[0].trim().toLowerCase();
    const [kind, format] = mime.split('/');
    if (kind !== type || !['webm', 'mp4', 'ogg'].includes(format)) return new Response('Unsupported recording.', { status: 415 });
    const key = 'wishes/' + id + '.' + format;
    if (env.WISHES_MEDIA) {
      await env.WISHES_MEDIA.put(key, media.stream(), { httpMetadata: { contentType: mime } });
    } else {
      await env.WISHES_KV.put('media:' + key, await media.arrayBuffer(), { metadata: { contentType: mime } });
    }
    mediaUrl = mediaPath + encodeURIComponent(key);
  }
  const now = Date.now();
  const wish = { id, name, message, type, mediaUrl, createdAt: new Date(now).toISOString() };
  // Reverse chronological keys allow parallel submissions without rewriting a shared index.
  const key = entryPrefix + String(9999999999999 - now).padStart(13, '0') + ':' + id;
  await env.WISHES_KV.put(key, JSON.stringify(wish));
  return Response.json(wish, { status: 201 });
}

async function getMedia(path, env) {
  let key;
  try { key = decodeURIComponent(path.slice(mediaPath.length)); }
  catch { return new Response('Not found.', { status: 404 }); }
  if (!/^wishes\/[a-f0-9-]{36}\.(?:webm|mp4|ogg)$/.test(key)) return new Response('Not found.', { status: 404 });
  const headers = new Headers({ 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  if (env.WISHES_MEDIA) {
    const object = await env.WISHES_MEDIA.get(key);
    if (object) {
      object.writeHttpMetadata(headers);
      return new Response(object.body, { headers });
    }
  }
  const stored = await env.WISHES_KV.getWithMetadata('media:' + key, 'stream');
  if (!stored.value) return new Response('Not found.', { status: 404 });
  headers.set('Content-Type', stored.metadata.contentType);
  return new Response(stored.value, { headers });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/wishes') {
      if (request.method === 'GET') return listWishes(env.WISHES_KV);
      if (request.method === 'POST') return saveWish(request, env);
      return new Response('Method not allowed.', { status: 405, headers: { Allow: 'GET, POST' } });
    }
    if (pathname.startsWith(mediaPath) && request.method === 'GET') return getMedia(pathname, env);
    return env.ASSETS.fetch(request);
  }
};
