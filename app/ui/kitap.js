/* Büyük pencere: sol menü, çalan şarkı, Kitaplık (kapak akışı, arama), hızlı ayar panelleri */
{
  const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.8S3 15.600 3 9.100A4.900 4.900 0 0 1 12 6.500a4.900 4.900 0 0 1 9 2.600c0 6.500-9 11.700-9 11.700z"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24"><path d="M7.500 4.600v14.800L19.500 12z"/></svg>', QUEUE = '<svg viewBox="0 0 24 24"><path d="M3 6h13M3 12h8M3 18h8M17 12v8M13 16h8"/></svg>';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const bg = u => u ? `url("${u.replace(/["\\\n]/g, '')}")` : '';
  $('#bMin').innerHTML = ICON.min; $('#bX').innerHTML = ICON.x;
  $('#bMin').onclick = () => A.cmd('minKitap'); $('#bX').onclick = () => A.cmd('closeKitap'); $('#bSade').onclick = () => A.cmd('sade'); $('#look').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.v === '0') A.cmd('sade'); };
  bindCommon(); volWheel($('.pb')); volWheel($('.now'));
  let tt; const say = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3000); };
  A.on('toast', say);
  const ERR = {
    ag: 'İnternete ulaşılamadı', limit: 'Spotify kısa süre beklemeni istiyor, birazdan tekrar dene', PREMIUM_REQUIRED: 'Bunun için Spotify Premium gerekiyor', cihaz: "Spotify açılamadı. Spotify'ı açıp tekrar dene",
    id: 'Client ID 32 harf ve rakamdan oluşur, tekrar kopyala', denied: 'Spotify sayfasında izin verilmedi', zaman: 'Süre doldu, tekrar dene', invalid_client: 'Spotify bu Client ID değerini tanımadı', invalid_grant: 'Giriş tamamlanamadı, tekrar dene',
    403: 'Spotify buna izin vermedi',
  };
  const errText = c => T(ERR[c] || 'Bir sorun oldu, tekrar dene');
  async function call(op, a) { const r = await A.sp(op, a); if (r.error === 'login') show(await A.sp('status').then(x => x.ok)); if (r.error === 'link') throw r.text; if (r.error) throw r.error; return r.ok; }
  const act = p => p.catch(c => { if (c !== 'login') say(errText(c)); });

  /* ---------- hangi ekran ---------- */
  let st = null; const store = {}, cache = new Map(), q = $('#q');
  // m: cal (çalan şarkı) | akis | ara | gir (Kitaplık'ın halleri). Kitaplık kaldığı yerden açılır
  let md = '', kitapMd = 'akis';
  const mode = m => {
    if (m !== 'cal') kitapMd = m; if (md === m) return; md = m; const B = document.body;
    B.classList.remove('s-cal', 's-akis', 's-ara', 's-gir'); B.classList.add('s-' + m); setTimeout(motionRun, 0);
    $('#nav').hidden = m === 'gir' || m === 'cal'; $('#navC').hidden = m !== 'cal';
    $('#gCal').toggleAttribute('aria-current', m === 'cal'); $('#gKit').toggleAttribute('aria-current', m !== 'cal'); for (const b of [$('#gCal'), $('#gKit')]) if (b.hasAttribute('aria-current')) b.setAttribute('aria-current', 'page');
    if (m === 'cal') loadQueue(); else measure();
  };
  const where = c => { const w = c ? 'cal' : 'kitap'; if (S.settings.bigPage !== w) A.cmd('set', { k: 'bigPage', v: w }); };
  const goCal = () => { closePan(); mode('cal'); where(true); }, goKit = () => { closePan(); if (!st) return; if (!loaded) source(st.on ? 'lists' : 'mine'); else mode(kitapMd === 'cal' ? 'akis' : kitapMd); where(false); };
  $('#gCal').onclick = goCal; $('#gKit').onclick = goKit; $('#bWho').onclick = () => md === 'cal' ? goKit() : goCal();
  let loaded = false;                 // kapaklar ancak Kitaplık ilk açılınca indirilir
  function show(s) {
    const was = st && st.on, first = !st; st = s; if (!s) return; document.body.classList.toggle('bagli', s.on);
    q.placeholder = T(s.on ? 'Şarkı, albüm ara' : 'Liste linki yapıştır'); q.setAttribute('aria-label', q.placeholder);
    $('#gUri').textContent = s.redirect; if (s.id && !$('#gId').value) $('#gId').value = s.id;
    const b = $('#gGo'); b.textContent = T(s.busy ? 'Tarayıcıda onay bekleniyor…' : 'Bağlan');
    $('#spNote').textContent = s.on ? (s.me ? s.me.name + ' · ' : '') + T('bağlı') : T('Bütün listelerin ve arama için'); $('#bSp').textContent = T(s.on ? 'Bağlantıyı kes' : 'Bağlan');
    if (s.on ? !was : first || was) {
      Object.keys(store).forEach(k => delete store[k]); cache.clear(); loaded = false;
      if (first && (S.settings.bigPage || 'cal') === 'cal') mode('cal');   // Spotify bağlı olmasa da dolu bir sayfayla açılır
      else if (md === 'cal' && !first) loadQueue(); else source(s.on ? 'lists' : 'mine');
    }
  }
  // giriş yapılmamışken bir şey giriş isterse
  $('#bCon').onclick = () => { mode('gir'); }; $('#gX').innerHTML = ICON.x; $('#gX').onclick = () => { A.sp('cancel'); source('mine'); };
  // Spotify sayfasından dönünce kopyalanan Client ID kendiliğinden yazılır
  addEventListener('focus', async () => { if (!document.body.classList.contains('s-gir') || $('#gId').value) return; const c = (await A.sp('clip')).ok; if (c) { $('#gId').value = c; $('#gId').classList.add('ok'); $('#gGo').focus(); } });
  A.on('sp', show);
  $('#gDash').onclick = () => A.sp('dash');
  $$('[data-cp]').forEach(b => b.onclick = async () => { await A.sp('copy', b.previousElementSibling.textContent); b.textContent = T('Kopyalandı'); setTimeout(() => b.textContent = T('Kopyala'), 1500); });
  $('#gGo').onclick = async () => { $('#gEr').textContent = ''; const r = await A.sp('connect', $('#gId').value); if (r.error && r.error !== 'iptal') $('#gEr').textContent = errText(r.error); };
  $('#gId').onkeydown = e => { if (e.key === 'Enter') $('#gGo').click(); };

  /* ---------- kapak akışı ----------
     pos sürekli bir sayı (hangi kapak ortada); hedefe yaylanarak gider. Yalnızca ekrandaki kapaklar sayfada durur,
     hareket bitince döngü tamamen durur. */
  const stage = $('#stage'), cards = new Map(), SPAN = 5;
  let items = [], src = '', pos = 0, goal = 0, vel = 0, raf = 0, last = 0, cur = -1, wrap = false, W = 280, gapW = 118;
  const mod = i => wrap ? ((i % items.length) + items.length) % items.length : i;
  const clamp = v => wrap ? v : Math.max(0, Math.min(items.length - 1, v));
  const title = x => x.kind === 'liked' ? T('Beğenilen Şarkılar') : x.name;
  function card(i) {
    const x = items[mod(i)], b = el('button', 'cv' + (x.kind === 'liked' ? ' liked' : '')); b.setAttribute('aria-label', title(x)); b.dataset.i = i;
    if (x.kind === 'liked') b.innerHTML = HEART;
    else if (x.art) { const im = new Image(); im.draggable = false; im.alt = ''; im.onload = () => im.classList.add('ok'); im.src = x.art; b.append(im); }
    else b.append(el('span', 'nmx', x.name));
    const g = el('span', 'go'); g.innerHTML = PLAY; b.append(g);
    if (x.kind === 'rec') { const r = el('span', 'rm'); r.innerHTML = ICON.x; r.title = T('Listeden çıkar'); b.append(r); }
    stage.append(b); return b;
  }
  function draw() {
    const mid = Math.round(pos), seen = new Set();
    for (let i = mid - SPAN; i <= mid + SPAN; i++) {
      if (!wrap && (i < 0 || i >= items.length)) continue;
      const d = i - pos, a = Math.abs(d); if (a > SPAN) continue;
      seen.add(i); let c = cards.get(i); if (!c) cards.set(i, c = card(i));
      const n = Math.max(-1, Math.min(1, d)), t = Math.abs(n);
      c.style.transform = `translateX(${(n * W * .5 + d * gapW).toFixed(1)}px) translateZ(${(-t * 90 - a * 58).toFixed(1)}px) rotateY(${(-n * 44).toFixed(2)}deg)`;
      c.style.zIndex = 100 - Math.round(a * 10); c.style.opacity = Math.max(0, Math.min(1, SPAN - a)).toFixed(2); c.classList.toggle('mid', a < .5); c.tabIndex = a < .5 ? 0 : -1;
    }
    for (const [i, c] of cards) if (!seen.has(i)) { c.remove(); cards.delete(i); }
    const m = items.length ? mod(clamp(mid)) : -1; if (m !== cur) { cur = m; head(); }
  }
  function step(now) {
    const dt = Math.min(.032, (now - last) / 1000 || .016); last = now;
    if (!drag) { vel += ((goal - pos) * 95 - vel * 17) * dt; pos += vel * dt; if (Math.abs(goal - pos) < .002 && Math.abs(vel) < .01) { pos = goal; vel = 0; } }
    draw(); raf = drag || pos !== goal ? requestAnimationFrame(step) : 0;
  }
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
  const to = i => { goal = clamp(i); run(); };
  const measure = () => { if (md === 'cal') return; W = parseFloat(getComputedStyle(stage).height) - 34 || 280; gapW = Math.max(W * .2, Math.min(W * .42, (stage.clientWidth * .58 - W * .8) / 4)); if (items.length && !raf) draw(); };
  addEventListener('resize', measure);
  function clear() { cards.forEach(c => c.remove()); cards.clear(); cur = -1; }
  function setItems(l, at = 0) {
    items = l; clear(); wrap = l.length > SPAN * 2; measure();
    if (!l.length) { $('#hd h1').textContent = ''; $('#hd p').textContent = ''; note($('#grid'), T(src === 'mine' ? 'Dinlediğin albümler burada birikir. Bir liste eklemek için yukarıya Spotify linkini yapıştır' : 'Burada henüz bir şey yok')); return; }
    // açılışta kapaklar yandan akıp gelir ve ortada durur
    goal = at; vel = 0; pos = matchMedia('(prefers-reduced-motion: reduce)').matches ? at : wrap ? at + Math.min(8, l.length - 1) : l.length - 1; draw(); run();
  }
  let wheel = 0, wt;
  stage.addEventListener('wheel', e => {
    e.preventDefault(); if (!items.length) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; wheel += Math.max(-1, Math.min(1, d / 100));
    goal = clamp(goal + Math.max(-1, Math.min(1, d / 100))); run(); clearTimeout(wt); wt = setTimeout(() => { to(Math.abs(wheel) < .5 && Math.abs(wheel) > .05 ? Math.round(goal + Math.sign(wheel) * .4) : Math.round(goal)); wheel = 0; }, 110);
  }, { passive: false });
  let drag = null;
  stage.addEventListener('pointerdown', e => { if (e.button || !items.length) return; drag = { x: e.clientX, p: pos, t: e.timeStamp, lx: e.clientX, v: 0, moved: false, el: e.target.closest('.cv'), rm: !!e.target.closest('.rm') }; vel = 0; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', e => {
    if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 5) { drag.moved = true; stage.classList.add('drag'); }
    const dt = e.timeStamp - drag.t; if (dt > 0) drag.v = drag.v * .6 + (e.clientX - drag.lx) / dt * .4; drag.t = e.timeStamp; drag.lx = e.clientX;
    if (drag.moved) { pos = drag.p - dx / (W * .55); if (!wrap) pos = Math.max(-.4, Math.min(items.length - .6, pos)); run(); }
  });
  const up = e => {
    if (!drag) return; const d = drag; drag = null; stage.classList.remove('drag');
    if (d.moved) { const v = e.timeStamp - d.t > 80 ? 0 : d.v; vel = -v * 1000 / (W * .55); to(Math.round(pos + Math.max(-4, Math.min(4, vel * .28)))); }
    else if (d.rm && d.el.classList.contains('mid')) drop(items[mod(Number(d.el.dataset.i))]);
    else if (d.el && e.type === 'pointerup') pickCard(Number(d.el.dataset.i));
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('click', e => { if (e.detail === 0) { const c = e.target.closest('.cv'); if (c) pickCard(Number(c.dataset.i)); } });   // klavyeden Enter
  function pickCard(i) { if (Math.abs(i - pos) < .5) playSet(items[mod(i)]); else to(i); }

  async function drop(x) { await A.sp('drop', x.id); delete store.mine; const at = Math.max(0, items.indexOf(x) - 1); store.mine = await call('mine').catch(() => []); if (src === 'mine') setItems(store.mine, Math.min(at, Math.max(0, store.mine.length - 1))); }

  /* ---------- ortadaki listenin adı ve şarkıları ---------- */
  let ht, lt, seq = 0, list = null;
  const count = n => n + ' ' + T('şarkı');
  function head() {
    const x = items[cur], h = $('#hd'); clearTimeout(ht); clearTimeout(lt); if (!x) return;
    const put = () => { h.querySelector('h1').textContent = title(x); h.querySelector('p').textContent = [x.kind === 'liked' || x.mine ? '' : x.by, x.n ? count(x.n) : ''].filter(Boolean).join(' · '); h.classList.remove('sw'); };
    h.classList.add('sw'); ht = setTimeout(put, 70);
    lt = setTimeout(() => songs(x), 260);          // hızla geçilen listelerin şarkıları indirilmez
  }
  const key = x => x.kind + x.id;
  function note(box, text, btn) { const m = el('div', 'msg'); m.append(el('div', '', text)); if (btn) m.append(btn); box.classList.remove('grid'); box.replaceChildren(m); }
  async function songs(x) {
    if (list && list.x === x) return;
    const my = ++seq, g = $('#grid'); list = null; $('#scr').scrollTop = 0;
    let c = cache.get(key(x));
    if (!c) {
      const wait = setTimeout(() => { if (my === seq) note(g, T('Şarkılar geliyor…')); }, 250);
      try { c = { ...await call('tracks', { kind: x.kind, id: x.id, art: x.art, uri: x.uri }), at: Date.now() }; cache.set(key(x), c); }
      catch (e) { clearTimeout(wait); if (my !== seq || e === 'login') return; const b = el('button', 'btn main', T('Çal')); b.onclick = () => playSet(x); note(g, e === '403' || e === '404' ? T('Spotify bu listenin şarkılarını göstermiyor ama çalabilirsin') : e === 'yok' ? T("Bu albüm Spotify'da bulunamadı") : errText(e), b); return; }
      clearTimeout(wait); if (my !== seq) return;
    }
    list = { x, c, busy: false }; g.classList.add('grid'); g.replaceChildren();
    if (!c.items.length) return note(g, T(x.n ? 'Spotify bu listenin şarkılarını göstermiyor ama çalabilirsin' : 'Bu liste boş'));
    g.append(...c.items.map((s, i) => row(s, i, () => playSet(x, s)))); mark();
  }
  $('#scr').addEventListener('scroll', async () => {
    const s = $('#scr'), l = list; if (!l || l.busy || !l.c.next || s.scrollTop + s.clientHeight < s.scrollHeight - 500) return;
    l.busy = true;
    try { const r = await call('tracks', { kind: l.x.kind, id: l.x.id, art: l.x.art, offset: l.c.next }); l.c.items.push(...r.items); l.c.next = r.next; if (list === l) { $('#grid').append(...r.items.map((t, i) => row(t, i, () => playSet(l.x, t)))); mark(); } } catch (e) {}
    l.busy = false;
  }, { passive: true });
  function row(s, i, play) {
    const r = el('div', 'sg'); r.style.animationDelay = Math.min(i, 14) * 18 + 'ms'; r._s = s;
    const p = el('button', 'pl'); p.setAttribute('aria-label', s.t + ' · ' + s.a); p.onclick = play;
    const ar = el('span', 'ar'); ar.style.backgroundImage = bg(s.art);
    const tx = el('div', 'tx'); tx.append(el('div', 'st', s.t), el('div', 'sa', s.a));
    const q = el('button', 'qu'); q.innerHTML = QUEUE; q.title = T('Sıraya ekle'); q.setAttribute('aria-label', T('Sıraya ekle')); q.onclick = () => act(call('queue', s.uri).then(() => say(T('Sıraya eklendi'))));
    r.append(p, ar, tx, q, el('span', 'du', fmt(s.d))); return r;
  }
  function playSet(x, s) {
    if (x.kind === 'rec') return act(call('recplay', { id: x.id, uri: s && s.uri }));
    if (x.kind === 'liked') {     // beğenilenlerin adresi yok: seçilen şarkıdan sonrakiler gönderilir
      const go = c => { const i = s ? c.items.indexOf(s) : 0; return call('play', { uris: c.items.slice(Math.max(0, i), Math.max(0, i) + 100).map(t => t.uri) }); };
      const c = cache.get(key(x)); return act(c ? go(c) : call('tracks', { kind: 'liked' }).then(go));
    }
    return act(call('play', { ctx: x.uri, uri: s && s.uri }));
  }
  // çalan şarkı listede işaretlenir
  const norm = s => (s || '').toLocaleLowerCase('tr').trim();
  function mark() { const t = S.track && norm(S.track.title), a = S.track && norm(S.track.artist).split(',')[0]; $$('.sg').forEach(r => r.classList.toggle('on', !!t && norm(r._s.t) === t && norm(r._s.a).startsWith(a))); }
  onUpdate(k => { if (k === 'track' || k === 'all') { mark(); if (md === 'cal') { clearTimeout(qr); qr = setTimeout(loadQueue, 900); } } if (k === 'all' || k === 'settings') syncPan(); if (k === 'settings' && st) { if (cur >= 0) { const c = cur; cur = -1; cur = c; $('#hd h1').textContent = title(items[c]); } show(st); } });

  /* ---------- kaynaklar ---------- */
  async function source(k) {
    src = k; loaded = true; mode('akis'); $$('#nav [data-src]').forEach(b => b.setAttribute('aria-pressed', b.dataset.src === k)); if (raf) { cancelAnimationFrame(raf); raf = 0; }
    list = null; seq++; clearTimeout(lt);
    if (!store[k]) { clear(); items = []; $('#hd h1').textContent = ''; $('#hd p').textContent = ''; note($('#grid'), T('Kitaplığın açılıyor…')); try { store[k] = await call(k); } catch (e) { if (src !== k || e === 'login') return; const b = el('button', 'btn', T('Tekrar dene')); b.onclick = () => source(k); return note($('#grid'), errText(e), b); } }
    if (src === k) setItems(store[k]);
  }
  $$('#nav [data-src]').forEach(b => b.onclick = () => { $('#q').value = ''; source(b.dataset.src); });

  /* ---------- arama ---------- */
  let qt, qs = 0;
  q.oninput = () => {
    clearTimeout(qt); const v = q.value.trim(); qs++;
    if (/open\.spotify\.com\/|^spotify:/.test(v)) return addLink(v);
    if (!st.on) { if (v) say(T('Aramak için Spotify\'ını bağla, liste eklemek için linkini yapıştır')); return; }
    if (!v) { if (src === 'found') source(st.on ? 'lists' : 'mine'); else { mode('akis'); $$('#nav [data-src]').forEach(b => b.setAttribute('aria-pressed', b.dataset.src === src)); } return; }
    qt = setTimeout(() => find(v), 320);
  };
  async function addLink(v) {
    q.value = ''; q.blur(); say(T('Ekleniyor…'));
    try { const r = await call('link', v); say(T(r.dup ? 'Bu zaten ekli' : 'Eklendi')); delete store.mine; source('mine'); } catch (e) { if (e !== 'login') say(ERR[e] ? errText(e) : e); }
  }
  async function find(v) {
    const my = ++qs; let r;
    try { r = await call('search', v); } catch (e) { if (my === qs && e !== 'login') { mode('ara'); $('#sets').hidden = true; note($('#sgrid'), errText(e)); } return; }
    if (my !== qs) return;
    mode('ara'); $$('#nav [data-src]').forEach(b => b.setAttribute('aria-pressed', false));
    const g = $('#sgrid'); $('#sets').hidden = !r.sets.length;
    $('#strip').replaceChildren(...r.sets.map((x, i) => { const b = el('button', 'al'), im = el('i'); im.style.backgroundImage = bg(x.art); b.style.animationDelay = i * 25 + 'ms'; b.append(im, el('b', '', x.name), el('small', '', x.by)); b.onclick = () => { src = 'found'; list = null; seq++; mode('akis'); setItems(r.sets, i); }; return b; }));
    if (!r.tracks.length) return note(g, T('Sonuç bulunamadı'));
    g.classList.add('grid'); g.replaceChildren(...r.tracks.map((s, i) => row(s, i, () => act(call('play', { uris: [s.uri] }))))); mark();
  }
  $('#strip').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $('#strip').scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  q.onfocus = () => { if (q.value.trim() && !document.body.classList.contains('s-ara')) q.oninput(); };

  addEventListener('keydown', e => {
    if (!st) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); if (md === 'cal') goKit(); if (md !== 'gir') { q.focus(); q.select(); } return; }
    if (e.key === 'Escape' && $('.pan.on')) { closePan(); return; }
    if (e.target.matches('input')) { if (e.key === 'Escape') { q.value = ''; q.oninput(); q.blur(); } return; }
    if (e.target.closest('[role=slider], .vs') || !document.body.classList.contains('s-akis')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); to(Math.round(goal) + (e.key === 'ArrowLeft' ? -1 : 1)); }
  });
  /* ---------- çalan şarkı: sözler ve sıradakiler ---------- */
  const ly = new Lyrics($('#ly')); let qr, qs2 = 0;
  setInterval(() => { if (!document.hidden && !S.frozen && md === 'cal' && !$('#vC').classList.contains('q-on')) ly.tick(now()); }, 50);
  const tab = on => { $('#vC').classList.toggle('q-on', on); $('#tQu').setAttribute('aria-pressed', on); $('#tLy').setAttribute('aria-pressed', !on); if (on) loadQueue(); };
  $('#tLy').onclick = () => tab(false); $('#tQu').onclick = () => tab(true);
  async function loadQueue() {
    if (md !== 'cal' || !$('#vC').classList.contains('q-on') || !st) return;
    const g = $('#qgrid'), my = ++qs2, btn = (t, f) => { const b = el('button', 'btn main', T(t)); b.onclick = f; return b; };
    if (!st.on) return note(g, T("Sıradaki şarkıları görmek için Spotify'ını bağla"), btn("Spotify'ını bağla", () => { goKit(); mode('gir'); }));
    let l; try { l = await call('next'); } catch (e) { if (my !== qs2 || e === 'login') return; return note(g, e === '403' || e === '401' ? T("Bunun için Spotify'dan bir izin daha gerekiyor") : errText(e), e === '403' || e === '401' ? btn('İzin ver', () => act(call('connect'))) : btn('Tekrar dene', loadQueue)); }
    if (my !== qs2) return; if (!l.length) return note(g, T('Sırada şarkı yok'));
    const top = $('.qs .scr').scrollTop; g.classList.add('grid'); g.replaceChildren(...l.map((s, i) => { const r = row(s, i, () => act(call('skip', i + 1))); r.querySelector('.qu').remove(); return r; })); $('.qs .scr').scrollTop = top;
  }

  /* ---------- hızlı ayar panelleri ---------- */
  const closePan = () => { $$('.pan.on').forEach(p => p.classList.remove('on')); $$('[data-pan]').forEach(b => b.setAttribute('aria-expanded', false)); };
  $$('[data-pan]').forEach(b => b.onclick = () => { const p = $('#' + b.dataset.pan), was = p.classList.contains('on'); closePan(); if (!was) { p.classList.add('on'); p.scrollTop = 0; b.setAttribute('aria-expanded', true); } });
  $$('.pan [data-x]').forEach(b => { b.innerHTML = ICON.x; b.onclick = closePan; });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.pan, .rail, .pb, dialog, .lyc')) closePan(); });
  const set = (k, v) => A.cmd('set', { k, v });
  for (const [id, x] of LY_STYLES) { const b = el('button', '', T(x)); b.dataset.v = id; b.onclick = () => set('lyricsStyle', id); $('#cSt').append(b); }
  for (const f of FONTS) { const b = el('button', '', T(f[1])); b.dataset.v = f[0]; if (f[2]) { b.style.fontFamily = f[2] + ', var(--font)'; b.style.fontWeight = f[3]; b.style.fontSize = Math.round(9.6 / (f[4] || .73) * (f[0] === 'unbounded' ? .85 : f[0] === 'archivo' ? .84 : f[0] === 'caveat' ? 1.35 : 1)) + 'px'; } b.onclick = () => set('lyricsFont', f[0]); $('#cFt').append(b); }
  $$('.pan .sw').forEach(b => b.onclick = () => set(b.dataset.k, b.getAttribute('aria-checked') !== 'true'));
  $$('.seg[data-seg]').forEach(g => g.onclick = e => { const b = e.target.closest('button'); if (b) set(g.dataset.seg, b.dataset.v); });
  $('#wSh').onclick = e => { const b = e.target.closest('button'); if (b) A.cmd('widgetShape', Number(b.dataset.v)); };
  $('#bHome').onclick = () => A.cmd('islandHome'); $('#bQuit').onclick = () => A.cmd('exit'); $('#bReport').onclick = () => { closePan(); openReport(say); };
  $('#bStatic').onclick = doBtn($('#bStatic'), async () => A.staticWall(await makeWallpaper()), 'Uygulandı', 'Uygula'); $('#bRestore').onclick = doBtn($('#bRestore'), () => A.restoreWall(), 'Geri alındı', 'Geri al');
  $('#bSp').onclick = () => { if (st && st.on) A.sp('logout'); else { goKit(); mode('gir'); } };
  const DEF = { widgetLyrics: true, motionCover: true }, DV = { bgMode: 'soft', fullLayout: 'side', perf: 'auto', lang: 'tr' };
  function syncPan() {
    const s = S.settings || {};
    $$('.pan .sw').forEach(b => b.setAttribute('aria-checked', s[b.dataset.k] === undefined ? !!DEF[b.dataset.k] : !!s[b.dataset.k]));
    $$('.seg[data-seg]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (s[g.dataset.seg] || DV[g.dataset.seg]) === b.dataset.v)));
    for (const [id, k, d, l] of [['#cSt', 'lyricsStyle', 'lines', LY_STYLES], ['#cFt', 'lyricsFont', 'default', FONTS]]) $$(id + ' button').forEach((b, i) => { b.setAttribute('aria-pressed', (s[k] || d) === b.dataset.v); b.textContent = T(l[i][1]); });
    const w = s.widgetBounds, W2 = w ? w.width - 28 : 420, H2 = w ? w.height - 28 : 166, sh = H2 <= 76 ? 3 : W2 / H2 >= 1.5 ? 0 : W2 / H2 <= .82 ? 2 : 1;
    $$('#wSh button').forEach((b, i) => b.setAttribute('aria-pressed', i === sh)); $('#gDuv').classList.toggle('lit', !!s.liveWall); $('#gWid').classList.toggle('lit', !!s.widget); $('#rHome').hidden = !(s.island && s.islandPos);
  }
  let upS = null; const drawUpd = u => { upS = u; if (!u) return; const l = updText(u), b = $('#bCheck'); b.textContent = l.btn; b.disabled = l.busy; b.classList.toggle('main', !!u.ver); $('#updNote').textContent = l.note; $('#gAya').classList.toggle('new', !!u.ver); };
  A.on('update', drawUpd); A.on('init', d => drawUpd(d.update)); A.on('settings', () => drawUpd(upS)); $('#bCheck').onclick = () => A.cmd('update', upS && upS.ver ? 'go' : 'check');
  const begin = () => A.sp('status').then(r => show(r.ok)); let began = false;
  const start = () => { if (!began) { began = true; begin(); } }; A.on('init', start); if (S.settings.lyricsStyle) start();   // bilgiler sayfadan önce gelmiş olabilir
}
