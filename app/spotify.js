/* Kitaplık: Spotify Web API. Giriş tarayıcıda yapılır (PKCE), uygulama şifreyi hiç görmez ve gizli anahtar taşımaz.
   Her kullanıcı kendi Client ID'sini girer; yenileme anahtarı bu bilgisayarda Windows'un kendi şifrelemesiyle saklanır. */
const http = require('http'), crypto = require('crypto'), fs = require('fs');
const API = 'https://api.spotify.com/v1', ACC = 'https://accounts.spotify.com', PORT = 43821, PATH = '/callback';
const REDIRECT = `http://127.0.0.1:${PORT}${PATH}`, DASH = 'https://developer.spotify.com/dashboard';
const SCOPES = 'playlist-read-private playlist-read-collaborative user-library-read user-read-playback-state user-read-currently-playing user-modify-playback-state';
const b64 = b => b.toString('base64url'), wait = ms => new Promise(r => setTimeout(r, ms));
const fail = code => Object.assign(new Error(code), { code });

module.exports = function ({ file, fetch, shell, safeStorage, log, changed, minimize }) {
  let cfg = { id: '', rt: '', me: null }, at = '', atEnd = 0, refreshing = null, login = null;
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    cfg = { id: j.id || '', me: j.me || null, rt: j.rt ? safeStorage.decryptString(Buffer.from(j.rt, 'base64')) : '' };
  } catch (e) {}
  // şifreleme yoksa anahtar diske yazılmaz, yalnızca uygulama açıkken bellekte durur
  const save = () => { try { fs.writeFileSync(file, JSON.stringify({ id: cfg.id, me: cfg.me, rt: cfg.rt && safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(cfg.rt).toString('base64') : '' })); } catch (e) { log('spotify ayarı yazılamadı ' + e.message); } };
  const status = () => ({ on: !!cfg.rt, id: cfg.id, me: cfg.me, redirect: REDIRECT, busy: !!login });
  const tell = () => changed(status());

  async function token(body) {
    const r = await fetch(ACC + '/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cfg.id, ...body }).toString() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw fail(j.error || 'token ' + r.status);
    at = j.access_token; atEnd = Date.now() + (j.expires_in - 60) * 1000;
    if (j.refresh_token) cfg.rt = j.refresh_token;      // PKCE'de anahtar her yenilemede değişir: hemen kaydedilir
    save();
  }
  // aynı anda gelen istekler tek yenilemeyi paylaşır (yenileme anahtarı bir kez kullanılabilir)
  async function auth() {
    if (!cfg.rt) throw fail('login');
    if (at && Date.now() < atEnd) return at;
    refreshing = refreshing || token({ grant_type: 'refresh_token', refresh_token: cfg.rt }).finally(() => { refreshing = null; });
    try { await refreshing; } catch (e) { if (e.code === 'invalid_grant') { log('spotify girişi sona ermiş'); cfg.rt = ''; at = ''; save(); tell(); throw fail('login'); } throw e; }
    return at;
  }
  async function api(path, opt = {}, again = 0) {
    const r = await fetch(path.startsWith('http') ? path : API + path, { ...opt, headers: { Authorization: 'Bearer ' + await auth(), ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (r.status === 401 && !again) { at = ''; return api(path, opt, 1); }
    if (r.status === 429 && !again) { const s = Number(r.headers.get('retry-after')) || 2; if (s <= 8) { await wait(s * 1000 + 200); return api(path, opt, 1); } throw fail('limit'); }
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
    if (!r.ok) { const er = (j && j.error) || {}; log(`spotify ${r.status} ${path.replace(/^https:\/\/[^/]+/, '').split('?')[0]} ${er.reason || er.message || ''}`); throw Object.assign(fail(er.reason || String(r.status)), { status: r.status }); }
    return j;
  }

  /* ---------- giriş ---------- */
  function connect(id) {
    id = String(id || cfg.id).trim();
    if (!/^[0-9a-f]{32}$/i.test(id)) return Promise.reject(fail('id'));
    if (login) login.stop('iptal');
    return new Promise((ok, no) => {
      const ver = b64(crypto.randomBytes(48)), st = b64(crypto.randomBytes(16));
      let red = REDIRECT, done = false;
      const end = (e) => { if (done) return; done = true; clearTimeout(tm); login = null; setTimeout(() => srv.close(), 300); tell(); e ? no(e) : ok(true); };
      const srv = http.createServer(async (q, s) => {
        const u = new URL(q.url, 'http://127.0.0.1');
        if (u.pathname !== PATH) { s.writeHead(404); return s.end(); }
        const page = (t, d) => { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }); s.end(`<!doctype html><meta charset="utf-8"><title>Ambiyans</title><body style="margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#140d29;color:#fff;font:16px system-ui"><h1 style="font-size:30px;margin:0 0 6px">${t}</h1><p style="margin:0;opacity:.8">${d}</p>`); };
        if (u.searchParams.get('state') !== st) return page('Ambiyans', 'Bu sayfa geçersiz. / This page is not valid.');
        const code = u.searchParams.get('code');
        if (!code) { page('Bağlanılmadı', 'İzin verilmedi. / Not connected.'); return end(fail('denied')); }
        try {
          const old = cfg; cfg = { id, rt: '', me: null };
          try { await token({ grant_type: 'authorization_code', code, redirect_uri: red, code_verifier: ver }); } catch (e) { cfg = old; throw e; }
          const me = await api('/me').catch(() => null); if (me) cfg.me = { id: me.id, name: me.display_name || me.id }; save();
          page('Bağlandı', "Bu sekmeyi kapatıp Ambiyans'a dönebilirsin. / You can close this tab."); log('spotify bağlandı'); end();
        } catch (e) { log('spotify girişi: ' + e.message); page('Bağlanılamadı', "Ambiyans'tan tekrar dene. / Please try again."); end(e); }
      });
      const tm = setTimeout(() => end(fail('zaman')), 5 * 60000);
      const go = () => {
        red = `http://127.0.0.1:${srv.address().port}${PATH}`;
        shell.openExternal(ACC + '/authorize?' + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: red, scope: SCOPES, state: st, code_challenge_method: 'S256', code_challenge: b64(crypto.createHash('sha256').update(ver).digest()) }));
        tell();
      };
      // kapı doluysa boş bir kapı seçilir: Spotify yerel adreste farklı kapıya izin verir
      srv.once('error', () => { srv.once('error', e => end(e)); srv.listen(0, '127.0.0.1', go); });
      login = { stop: c => end(fail(c)) }; srv.listen(PORT, '127.0.0.1', go);
    });
  }
  function logout() { cfg = { id: cfg.id, rt: '', me: null }; at = ''; save(); tell(); return true; }

  /* ---------- kitaplık ---------- */
  const pic = (im, min = 280) => { const a = (im || []).filter(x => x && x.url); if (!a.length) return ''; const big = a.filter(x => !x.width || x.width >= min); return (big.length ? big.reduce((m, x) => (x.width || 1e4) < (m.width || 1e4) ? x : m) : a[0]).url; };
  const track = (t, art) => t && t.uri && t.type !== 'episode' ? { uri: t.uri, t: t.name, a: (t.artists || []).map(x => x.name).join(', '), al: t.album ? t.album.name : '', art: (t.album && pic(t.album.images, 60)) || art || '', big: t.album ? pic(t.album.images) : '', d: Math.round((t.duration_ms || 0) / 1000) } : null;
  const album = b => ({ kind: 'album', id: b.id, uri: b.uri, name: b.name, by: (b.artists || []).map(x => x.name).join(', '), n: b.total_tracks || 0, art: pic(b.images) });
  const list = p => ({ kind: 'list', id: p.id, uri: p.uri, name: p.name, by: (p.owner && p.owner.display_name) || '', mine: !!(cfg.me && p.owner && p.owner.id === cfg.me.id), n: ((p.items || p.tracks || {}).total) || 0, art: pic(p.images) });
  async function all(path, map) { const out = []; for (let u = path, i = 0; u && i < 10; i++) { const j = await api(u); out.push(...(j.items || []).filter(Boolean).map(map)); u = j.next; } return out; }

  const ops = {
    status: async () => status(), connect, logout, cancel: async () => { if (login) login.stop('iptal'); return true; },
    dash: async () => { shell.openExternal(DASH); return true; },
    lists: async () => {
      if (!cfg.me) { const me = await api('/me'); cfg.me = { id: me.id, name: me.display_name || me.id }; save(); }
      const [ls, lk] = await Promise.all([all('/me/playlists?limit=50', list), api('/me/tracks?limit=1').catch(() => null)]);
      return [{ kind: 'liked', id: 'liked', uri: '', name: '', by: '', mine: true, n: lk ? lk.total : 0, art: '' }, ...ls];
    },
    albums: () => all('/me/albums?limit=50', x => album(x.album)),
    tracks: async ({ kind, id, offset = 0, art }) => {
      const p = kind === 'liked' ? '/me/tracks?' : kind === 'album' ? `/albums/${encodeURIComponent(id)}/tracks?` : `/playlists/${encodeURIComponent(id)}/items?`;
      const j = await api(p + 'limit=50&offset=' + (offset | 0));
      return { total: j.total || 0, next: j.next ? (offset | 0) + 50 : 0, items: (j.items || []).map(x => track(kind === 'album' ? x : x && (x.item || x.track), art)).filter(Boolean) };
    },
    search: async q => {
      const j = await api('/search?' + new URLSearchParams({ q: String(q).slice(0, 200), type: 'track,album,playlist', limit: '10' }));
      const g = k => ((j[k] && j[k].items) || []).filter(Boolean);
      return { tracks: g('tracks').map(x => track(x)).filter(Boolean), sets: [...g('albums').map(album), ...g('playlists').map(list)] };
    },
    // adı ve sanatçısı bilinen albümün Spotify adresi
    album: async ({ t, a }) => (((await api('/search?' + new URLSearchParams({ q: `album:${t} artist:${a}`, type: 'album', limit: '5' }))) || {}).albums || { items: [] }).items.filter(Boolean).map(album),
    play: b => play(b),
    next: async () => { const j = await api('/me/player/queue'); return ((j && j.queue) || []).map(x => track(x)).filter(Boolean); },
    // sıradaki n. şarkıya geç
    skip: async n => { for (let i = 0; i < Math.min(20, n | 0); i++) { await api('/me/player/next', { method: 'POST' }); await wait(180); } return true; },
    queue: async uri => { await onDevice(d => api('/me/player/queue?uri=' + encodeURIComponent(uri) + (d ? '&device_id=' + d : ''), { method: 'POST' })); return true; },
  };
  // çalan cihaz yoksa bu bilgisayardaki Spotify seçilir; kapalıysa açılır ve hazır olması beklenir
  async function device() {
    const pick = async () => { const d = ((await api('/me/player/devices')) || {}).devices || [], ok = d.filter(x => x.id && !x.is_restricted); return ok.find(x => x.is_active) || ok.find(x => x.type === 'Computer') || ok[0]; };
    let d = await pick(); if (d) return d.id;
    await shell.openExternal('spotify:').catch(() => {});
    for (let i = 0; i < 12; i++) { await wait(1000); if (i === 1) minimize(); d = await pick(); if (d) return d.id; }
    throw fail('cihaz');
  }
  async function onDevice(f) { try { return await f(''); } catch (e) { if (e.status !== 404) throw e; return f(await device()); } }
  async function play({ ctx, uri, uris }) {
    const body = ctx ? { context_uri: ctx, ...(uri ? { offset: { uri } } : {}) } : { uris: (uris || [uri]).slice(0, 100) };
    await onDevice(d => api('/me/player/play' + (d ? '?device_id=' + d : ''), { method: 'PUT', body: JSON.stringify(body) }));
    return true;
  }
  // arayüze hata nesnesi yerine kısa kod gider
  return { run: async (op, a) => { if (!Object.prototype.hasOwnProperty.call(ops, op)) return { error: 'op' }; try { return { ok: await ops[op](a) }; } catch (e) { return { error: e.code || (/abort|timeout|fetch|net::/i.test(e.name + e.message) ? 'ag' : 'hata') }; } }, status, REDIRECT };
};
