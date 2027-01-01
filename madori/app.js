// ===== マドリックス：画面と操作 =====
(function () {
  'use strict';
  const C = CORE, PL = PLAN, LIST = PARTS.LIST, $ = s => document.querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let P, k = 0, view = 'plan', tool = 'select', pick = { room: 'ima', poly: 'ima', open: 'hiki', item: 'kitchenI' }, sel = null, hover = null, ghostRot = null, ghostFlip = 0;
  let undo = [], redo = [], snap0 = '', D = null, DG = null, drag = null, poly = [], clip = null, umove = false, calib = null, linkWalls = true, pers = false, two = true, RT = null, side = false, shut = '', grp = []; const conf_ = {}; let talk = null; // talk＝相談のチャット（開いているあいだ）
  const cv = $('#plan'), cx = cv.getContext('2d'); let cam = { s: .07, x: 0, y: 0 }, fitted = false, auto = null;

  // ---- 保存（この端末の中だけ） ----
  const db = (() => {
    let p; const open = () => p || (p = new Promise((ok, ng) => { const r = indexedDB.open('madori', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); }));
    const run = (m, f) => open().then(d => new Promise((ok, ng) => { const t = d.transaction('kv', m), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => ng(t.error); }));
    return { get: a => run('readonly', s => s.get(a)), set: (a, v) => run('readwrite', s => s.put(v, a)), del: a => run('readwrite', s => s.delete(a)), keys: () => run('readonly', s => s.getAllKeys()) };
  })();
  let saveT = 0, saveErr = false;
  // 同じ図面を別の画面でも開いているとき、保存したことを知らせて、古い図面が残らないようにする
  let chan = null; try { chan = new BroadcastChannel('madori'); chan.onmessage = async e => { const m = e.data || {}; if (!P || m.id !== P.id || !(m.at > (P.at || 0)) || saveT || drag || dlg.open || (window.CHAT && CHAT.busy())) return; try { const v = fix(await db.get('p:' + m.id)), k0 = k, c0 = Object.assign({}, cam); if (saveT || drag || v.id !== P.id) return; load(v); k = Math.min(k0, P.floors.length - 1); Object.assign(cam, c0); refresh(); } catch (_) { } }; } catch (e) { }
  const saveNow = () => { clearTimeout(saveT); saveT = 0; const id = P.id, at = P.at = Date.now(); return Promise.all([db.set('p:' + P.id, JSON.parse(JSON.stringify(P))), db.set('last', P.id)]).then(() => { saveErr = false; if (chan) chan.postMessage({ id, at }); }, () => { if (!saveErr) toast('端末に保存できません。「ファイルに保存」で控えを取ってください'); saveErr = true; }); };
  const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(saveNow, 120); };
  addEventListener('pagehide', () => { if (saveT) saveNow(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && saveT) saveNow(); });

  let tt; const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); };
  const F = () => P.floors[k], derive = () => { D = C.derive(P, k); DG = k > 0 ? C.derive(P, k - 1) : null; };
  const SETS = { room: 'rooms', open: 'opens', item: 'items', wall: 'walls', text: 'texts', dim: 'dims', note: 'notes', pen: 'pens' };
  const cur = () => sel && F()[SETS[sel.t]].find(o => o.id === sel.id);
  // ---- 範囲選択（まとめて選ぶ） ---- grp = [{t:種類, id}]
  const gObj = g => F()[SETS[g.t]].find(o => o.id === g.id), inG = (t, id) => grp.some(g => g.t === t && g.id === id);
  function setG(a) { grp = a; shut = ''; palette(); ui(); draw(); hintUi(); }
  // 囲みの中にあるもの。部屋・壁・寸法は全体、部品・建具・文字は中心が入っていれば選ぶ
  function inside([x0, y0, x1, y1]) {
    const f = F(), i = (x, y) => x > x0 - 1 && x < x1 + 1 && y > y0 - 1 && y < y1 + 1, two2 = q => i(q.x1, q.y1) && i(q.x2, q.y2), one = q => i(q.x, q.y), T = { room: q => q.p.every(a => i(a[0], a[1])), open: one, item: one, wall: two2, text: one, dim: two2, note: one, pen: q => q.p.every(a => i(a[0], a[1])) };
    return Object.keys(SETS).flatMap(t => f[SETS[t]].filter(T[t]).map(o => ({ t, id: o.id })));
  }
  // 選んだものを、もとの位置 b から動かす。部屋と一緒に、その壁の建具と中の部品も動く。壁から離れる建具は動かさない
  function shiftG(b, dx, dy) {
    const f = F(), R = b.rooms.filter(r => inG('room', r.id)), L = b.walls.filter(w => inG('wall', w.id)), g = R.length || L.length || b.items.some(i => inG('item', i.id) && LIST[i.type].stair) ? 0 : 10; dx = sn(dx, g); dy = sn(dy, g);
    const on = o => R.some(r => r.p.some((v, n) => onSeg(o, v, r.p[(n + 1) % r.p.length]))) || L.some(w => onSeg(o, [w.x1, w.y1], [w.x2, w.y2]));
    b.rooms.forEach((r, i) => { if (inG('room', r.id)) f.rooms[i].p = r.p.map(q => [r1(q[0] + dx), r1(q[1] + dy)]); });
    b.opens.forEach((o, i) => { const m = on(o) ? 1 : 0; f.opens[i].x = r1(o.x + dx * m); f.opens[i].y = r1(o.y + dy * m); });
    b.items.forEach((o, i) => { const top = C.topRoom(b.rooms, o.x, o.y), m = inG('item', o.id) || top && inG('room', top.id) ? 1 : 0; f.items[i].x = r1(o.x + dx * m); f.items[i].y = r1(o.y + dy * m); });
    b.texts.forEach((o, i) => { const m = inG('text', o.id) ? 1 : 0; f.texts[i].x = o.x + dx * m; f.texts[i].y = o.y + dy * m; });
    b.notes.forEach((o, i) => { const m = inG('note', o.id) ? 1 : 0, q = f.notes[i]; q.x = o.x + dx * m; q.y = o.y + dy * m; if (o.tx != null) { q.tx = o.tx + dx * m; q.ty = o.ty + dy * m; } }); b.pens.forEach((o, i) => { if (inG('pen', o.id)) f.pens[i].p = o.p.map(q => [q[0] + dx, q[1] + dy]); });
    for (const t of ['wall', 'dim']) b[SETS[t]].forEach((o, i) => { if (!inG(t, o.id)) return; const q = f[SETS[t]][i]; q.x1 = o.x1 + dx; q.x2 = o.x2 + dx; q.y1 = o.y1 + dy; q.y2 = o.y2 + dy; });
  }
  const copyG = () => ({ k, grp: grp.map(g => ({ t: g.t, o: JSON.parse(JSON.stringify(gObj(g))) })) });
  // まとめて貼り付け。別の階には同じ位置、同じ階では、部屋があれば右どなり、なければ1マス下へ置く
  function pasteG(c) { const same = c.k === k, pts = c.grp.filter(q => q.t === 'room').flatMap(q => q.o.p), M = P.module, bb = pts.length ? C.bbox(pts) : null, d = same && bb ? Math.ceil((bb[2] - bb[0]) / M + 2) * M : 0, dy = same && !bb ? M : 0; let n = []; if (tool !== 'range') setTool('range'); for (const q of c.grp) { const o = JSON.parse(JSON.stringify(q.o)); o.id = C.uid(); if (o.p) o.p = o.p.map(a => [a[0] + d, a[1] + dy]); else if (o.x1 != null) { o.x1 += d; o.x2 += d; o.y1 += dy; o.y2 += dy; } else { o.x += d; o.y += dy; if (o.tx != null) { o.tx += d; o.ty += dy; } } F()[SETS[q.t]].push(o); n.push({ t: q.t, id: o.id }); }
    derive(); const off = new Set(D.opens.filter(q => !q.wall && n.some(v => v.id === q.o.id)).map(q => q.o.id)); F().opens = F().opens.filter(o => !off.has(o.id)); n = n.filter(v => !off.has(v.id)); // 壁のない所に来た建具は置かない
    grp = n; commit(); if (same && bb) fit(); hintUi(); toast(n.length + '個を貼り付けました。' + (off.size ? '壁のない所の建具' + off.size + '個は省きました' : '中をドラッグすると動かせます')); }
  const tapG = h => { if (!h) return setG([]); setG(inG(h.t, h.id) ? grp.filter(g => g.id !== h.id) : grp.concat(h)); };
  // 変更を確定（元に戻せるようにする）
  function commit() { STYLE.fresh(P, snap0); const s = JSON.stringify(P); if (s !== snap0) { undo.push(snap0); if (undo.length > 120) undo.shift(); redo.length = 0; snap0 = s; saveSoon(); } refresh(); }
  function refresh() { derive(); RT = null; dirty3d = true; if (sel && !cur()) sel = null; if (grp.length) grp = grp.filter(g => gObj(g)); if (tool === 'range') palette(); draw(); ui(); wake(); }
  function step(a, b) { settle(); if (a === undo && poly.length) { poly.pop(); hover = null; draw(); return hintUi(); } if (!a.length) return; b.push(snap0); snap0 = a.pop(); P = JSON.parse(snap0); k = Math.min(k, P.floors.length - 1); poly = []; loadUnder(); saveSoon(); refresh(); }
  function load(p) { P = p; k = 0; sel = null; undo = []; redo = []; poly = []; drag = null; snap0 = JSON.stringify(P); fitted = false; camSet = false; art.clear(); loadUnder().then(() => { if (!F().rooms.length && U()) fit(); }); refresh(); fit(); if (window.CHAT) CHAT.loaded(); db.set('last', P.id).catch(() => { }); }
  // ---- 下図（取り込んだ図面） ---- 階ごとに floors[].under={id,x,y,w,op}。中身は端末の保存領域 img:<id>
  const art = new Map(), U = () => F().under, allF = p => p.floors.concat(p.reno ? p.reno.other.floors : []), uIds = p => [...new Set(allF(p).filter(f => f.under).map(f => f.under.id))];
  const shape = async v => { const a = IMPORT.check(v); if (!a) return null; if (a.cad) { const p = new Path2D(); for (let i = 0; i < a.l.length; i += 4) { p.moveTo(a.l[i], a.l[i + 1]); p.lineTo(a.l[i + 2], a.l[i + 3]); } return { a, path: p }; } const im = new Image(); im.src = typeof a === 'string' ? a : a.src; await im.decode(); return { a: typeof a === 'string' ? { w: im.width, h: im.height, t: [] } : a, img: im }; };
  async function loadUnder() { for (const id of uIds(P)) if (!art.has(id)) try { const v = await shape(await db.get('img:' + id)); if (v) art.set(id, v); } catch (e) { } draw(); ubar(); }
  const uArt = () => U() && art.get(U().id), uH = () => U().w * uArt().a.h / uArt().a.w;
  // 下図の中身を右に90°×n 回す。何度回しても粗くならないよう、いつも元の画像から作る（id は 元のid-r1〜r3）
  const vIds = q => { const b = q.replace(/-r[123]$/, ''); return [b, b + '-r1', b + '-r2', b + '-r3']; };
  function turnArt(A, n) {
    const a = A.a, W0 = a.w, H0 = a.h, m = (x, y) => n === 1 ? [H0 - y, x] : n === 2 ? [W0 - x, H0 - y] : [y, W0 - x], w = n === 2 ? W0 : H0, h = n === 2 ? H0 : W0, t = (a.t || []).map(q => [...m(q[0], q[1]), q[2], q[3] + n * Math.PI / 2, q[4]]);
    if (a.cad) { const l = new Array(a.l.length); for (let i = 0; i < l.length; i += 2) [l[i], l[i + 1]] = m(a.l[i], a.l[i + 1]); return { cad: 1, w, h, l, t }; }
    const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(n * Math.PI / 2); g.drawImage(A.img, -W0 / 2, -H0 / 2, W0, H0); return { src: c.toDataURL('image/jpeg', .9), w, h, t };
  }
  // 図面全体（全部の階・リフォーム前後・下図）を右に90°回す
  let turning = false; async function turnAll() {
    if (turning || view !== 'plan') return; settle(); if (!allF(P).some(f => f.under || Object.values(SETS).some(t => (f[t] || []).length))) return toast('まだ何も描かれていません'); const P0 = P, s0 = snap0, hs = {}, ren = {}; turning = true;
    try {
      await loadUnder(); for (const q of uIds(P)) { const A = art.get(q); if (!A) continue; const v = vIds(q), n0 = Math.max(0, v.indexOf(q)), n1 = (n0 + 1) % 4; let id = v[n1]; hs[q] = A.a.h / A.a.w;
        if (!art.has(id)) { const old = await shape(await db.get('img:' + id)); if (old) art.set(id, old); else { let B = art.get(v[0]); if (!B && (B = await shape(await db.get('img:' + v[0])))) art.set(v[0], B); const nw = B ? turnArt(B, n1) : turnArt(A, 1); if (!B) id = C.uid(); await db.set('img:' + id, nw); art.set(id, await shape(nw)); } } ren[q] = id; }
      if (P !== P0 || snap0 !== s0) return; sel = null; grp = []; poly = []; hover = null; calib = null; umove = false; C.turn(P, hs, ren); camSet = false; cm.s = 0; commit(); fit(); hintUi(); toast('図面を右に90°回しました（全部の階）。続けて押すと、さらに回ります');
    } catch (e) { console.error(e); toast('図面を回せませんでした。端末の空きを確かめてください'); } finally { turning = false; }
  }
  function paintArt(x, A, S, ox, oy, op) { // S=取り込んだ図面の1目盛りの画面上の大きさ
    x.save(); x.globalAlpha = op; x.translate(ox, oy);
    if (A.img) x.drawImage(A.img, 0, 0, A.a.w * S, A.a.h * S); else { x.save(); x.scale(S, S); x.lineWidth = .9 / S; x.setLineDash([]); x.strokeStyle = '#26303a'; x.stroke(A.path); x.restore(); x.fillStyle = '#26303a'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const t of A.a.t) { const z = t[2] * S; if (z < 5 || z > 400) continue; x.save(); x.translate(t[0] * S, t[1] * S); x.rotate(t[3]); x.font = z + 'px "Yu Gothic UI","Hiragino Sans","Noto Sans JP",sans-serif'; x.fillText(t[4], 0, 0); x.restore(); } }
    x.restore();
  }

  // ---- 画面座標 ----
  const dpr = () => Math.min(2.5, devicePixelRatio || 1);
  const W = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - cam.x) / cam.s, (e.clientY - r.top - cam.y) / cam.s]; };
  // マス目：grid>0 なら自由入力のmm、なければ基準寸法の snap 分の1（snap=0 は10mm刻み）
  const step_ = () => P.grid || (P.snap ? P.module / P.snap : 10), sn = (v, g) => { g = g || step_(); return Math.round(Math.round(v / g) * g * 100) / 100; };
  const r1 = v => Math.round(v * 100) / 100;
  // 図面の上にかぶさっている欄の幅 [左, 右, 下]
  const leftW = () => { const e = $('#left'); return innerWidth <= 760 || folded() || !e.offsetWidth ? 0 : e.offsetWidth + 12; }, root_ = document.documentElement.classList, folded = () => root_.contains('lmin');
  const room_ = r => { const c = talk ? $('#chat').getBoundingClientRect() : null; if (small.matches) { const b = c ? r.bottom - c.top : 0; return [0, 0, b > r.height * .8 ? 0 : b]; } return [leftW(), c ? r.right - c.left : 0, 0]; };
  function fit() {
    if (!P) return; const r = cv.getBoundingClientRect(); if (r.width < 50) return; const b = !F().rooms.length && uArt() ? [U().x, U().y, U().x + U().w, U().y + uH()] : C.extent(P, F().rooms.length ? k : null) || [0, 0, P.module * 10, P.module * 8], m = small.matches ? 1100 : 1400, [L, R, B] = room_(r), w = b[2] - b[0] + m * 2, h = b[3] - b[1] + m * 2;
    cam.s = Math.max(.012, Math.min((r.width - L - R) / w, (r.height - B - (small.matches ? 4 : 40)) / h, .2)); cam.x = (r.width + L - R) / 2 - (b[0] + b[2]) / 2 * cam.s; cam.y = (r.height - B) / 2 + 8 - (b[1] + b[3]) / 2 * cam.s; fitted = true; auto = { ...cam }; draw();
  }
  function zoomAt(f, x, y) { const s = Math.max(.012, Math.min(.6, cam.s * f)); f = s / cam.s; cam.x = x - (x - cam.x) * f; cam.y = y - (y - cam.y) * f; cam.s = s; draw(); }

  // ---- 描画 ----
  let raf = 0; const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (P && view === 'plan') paint(); }); };
  function paint() {
    const q = dpr(), r = cv.getBoundingClientRect(), w = Math.round(r.width * q), h = Math.round(r.height * q); if (!w) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.setTransform(q, 0, 0, q, 0, 0);
    const g = PL.canvas(cx, cam.s, cam.x, cam.y, 1, 9);
    const grid = gg => {
      // 太い線＝基準寸法（自由入力のときは5マスごと）。細かすぎて見えないときは太い線だけにする（151.5㎜は、見える細かさの303・455㎜の線にする）
      const x0 = -cam.x / cam.s, y0 = -cam.y / cam.s, x1 = x0 + r.width / cam.s, y1 = y0 + r.height / cam.s, f0 = step_(), f = P.snap === 6 && !P.grid ? f0 * ([1, 2, 3].find(m => f0 * m * cam.s >= 5) || 3) : f0, b = P.grid ? f * 5 : P.module, one = !P.grid && !P.snap || f * cam.s < (P.snap === 6 ? 5 : 7), d = one ? b : f, n = Math.round(b / d); if (d * cam.s < 5) return;
      const st = i => i % n ? { w: 1, stroke: '#8fa6b8', al: .17 } : { w: 1, stroke: '#6f8ba3', al: .32 };
      for (let i = Math.floor(x0 / d); i * d < x1; i++) gg.line(i * d, y0, i * d, y1, st(i)); for (let i = Math.floor(y0 / d); i * d < y1; i++) gg.line(x0, i * d, x1, i * d, st(i));
    };
    if (tool === 'roof') { grid(g); if (RT === null) RT = C.roofTop(P) || 0; if (RT) PL.roof(g, P, RT, hover && hover.edge); return; }
    PL.draw(g, P, k, D, { grid, ghost: true, ghostD: DG, under: uArt() && !U().hide ? () => paintArt(cx, uArt(), U().w / uArt().a.w * cam.s, cam.x + U().x * cam.s, cam.y + U().y * cam.s, U().op) : null, edit: true, minText: 10 });
    overlay(g); if (talk) talk.paint(g); PL.compass(g, (r.width - 34 - (talk ? room_(r)[1] : 0) - cam.x) / cam.s, (r.height - 104 - cam.y) / cam.s, 17 / cam.s, P.north);
  }
  // マス目の切り替え
  const gridUi = () => { const e = $('#grid'), M = P.module, on = P.grid ? 'c' : String(P.snap); e.hidden = view !== 'plan' || tool === 'roof'; e.innerHTML = `<span>マス目</span><select aria-label="マス目の大きさ">${[1, 2, 3].concat(P.snap === 4 ? [4] : [], 6).map(d => `<option value="${d}">${d === 6 ? Math.floor(M / 3) / 2 : Math.floor(M / d)}㎜</option>`).join('')}${P.grid ? `<option value="c">${P.grid}㎜</option>` : ''}<option value="in">フリー入力…</option><option value="0">マス目に合わせない</option></select>`; e.lastChild.value = on; };
  $('#grid').addEventListener('change', e => {
    const v = e.target.value; e.target.blur(); settle(); if (v === 'c') return; if (v !== 'in') { P.grid = 0; P.snap = +v; hover = null; return commit(); }
    gridUi(); ask('マス目の大きさ（㎜）', P.grid || Math.floor(step_()), s => { const q = parseFloat(s.normalize('NFKC').replace(/,/g, '')); if (!(q >= 10 && q <= 5000)) return toast('10〜5000の数字で入れてください'); P.grid = Math.round(q * 10) / 10; hover = null; commit(); });
  });
  const SELC = '#1f7fc4', hs = () => 6 / cam.s;
  function overlay(g) {
    const o = cur(), box = (x, y, c) => g.poly(C.rect(x - hs(), y - hs(), hs() * 2, hs() * 2), { fill: '#fff', stroke: c || SELC, w: 2 });
    if (o) {
      if (sel.t === 'room') { g.poly(o.p, { stroke: SELC, w: 3 }); handles(o).forEach(h => h.e == null ? box(h.x, h.y) : g.arc(h.x, h.y, hs(), 0, 6.2832, { fill: SELC, stroke: '#fff', w: 1.5 })); if (tool === 'select' && !C.isRect(o.p) && o.p.length <= 20) { const cw = sgn(o.p) > 0 ? 1 : -1; o.p.forEach((a, i) => { const b = o.p[(i + 1) % o.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, z = 19 / cam.s * cw; g.text(String(i + 1), (a[0] + b[0]) / 2 - (b[1] - a[1]) / L * z, (a[1] + b[1]) / 2 + (b[0] - a[0]) / L * z, { size: 1, min: 13, bold: 1, halo: '#fff', fill: SELC }); }); } if (shp === 'add') g.poly(o.p, { stroke: '#e07b00', w: 5 }); else if (shp) o.p.forEach(a => g.arc(a[0], a[1], hs() * 1.9, 0, 6.2832, { stroke: '#e07b00', w: 3 })); }
      if (sel.t === 'room' && o.type === 'kaidan') { const s = C.stairs(P, k).find(q => q.o === o); if (s) for (const [v, c, t] of [[s.s, '#15803d', '上り口'], [s.e, '#d92d20', '上がりきり']]) { g.line(...v[0], ...v[1], { stroke: c, w: 6 }); g.text(t, (v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2, { size: 1, min: 12, bold: 1, halo: '#fff', fill: c }); } }
      if (sel.t === 'item') { const T = PARTS.toWorld(o); g.poly([T(0, 0), T(o.w, 0), T(o.w, o.d), T(0, o.d)], { stroke: SELC, w: 2.5 }); const a = T(o.w / 2, o.d), h = rotH(o); g.line(a[0], a[1], h[0], h[1], { stroke: SELC, w: 1.5 }); g.arc(h[0], h[1], hs() * 1.2, 0, 6.2832, { fill: SELC, stroke: '#fff', w: 1.5 }); }
      if (sel.t === 'open') { const q = D.opens.find(q => q.o === o); if (q && q.wall) g.poly(PL.wallQuad(q.wall, q.s0, q.s1, q.wall.T + 130), { stroke: SELC, w: 2.5, fill: 'rgba(31,127,196,.12)' }); else g.arc(o.x, o.y, 260, 0, 6.2832, { stroke: SELC, w: 2.5 }); }
      if (sel.t === 'wall' || sel.t === 'dim') { g.line(o.x1, o.y1, o.x2, o.y2, { stroke: SELC, w: 3 }); box(o.x1, o.y1); box(o.x2, o.y2); }
      if (sel.t === 'text') { const w = [...o.s].length * (o.size || 220) * .55 + 60, h = (o.size || 220) * .8; g.poly(C.rect(o.x - w, o.y - h, w * 2, h * 2), { stroke: SELC, w: 2 }); }
    }
    const nbox = (o, st) => { const b = C.noteBox(o, 10 / cam.s), m = 4 / cam.s; g.poly(C.rect(b.x0 - m, b.y0 - m, b.x1 - b.x0 + m * 2, b.y1 - b.y0 + m * 2), st); };
    if (o && sel.t === 'note') { nbox(o, { stroke: SELC, w: 2.5 }); if (o.tx != null) g.arc(o.tx, o.ty, hs() * 1.3, 0, 6.2832, { fill: SELC, stroke: '#fff', w: 2 }); }
    if (o && sel.t === 'pen') g.poly(o.p, { open: 1, stroke: SELC, w: Math.max(4, o.lw * cam.s + 4), al: .45 });
    if (drag && drag.k === 'pen' && drag.p.length > 1) PL.pen(g, { p: drag.p, c: penC, lw: penW });
    if (drag && drag.k === 'note') { const c = C.NOTES[noteK].c; if (drag.to) g.line(drag.x, drag.y, ...drag.to, { stroke: c, w: 2 }); g.arc(drag.x, drag.y, hs(), 0, 6.2832, { fill: c, stroke: '#fff', w: 1.5 }); }
    if (drag && drag.rect) { const r = drag.rect, a = r[2] * r[3] / 1e6; if (a > 0) { g.poly(C.rect(...r), { stroke: SELC, w: 2, dash: [6, 4], fill: 'rgba(31,127,196,.1)' }); g.text((a / (P.module * P.module * 2 / 1e6)).toFixed(1) + '帖', r[0] + r[2] / 2, r[1] + r[3] / 2, { size: 250, min: 14, bold: 1, halo: '#fff' }); PL.dim(g, r[0], r[1], r[0] + r[2], r[1], 250, SELC); PL.dim(g, r[0], r[1] + r[3], r[0], r[1], 250, SELC); } }
    for (const q of grp) {
      const o = gObj(q), st = { stroke: SELC, w: 2.5, fill: 'rgba(31,127,196,.2)' }; if (!o) continue;
      if (q.t === 'note') nbox(o, st); else if (q.t === 'pen') g.poly(o.p, { open: 1, stroke: SELC, w: Math.max(4, o.lw * cam.s + 4), al: .45 }); else if (q.t === 'room') g.poly(o.p, st); else if (q.t === 'item') { const T = PARTS.toWorld(o); g.poly([T(0, 0), T(o.w, 0), T(o.w, o.d), T(0, o.d)], st); }
      else if (q.t === 'open') { const v = D.opens.find(v => v.o === o); v && v.wall ? g.poly(PL.wallQuad(v.wall, v.s0, v.s1, v.wall.T + 130), st) : g.arc(o.x, o.y, 260, 0, 6.2832, st); }
      else if (q.t === 'text') { const w = [...o.s].length * (o.size || 220) * .55 + 60, h = (o.size || 220) * .8; g.poly(C.rect(o.x - w, o.y - h, w * 2, h * 2), st); } else g.line(o.x1, o.y1, o.x2, o.y2, { stroke: SELC, w: 4 });
    }
    if (drag && drag.k === 'mar') { const m = drag.mar; g.poly(C.rect(m[0], m[1], m[2] - m[0], m[3] - m[1]), { stroke: '#e0457b', w: 2, dash: [6, 4], fill: 'rgba(224,69,123,.1)' }); }
    if (drag && drag.k === 'room' && drag.wait) box(...drag.p);
    if (drag && drag.k === 'open') { const d = drag, w = d.b.wall, l = Math.min(d.a, d.z), h = Math.max(d.a, d.z), at = s => [w.x1 + w.dx * s, w.y1 + w.dy * s]; if (h - l > 1) { g.poly(PL.wallQuad(w, l, h, w.T + 60), { fill: '#ffe100', stroke: '#8a7a00', w: 1 }); PL.dim(g, ...at(l), ...at(h), 330, '#7a6a00'); } else g.arc(...at(l), hs() * 1.2, 0, 6.2832, { fill: '#ffe100', stroke: '#8a7a00', w: 1.5 }); }
    if (drag && drag.k === 'dir') { const q = D.opens.find(q => q.o.id === drag.id); if (q && q.wall) PL.open(g, q, '#d0342c'); }
    if (drag && drag.line) { const l = drag.line; g.line(l[0], l[1], l[2], l[3], { stroke: SELC, w: tool === 'wall' ? 5 : 2 }); PL.dim(g, l[0], l[1], l[2], l[3], 200, SELC); }
    { const re = reId && tool === 'poly' && F().rooms.find(r => r.id === reId); if (re) g.poly(re.p, { stroke: '#e07b00', w: 2.5, dash: [8, 5] }); }
    if (poly.length) { const p = poly.concat(hover && hover.p ? [hover.p] : []); if (poly.length > 2) { const c = closed(); g.poly(c, { fill: crossed(c) ? 'rgba(217,45,32,.12)' : 'rgba(31,127,196,.14)', stroke: SELC, w: 1.5, dash: [6, 4] }); } g.poly(p, { open: 1, stroke: SELC, w: 2.5 }); for (let i = 1; i < poly.length; i++) PL.dim(g, ...poly[i - 1], ...poly[i], 180, SELC); poly.forEach((q, i) => i ? g.arc(q[0], q[1], hs() * .7, 0, 6.2832, { fill: SELC, stroke: '#fff' }) : box(q[0], q[1], '#c2452d')); if (p.length > poly.length) PL.dim(g, ...p[p.length - 2], ...p[p.length - 1], 180, SELC); }
    if (calib) calib.pts.forEach(p => { g.line(p[0] - hs() * 2, p[1], p[0] + hs() * 2, p[1], { stroke: '#c2452d', w: 2 }); g.line(p[0], p[1] - hs() * 2, p[0], p[1] + hs() * 2, { stroke: '#c2452d', w: 2 }); });
    if (hover && !drag && !calib) {
      if (tool === 'item' && hover.it) PL.item(g, hover.it, { stroke: SELC, w: 1.5, fill: 'rgba(231,242,250,.8)' });
      if (hover.iw) { const q = hover.iw; g.poly(PL.wallQuad(q.wall, q.s0, q.s1, q.wall.T + 200), { stroke: '#0b8a6b', w: 2.5, fill: 'rgba(11,138,107,.18)' }); }
      if (tool === 'open' && hover.st) { const s = hover.st, w = s.wall; g.poly(PL.wallQuad(w, s.l, s.h, w.T + 20), { fill: 'rgba(255,225,0,.3)', stroke: null }); g.arc(w.x1 + w.dx * s.s, w.y1 + w.dy * s.s, hs() * 1.1, 0, 6.2832, { fill: '#ffe100', stroke: '#8a7a00', w: 1.5 }); }
      if (tool === 'open' && hover.q) { PL.open(g, hover.q, SELC); g.poly(PL.wallQuad(hover.q.wall, hover.q.s0, hover.q.s1, hover.q.wall.T + 130), { stroke: SELC, w: 2, fill: 'rgba(31,127,196,.15)' }); }
      if ((tool === 'room' || tool === 'poly' || tool === 'wall' || tool === 'dim') && hover.p && !poly.length) g.arc(hover.p[0], hover.p[1], hs() * .8, 0, 6.2832, { stroke: SELC, w: 2 });
    }
  }
  const rotH = o => PARTS.toWorld(o)(o.w / 2, o.d + 26 / cam.s);
  function handles(r) { const o = []; r.p.forEach((a, i) => { const b = r.p[(i + 1) % r.p.length]; o.push({ i, x: a[0], y: a[1] }); if (Math.hypot(b[0] - a[0], b[1] - a[1]) * cam.s > 44 && (Math.abs(a[0] - b[0]) < .5 || Math.abs(a[1] - b[1]) < .5)) o.push({ e: i, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }); }); return o; }

  // ---- 何をさわったか ----
  function hit(x, y, touch) {
    const f = F(), t = (touch ? 14 : 7) / cam.s, inItem = i => { const a = -i.r * Math.PI / 180, dx = x - i.x, dy = y - i.y; return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < i.w / 2 + t / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < i.d / 2 + t / 2; };
    for (const o of f.notes.slice().reverse()) { const b = C.noteBox(o, 10 / cam.s); if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return { t: 'note', id: o.id }; }
    for (const o of f.pens) if (o.p.some((q, i) => i && C.segDist(x, y, ...o.p[i - 1], ...q) < t + o.lw / 2)) return { t: 'pen', id: o.id };
    for (const o of f.texts) { const w = [...o.s].length * (o.size || 220) * .55 + 60, h = (o.size || 220) * .8; if (Math.abs(x - o.x) < w && Math.abs(y - o.y) < h) return { t: 'text', id: o.id }; }
    for (const o of f.dims) if (C.segDist(x, y, o.x1, o.y1, o.x2, o.y2) < t) return { t: 'dim', id: o.id };
    const its = f.items.filter(inItem).sort((a, b) => a.w * a.d - b.w * b.d); if (its.length && its[0].w * its[0].d < 6e4) return { t: 'item', id: its[0].id };
    for (const q of D.opens) { const w = q.wall; if (w ? C.segDist(x, y, w.x1 + w.dx * q.s0, w.y1 + w.dy * q.s0, w.x1 + w.dx * q.s1, w.y1 + w.dy * q.s1) < w.T / 2 + t : Math.hypot(x - q.o.x, y - q.o.y) < 200) return { t: 'open', id: q.o.id }; }
    for (const o of f.walls) if (C.segDist(x, y, o.x1, o.y1, o.x2, o.y2) < 70 + t) return { t: 'wall', id: o.id };
    if (its.length) return { t: 'item', id: its[0].id };
    const r = C.topRoom(f.rooms, x, y); return r ? { t: 'room', id: r.id } : null;
  }
  // 壁の上で建具を置ける位置を探す
  function seat(x, y, maxD) {
    let b = null, bd = maxD; for (const q of D.walls) { const d = C.segDist(x, y, q.x1, q.y1, q.x2, q.y2); if (d < bd) { bd = d; b = q; } } if (!b) return null;
    let s = (x - b.x1) * b.dx + (y - b.y1) * b.dy; s = Math.max(1, Math.min(b.len - 1, s));
    let l = 0, h = b.len; for (const q of D.walls) if (q !== b) for (const p of [[q.x1, q.y1], [q.x2, q.y2]]) { const o = Math.abs((p[0] - b.x1) * b.nx + (p[1] - b.y1) * b.ny), v = (p[0] - b.x1) * b.dx + (p[1] - b.y1) * b.dy; if (o < 5 && v > -1 && v < b.len + 1) { if (v <= s) l = Math.max(l, v); else h = Math.min(h, v); } }
    return { wall: b, s, l, h };
  }
  const isTwo = () => tool === 'open' && !innM && two && pick.open !== 'nuki';
  // 内窓を付ける操作。窓を押すたびに、付ける・外すが入れ替わる
  let innM = false, innK = 'auto', innG = 'none'; const IK = Object.assign({ auto: 'おまかせ' }, C.INN), IG = Object.assign({ none: '指定なし' }, C.INNG);
  function innTap(x, y, touch) {
    const q = openAt(x, y, touch); if (!q) return toast(D.opens.some(q => q.wall && C.OPENS[q.o.type].glass) ? '内窓を付ける窓を押してください' : 'この階には、まだ窓がありません。先に窓を描いてください'); const o = q.o; if (!C.OPENS[o.type].glass) return toast(`「${C.OPENS[o.type].n}」には内窓を付けられません。窓を押してください`);
    const on = !C.hasInn(o); if (on) C.setInn(o, innK, innG); else C.offInn(o); sel = on ? { t: 'open', id: o.id } : null; commit(); toast(on ? C.innName(o) + 'を付けました' : '内窓を外しました（もう一度押すと付きます）');
  }
  function innAll(on) { const L = D.opens.filter(q => q.wall && C.OPENS[q.o.type].glass && (on || q.o.inn)).map(q => q.o); if (!L.length) return toast(on ? 'この階には、まだ窓がありません' : 'この階に内窓はありません'); L.forEach(o => on ? C.setInn(o, innK, innG) : C.offInn(o)); sel = null; commit(); toast(`${k + 1}階の窓${L.length}か所${on ? 'に内窓を付けました' : 'の内窓を外しました'}`); }
  // 壁の上の位置を、升目に合わせる
  const along = (q, x, y) => { const b = q.wall, c = b.dx * b.x1 + b.dy * b.y1, s = (x - b.x1) * b.dx + (y - b.y1) * b.dy, v = Math.abs(b.dx) > .99 || Math.abs(b.dy) > .99 ? sn(s + c) - c : Math.round(s / 10) * 10; return Math.max(q.l + 75, Math.min(q.h - 75, v)); };
  const conf = t => { const d = C.OPENS[t]; return conf_[t] || (conf_[t] = { w: d.w, h: d.h, top: d.h + d.sill }); };
  function mkOpen(s, x, y) { const w = s.wall, sd = (x - w.x1) * w.nx + (y - w.y1) * w.ny, c = (s.s0 + s.s1) / 2, f = conf(pick.open), o = { id: C.uid(), type: pick.open, x: r1(w.x1 + w.dx * c), y: r1(w.y1 + w.dy * c), a: Math.atan2(w.dy, w.dx), w: Math.round(s.w), h: f.h, sill: f.top - f.h, fu: ghostFlip, fv: sd < 0 ? 1 : 0 }; if (f.n) o.n = f.n; if (f.inn && C.OPENS[o.type].glass) C.setInn(o, innK, innG); return o; }
  // 2点で決めた建具を置く。開き戸などは、続けてマウスの位置で開く向きを選べる
  function finishOpen(d, e) {
    const w = d.b.wall, [x, y] = W(e), l = Math.min(d.a, d.z), h = Math.max(d.a, d.z), s = h - l < 200 ? wallSpot(w.x1 + w.dx * d.a, w.y1 + w.dy * d.a, conf(pick.open).w, pick.open, 450) : { wall: w, s0: l, s1: h, w: h - l }; if (!s) return draw();
    const o = mkOpen(s, x, y); F().opens.push(o); sel = { t: 'open', id: o.id }; hover = null;
    if (e.pointerType === 'mouse' && /swing|double|oyako|fold|pocket/.test(C.OPENS[o.type].sym)) { drag = { k: 'dir', wait: 1, id: o.id, w }; derive(); ui(); draw(); } else commit();
  }
  function dirTo(d, x, y) { const o = F().opens.find(q => q.id === d.id), w = d.w; if (!o) return; o.fv = (x - w.x1) * w.nx + (y - w.y1) * w.ny < 0 ? 1 : 0; o.fu = (x - o.x) * w.dx + (y - o.y) * w.dy > 0 ? 1 : 0; }
  function settle() { const d = drag; if (!d || !d.wait) return; drag = null; if (d.k === 'dir') commit(); else draw(); hintUi(); }
  function stretch(d, x, y) { if (d.k === 'open') d.z = along(d.b, x, y); else { const q = [sn(x), sn(y)]; d.rect = [Math.min(d.p[0], q[0]), Math.min(d.p[1], q[1]), Math.abs(q[0] - d.p[0]), Math.abs(q[1] - d.p[1])]; } }
  // 屋根の辺。クリックで軒とけらばを切り替える
  const roofEdge = (x, y) => { if (!RT || ['kata', 'riku'].includes(P.roof.type)) return null; let b = null, bd = Math.max(900, 16 / cam.s); for (const e of RT.edges) { const d = C.segDist(x, y, e.x1, e.y1, e.x2, e.y2); if (d < bd) { bd = d; b = e.key; } } return b; };
  function flipEdge(key) {
    const R = P.roof, g = {}; for (const q in RT.gab) if (RT.gab[q] && RT.edges.some(e => e.key === q)) g[q] = 1; if (g[key]) delete g[key]; else g[key] = 1;
    if ([...'nsew'].every(s => g[key.slice(0, -1) + s])) return toast('4つの辺すべてを「けらば」にはできません');
    const ks = o => RT.edges.map(e => o[e.key] ? 1 : 0).join(); R.type = !Object.keys(g).length ? 'yose' : ks(g) === ks(RT.auto) ? 'kiri' : 'free'; R.gab = g; commit(); palette();
  }
  function wallSpot(x, y, w, type, maxD) {
    const q = seat(x, y, maxD); if (!q) return null; const { wall: b, l, h } = q; let s = q.s;
    if (type === 'nuki') return { wall: b, s0: l, s1: h, w: h - l };
    const g = 75, room = h - l - g * 2; if (room < 250) return null; w = Math.min(w, room);
    const c = b.dx * b.x1 + b.dy * b.y1, st = P.grid ? P.grid / 2 : P.snap ? P.module / ({ 3: 6, 6: 12 }[P.snap] || 4) : 10; s = Math.round((s + c) / st) * st - c; s = Math.max(l + g + w / 2, Math.min(h - g - w / 2, s));
    return { wall: b, s0: s - w / 2, s1: s + w / 2, w };
  }
  // 家具を壁にぴったり寄せる
  function stick(it, auto) {
    const d = LIST[it.type], on = D.walls; if (d.out || it.free) return it;
    if (auto && d.back) { let b = null, bd = 900; for (const w of on) { const v = C.segDist(it.x, it.y, w.x1, w.y1, w.x2, w.y2); if (v < bd) { bd = v; b = w; } } if (b) { const sd = (it.x - b.x1) * b.nx + (it.y - b.y1) * b.ny >= 0 ? 1 : -1, mx = b.nx * sd, my = b.ny * sd; it.r = ((Math.round(Math.atan2(-mx, my) * 180 / Math.PI) % 360) + 360) % 360; const off = b.T / 2 + it.d / 2, s = (it.x - b.x1) * b.dx + (it.y - b.y1) * b.dy; it.x = b.x1 + b.dx * s + mx * off; it.y = b.y1 + b.dy * s + my * off; } }
    if (it.r % 90) return it; const sw = it.r % 180 ? it.d : it.w, sh = it.r % 180 ? it.w : it.d; let dx = 0, dy = 0, ax = 130, ay = 130;
    for (const w of on) {
      const v = w.dx === 0; if (!v && w.dy !== 0) continue;
      if (v && it.y > w.y1 - sh / 2 && it.y < w.y2 + sh / 2) for (const s of [1, -1]) { const q = w.x1 + s * (w.T / 2 + sw / 2) - it.x; if (Math.abs(q) < ax) { ax = Math.abs(q); dx = q; } }
      if (!v && it.x > w.x1 - sw / 2 && it.x < w.x2 + sw / 2) for (const s of [1, -1]) { const q = w.y1 + s * (w.T / 2 + sh / 2) - it.y; if (Math.abs(q) < ay) { ay = Math.abs(q); dy = q; } }
    }
    it.x = r1(it.x + dx); it.y = r1(it.y + dy); return it;
  }
  const ghost = (x, y) => { const d = LIST[pick.item], it = { id: C.uid(), type: pick.item, x, y, r: ghostRot || 0, w: d.w, d: d.d, h: d.h, f: ghostFlip }; if (d.stair) { it.x = sn(x - d.w / 2) + d.w / 2; it.y = sn(y - d.d / 2) + d.d / 2; return it; } return stick(it, ghostRot == null); };

  // ---- 描いた後の直し（建具・部品の種類、部屋の形） ---- shp=形を直す操作の途中、square=直角のまま動かす、pk=種類の一覧を開いているもの
  let shp = null, square = true, pk = '', reId = null;
  const sgn = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), axis = (a, b) => Math.abs(a[0] - b[0]) < .5 ? 0 : Math.abs(a[1] - b[1]) < .5 ? 1 : -1;
  const flat = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) <= Math.hypot(b[0] - a[0], b[1] - a[1]) * .5;
  const clean = p => { let q = p.map(a => a.slice()), n; do { n = q.length; q = q.filter((a, i) => { const b = q[(i + 1) % q.length]; return q.length < 3 || Math.hypot(a[0] - b[0], a[1] - b[1]) >= 1; }); } while (q.length < n); return q; };
  // まっすぐ続く辺の一部だけを動かすときは、境目に段を作る
  function split(p, e) { const n = p.length, a = p[e], b = p[(e + 1) % n], f = flat(p[(e + n - 1) % n], a, b), g = flat(a, b, p[(e + 2) % n]); if (f) { p.splice(e, 0, a.slice()); e++; } if (g) p.splice(e + 1, 0, b.slice()); return [e, f || g]; }
  const right = (p, i) => { const n = p.length, a = axis(p[(i + n - 1) % n], p[i]), b = axis(p[i], p[(i + 1) % n]); return a >= 0 && b >= 0 && a !== b; };
  function grab(o, h) { const p = o.p, n = p.length; if (h.e != null) { const [e, s] = split(p, h.e); return { h: { e }, solo: s }; } if (!square || !right(p, h.i)) return { h: { i: h.i } }; const [e, s] = split(p, (h.i + n - 1) % n), i = (e + 1) % p.length, t = split(p, i); return { h: { i: t[0] === i ? i : t[0] }, solo: s || t[1], sq: 1 }; }
  const lostN = () => D.opens.filter(q => !q.wall).length;
  // 形を変えたあとの確認。線が交わる形は元に戻す
  function shaped(o, n0, msg) { o.p = clean(o.p); if (o.p.length < 3 || C.area(o.p) < 5e4 || crossed(o.p)) { P = JSON.parse(snap0); refresh(); toast('その形にはできないので、元に戻しました'); return false; } F().rooms = F().rooms.filter(r => C.area(r.p) > 1e4); commit(); const l = lostN() - n0; if (l > 0) toast(`建具が${l}か所、壁からはずれました（赤い丸）。選んで、壁の上へ動かしてください`); else if (msg) toast(msg); return true; }
  // 辺の長さを数字で直す
  function edgeLen(o, i, v) {
    const n0 = lostN(), link = linkWalls, go = l => { linkWalls = l; const o = cur(), n = o.p.length, a = o.p[i], b = o.p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), j = (i + 1) % n, x = a[0] + (b[0] - a[0]) / L * v, y = a[1] + (b[1] - a[1]) / L * v, r = right(o.p, j); doHandle({ raw: 1, o0: JSON.parse(JSON.stringify(F())), h: r ? { e: j } : { i: j } }, x, y, {}); linkWalls = link; };
    const s0 = F().rooms.map(r => Math.sign(sgn(r.p))); go(link); if (F().rooms.some((r, q) => r.id !== o.id && (Math.sign(sgn(r.p)) !== s0[q] || C.area(r.p) < 1e5))) { P = JSON.parse(snap0); go(false); } derive(); shaped(cur(), n0);
  }
  function shapeAt(x, y) {
    const o = cur(), m = shp, t = 34 / cam.s, n0 = lostN(); if (!o || sel.t !== 'room') { shp = null; return hintUi(); } const p = o.p, n = p.length;
    if (m === 'add') {
      let b = null, bd = t; p.forEach((a, i) => { const c = p[(i + 1) % n], d = C.segDist(x, y, a[0], a[1], c[0], c[1]); if (d < bd) { bd = d; b = i; } }); if (b == null) return toast('部屋の線の上を指定してください');
      const a = p[b], c = p[(b + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]), u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], s = (sn(x) - a[0]) * u[0] + (sn(y) - a[1]) * u[1]; if (s < 50 || s > L - 50) return toast('角から少し離れた所を指定してください');
      p.splice(b + 1, 0, [r1(a[0] + u[0] * s), r1(a[1] + u[1] * s)]); shp = null; return shaped(o, n0, '角を足しました。青い丸をドラッグすると、その部分だけ出したり、へこませたりできます');
    }
    if (m === 'ss' || m === 'se') {
      let b = null, bd = t * 1.6; p.forEach((a, i) => { const c = p[(i + 1) % n], d = C.segDist(x, y, a[0], a[1], c[0], c[1]); if (d < bd) { bd = d; b = i; } }); if (b == null) return toast('階段の線の上を指定してください'); const g = C.ends(P, k, o), a = p[b], c = p[(b + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]), f = ((x - a[0]) * (c[0] - a[0]) + (y - a[1]) * (c[1] - a[1])) / L / L, M = P.module, w = m === 'ss' ? 's' : 'e', v = w === 's' ? 'e' : 's'; let q = [b, 0, 1], z = g[v];
      if (L >= M * 1.5) { const u = L < M * 2.2 ? L / 2 : M, i = Math.max(0, Math.min(Math.floor(L / u + .01) - 1, Math.floor(f * L / u))), e = (i + 1) * u > L - u * .5 ? L : (i + 1) * u; q = [b, i * u / L, e / L]; } // 長い辺は、押した所の1人分の幅にする
      if (z[0] === b && !(z[1] >= q[2] - .01 || z[2] <= q[1] + .01)) { if (L < M * 1.5) return toast('上り口と上がりきりは、別の辺にしてください'); const u = (q[2] - q[1]); z = q[1] + q[2] < 1 ? [b, Math.max(q[2], 1 - u), 1] : [b, 0, Math.min(q[1], u)]; }
      o.st = Object.assign({}, o.st, { n, [w]: q, [v]: z }); shp = null; commit(); return toast(w === 's' ? '上り口を変えました' : '上がりきりの場所を変えました');
    }
    let i = -1, bd = t; p.forEach((a, j) => { const d = Math.hypot(a[0] - x, a[1] - y); if (d < bd) { bd = d; i = j; } }); if (i < 0) return toast('部屋の角（白い四角）を指定してください');
    if (m === 'rem') { if (n < 4) return toast('これ以上は角を減らせません'); p.splice(i, 1); shp = null; return shaped(o, n0, '角を減らしました'); }
    const a = p[i], leg = b => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), l = Math.min(P.module, L / 2); return [(b[0] - a[0]) / L * l, (b[1] - a[1]) / L * l]; }, u = leg(p[(i + n - 1) % n]), v = leg(p[(i + 1) % n]);
    p.splice(i, 1, [r1(a[0] + u[0]), r1(a[1] + u[1])], [r1(a[0] + u[0] + v[0]), r1(a[1] + u[1] + v[1])], [r1(a[0] + v[0]), r1(a[1] + v[1])]); shp = null; shaped(o, n0, 'L字に欠きました。青い丸をドラッグすると、大きさを変えられます');
  }
  // 建具・部品の種類を後から変える。位置・向き・手で決めた幅は、できるだけそのまま
  function retype(v) {
    const o = cur(); if (!o) return; pk = ''; if (o.type === v) return ui();
    if (sel.t === 'item') { const d = LIST[v], z = (d.d - o.d) / 2, t = o.r * Math.PI / 180; o.x = r1(o.x - Math.sin(t) * z); o.y = r1(o.y + Math.cos(t) * z); Object.assign(o, { type: v, w: d.w, d: d.d, h: d.h }); delete o.z; if (!d.stair) { derive(); stick(o); } commit(); return toast(`「${d.n}」に変えました`); }
    const a = C.OPENS[o.type], d = C.OPENS[v], q = seat(o.x, o.y, 300), same = a.g === d.g && a.sill === d.sill, own = o.type !== 'nuki' && o.w > d.w * .6 && o.w < d.w * 1.5;
    if (v === 'nuki') { if (q) { const w = q.wall, c = (q.l + q.h) / 2; o.x = r1(w.x1 + w.dx * c); o.y = r1(w.y1 + w.dy * c); o.w = Math.round(q.h - q.l); } o.h = d.h; o.sill = d.sill; }
    else { if (!own) o.w = d.w; if (!same || o.h === a.h || o.type === 'nuki') o.h = d.h; if (!same) o.sill = d.sill; if (q) { const w = q.wall, r = q.h - q.l - 150; if (r >= 250) { o.w = Math.round(Math.min(o.w, r)); const s = Math.max(q.l + 75 + o.w / 2, Math.min(q.h - 75 - o.w / 2, q.s)); o.x = r1(w.x1 + w.dx * s); o.y = r1(w.y1 + w.dy * s); } } }
    o.type = v; delete o.color; delete o.n; if (!d.glass) delete o.inn; commit(); toast(`「${d.n}」に変えました`);
  }
  const itemThumb = (c, i) => { const d = LIST[i]; thumb(c, g => PL.item(g, { type: i, x: 0, y: 0, r: 0, w: d.w, d: d.d, h: d.h, f: 0 }, { stroke: '#333c44' }), Math.max(d.w, 300), Math.max(d.d, 300) * (i === 'zataku' ? 2.6 : 1)); };
  function pickType(o) {
    const L = sel.t === 'item' ? LIST : C.OPENS, g = {}; for (const i in L) if (sel.t !== 'item' || !L[i].stair === !L[o.type].stair) (g[L[i].g] = g[L[i].g] || []).push(i);
    return `<button class="tp" data-a="pk" aria-expanded="${pk === o.id}"><canvas data-th="${o.type}"></canvas><span><b>${L[o.type].n}</b><small>${pk === o.id ? '一覧を閉じる' : '種類を変える'}</small></span></button>` + (pk === o.id ? Object.entries(g).map(([n, a]) => `<h4>${n}</h4><div class="pg">${a.map(i => `<button class="pi th ${i === o.type ? 'on' : ''}" data-a="ty" data-ty="${i}"><canvas data-th="${i}"></canvas>${L[i].n}</button>`).join('')}</div>`).join('') : '');
  }
  const stairOf = o => C.stairs(P, k).find(s => s.o === o), keepBox = o => `<label class="f"><input type="checkbox" id="kw" ${o.keep ? '' : 'checked'} style="flex:none"> 上るときに当たる壁を消す</label>`;
  // 段数を変える欄。部屋の階段も部品の階段も同じ
  function stepUi(o, s) {
    const bad = [s.rise > 230.5 ? `1段の高さが${Math.round(s.rise)}㎜です（住宅は230㎜以下）` : '', s.run < 149.5 ? `踏面が${Math.round(s.run)}㎜です（住宅は150㎜以上）` : '', s.wide < 749 ? `幅が${Math.round(s.wide)}㎜です（住宅は750㎜以上）` : ''].filter(Boolean), own = s.room ? (o.st || {}).k : o.st;
    return `${num('段数', 'stk', s.n, '段', 1, 2)}<div class="row"><button data-a="stm">1段減らす</button><button data-a="stp">1段増やす</button>${own ? '<button data-a="sta">標準にもどす</button>' : ''}</div><div class="stat"><span>1段の高さ／踏面</span>${Math.round(s.rise)}／${Math.round(s.run)} ㎜</div>${bad.length ? `<div class="warn">${bad.join('。')}。段数か大きさを直してください。</div>` : ''}`;
  }
  function setSteps(o, n) { if (n) n = Math.max(2, Math.min(40, Math.round(n))); if (sel.t === 'item') { if (n && n !== 14) o.st = n; else delete o.st; } else { o.st = Object.assign({}, o.st && o.st.n === o.p.length ? o.st : {}, { n: o.p.length }); if (n) o.st.k = n; else delete o.st.k; } }
  function stairUi(o) {
    if (o.type !== 'kaidan') return ''; const s = stairOf(o); if (!s) return '<h4>階段</h4><p class="note">' + (k > 0 && !(P.floors[k + 1] && P.floors[k + 1].rooms.length) ? 'この階には上の階がないので、下から上がってくる階段の吹き抜けになります。' : '中に置いてある部品の階段を使います。') + '</p>';
    const U = P.floors[k + 1], h = D.cleared.filter(q => q.st === s || q.st && q.st.o === o), up = !U || !U.rooms.length ? [] : C.derive(P, k + 1).cleared.filter(q => q.st.o === o), all = h.concat(up);
    return `<h4>階段</h4>${stepUi(o, s)}<div class="row"><button data-a="shp" data-m="ss" class="${shp === 'ss' ? 'on' : ''}">上り口を選ぶ</button><button data-a="shp" data-m="se" class="${shp === 'se' ? 'on' : ''}">上がりきりを選ぶ</button><button data-a="srev">上り下りを逆に</button></div>${keepBox(o)}${o.keep ? '' : all.some(q => q.ext) ? '<div class="warn">外壁に当たっています。外壁は消さずに残しました。上り口か上がりきりの場所を確かめてください。</div>' : `<p class="note">${all.some(q => !q.door) ? '当たる壁を自動で消しています（階段を動かすと元に戻ります）。' : ''}${all.some(q => q.door) ? '建具のある壁は、通れるものとして残しています。' : ''}</p>`}${U && U.rooms.length && !U.rooms.some(r => r.type === 'kaidan' && C.inside(r.p, ...s.t[s.t.length - 1].c)) ? '<div class="row"><button data-a="sup">上の階にも階段の場所を作る</button></div>' : ''}<p class="note">曲がり階段の踏面は、幅のまん中で測った見当です。</p>`;
  }
  function shapeUi(o) {
    return `<h4>部屋の形</h4><div class="row" style="margin-top:0">${[['cut', 'L字に欠く'], ['add', '角を足す'], ['rem', '角を減らす']].map(([a, t]) => `<button data-a="shp" data-m="${a}" class="${shp === a ? 'on' : ''}">${t}</button>`).join('')}<button data-a="redraw">描き直す</button></div><label class="f"><input type="checkbox" id="sq" ${square ? 'checked' : ''} style="flex:none"> 直角のまま動かす</label>` + (C.isRect(o.p) || o.p.length > 20 ? '' : `<p class="note">辺の長さ（図面の番号と同じ）</p><div class="el">${o.p.map((a, i) => { const b = o.p[(i + 1) % o.p.length]; return `<label><b>${i + 1}</b><input type="number" data-p="el${i}" value="${Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]))}" min="50" step="10"></label>`; }).join('')}</div>`);
  }
  // 描いた直後や、建具の道具のまま既にある建具を押したときに、直す欄へ移る
  function editSel(s) { const q = s || sel; if (!q) return; setTool('select'); sel = q; shut = ''; ui(); openP(); draw(); }
  const openAt = (x, y, touch) => D.opens.find(q => { if (!q.wall || q.o.type === 'nuki') return false; const w = q.wall, s = (x - w.x1) * w.dx + (y - w.y1) * w.dy, n = Math.abs((x - w.x1) * w.nx + (y - w.y1) * w.ny); return n < Math.max(w.T / 2 + 30, (touch ? 14 : 7) / cam.s) && s > q.s0 + 60 && s < q.s1 - 60; });
  function fixb() { const e = $('#fixb'), o = cur(), cal = !!(calib && view === 'plan' && !talk), on = cal || !!(o && view === 'plan' && !talk && !poly.length && ['room', 'poly', 'open', 'item'].includes(tool) && ['room', 'open', 'item'].includes(sel.t)); e.hidden = !on; document.body.classList.toggle('fixon', on); if (cal) { e.innerHTML = `<span>長さの分かる2点を押す（${calib.pts.length}/2）</span><button data-c>あとで合わせる</button>`; return; } if (on) e.innerHTML = `<span>「${esc(sel.t === 'room' ? o.name : sel.t === 'open' ? C.OPENS[o.type].n : LIST[o.type].n)}」</span><button>${sel.t === 'room' ? '種類や形を直す' : '種類や大きさを直す'}</button>`; }
  $('#fixb').onclick = e => { if (e.target.tagName !== 'BUTTON') return; if (e.target.dataset.c != null) { calib = null; draw(); return hintUi(); } editSel(); };

  // ---- マウス・指 ----
  const ptr = new Map(); let pinch = null, space = false;
  cv.addEventListener('pointerdown', e => {
    cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch (_) { } ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { if (drag && drag.undo) { P = JSON.parse(snap0); derive(); } drag = null; hover = null; const a = [...ptr.values()]; pinch = { d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), x: (a[0][0] + a[1][0]) / 2, y: (a[0][1] + a[1][1]) / 2 }; draw(); return; }
    const [x, y] = W(e), touch = e.pointerType === 'touch', pan = () => drag = { k: 'pan', x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
    if (e.button === 1 || space) { e.preventDefault(); settle(); return pan(); } if (e.button === 2) { if (drag && drag.wait) return cancel(); pan(); drag.rc = 1; return; } if (e.button) return;
    if (drag && drag.wait) { const d = drag; if (d.k === 'dir') { dirTo(d, x, y); return settle(); } d.wait = 2; stretch(d, x, y); draw(); return; }
    const p = [sn(x), sn(y)]; hover = { p };
    if (tool === 'roof') { if (RT === null) RT = C.roofTop(P) || 0; const q = roofEdge(x, y); q ? flipEdge(q) : pan(); return; }
    if (umove && U()) { drag = { k: 'umove', x, y, ux: U().x, uy: U().y, undo: 1 }; return; }
    if (calib) { drag = { k: 'cal', x, y }; return; }
    if (talk && tool === 'select') { pan(); drag.aim = [x, y, touch]; return; } // 相談中は、さわった所を「ここ」として覚える
    if (tool === 'range') { const h = hit(x, y, touch), top = grp.some(g => g.t === 'room') && F().rooms.some(r => inG('room', r.id) && C.inside(r.p, x, y)), q = { x, y, h, sx: e.clientX, sy: e.clientY }; drag = !e.shiftKey && !e.ctrlKey && (top || h && inG(h.t, h.id)) ? { k: 'gmove', undo: 1, o0: JSON.parse(JSON.stringify(F())), ...q } : { k: 'mar', mar: [x, y, x, y], add: e.shiftKey || e.ctrlKey, ...q }; draw(); return; }
    if (tool === 'open' && innM) return innTap(x, y, touch);
    if (tool === 'open') { const q = openAt(x, y, touch); if (q) return editSel({ t: 'open', id: q.o.id }); }
    if (tool === 'room') drag = { k: 'room', p, rect: [p[0], p[1], 0, 0], sx: e.clientX, sy: e.clientY };
    else if (isTwo()) { const b = seat(x, y, touch ? 900 : 450); if (!b) { toast('壁の上をクリックしてください'); return; } const a = along(b, x, y); drag = { k: 'open', b, a, z: a, sx: e.clientX, sy: e.clientY }; draw(); }
    else if (tool === 'wall' || tool === 'dim') drag = { k: tool, line: [...p, ...p] };
    else if (tool === 'note') drag = noteM === 'pen' ? { k: 'pen', p: [[Math.round(x), Math.round(y)]] } : { k: 'note', x, y, sx: e.clientX, sy: e.clientY };
    else if (tool === 'poly' || tool === 'open' || tool === 'item' || tool === 'text' || tool === 'pickr') { move(e); drag = { k: 'tap', x: e.clientX, y: e.clientY }; }
    else {
      if (shp) { drag = { k: 'shp', x: e.clientX, y: e.clientY, at: [x, y] }; return; }
      const o = cur(), t = (touch ? 20 : 10) / cam.s;
      if (o && sel.t === 'room') { const h = handles(o).find(h => Math.hypot(h.x - x, h.y - y) < t); if (h) { const n0 = lostN(), g = grab(o, h); drag = { k: 'hand', ...g, n0, o0: JSON.parse(JSON.stringify(F())), undo: 1, p }; return; } }
      if (o && sel.t === 'item') { const h = rotH(o); if (Math.hypot(h[0] - x, h[1] - y) < t * 1.2) { drag = { k: 'rot', undo: 1 }; return; } }
      if (o && (sel.t === 'wall' || sel.t === 'dim')) { const n = Math.hypot(o.x1 - x, o.y1 - y) < t ? 1 : Math.hypot(o.x2 - x, o.y2 - y) < t ? 2 : 0; if (n) { drag = { k: 'end', n, undo: 1 }; return; } }
      if (o && sel.t === 'note' && o.tx != null && Math.hypot(o.tx - x, o.ty - y) < t) { drag = { k: 'tip', undo: 1 }; return; }
      const h = hit(x, y, touch), same = h && sel && h.id === sel.id;
      if (!h) { sel = null; ui(); pan(); drag.tap = 1; draw(); return; }
      if (touch && h.t === 'room' && !same) { pan(); drag.pickup = h; return; } // 指では、選んでから動かす
      sel = h; ui(); drag = { k: 'move', x, y, o0: JSON.parse(JSON.stringify(F())), undo: 1, sx: e.clientX, sy: e.clientY }; draw();
    }
  });
  function move(e) {
    if (!P) return;
    const [x, y] = W(e); hover = { p: [sn(x), sn(y)], x, y };
    if (poly.length && !e.altKey && (e.shiftKey || orth)) { const a = poly[poly.length - 1]; if (Math.abs(x - a[0]) > Math.abs(y - a[1])) hover.p[1] = a[1]; else hover.p[0] = a[0]; }
    if (isTwo()) { const b = seat(x, y, 450); if (b) hover.st = Object.assign(b, { s: along(b, x, y) }); }
    else if (tool === 'open' && innM) { const q = openAt(x, y); if (q && C.OPENS[q.o.type].glass) hover.iw = q; }
    else if (tool === 'open') { const s = wallSpot(x, y, conf(pick.open).w, pick.open, 450); if (s) hover.q = { wall: s.wall, s0: s.s0, s1: s.s1, o: mkOpen(s, x, y) }; }
    if (tool === 'roof') hover.edge = roofEdge(x, y);
    if (tool === 'item') hover.it = ghost(x, y);
  }
  cv.addEventListener('pointermove', e => {
    if (ptr.has(e.pointerId)) ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && ptr.size >= 2) { const a = [...ptr.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), mx = (a[0][0] + a[1][0]) / 2, my = (a[0][1] + a[1][1]) / 2, r = cv.getBoundingClientRect(); cam.x += mx - pinch.x; cam.y += my - pinch.y; zoomAt(d / pinch.d, mx - r.left, my - r.top); pinch = { d, x: mx, y: my }; return; }
    if (!P) return; const [x, y] = W(e);
    if (!drag || drag.k === 'tap') { move(e); if (!drag && tool === 'select') { const h = hit(x, y); cv.style.cursor = talk ? 'pointer' : h ? 'move' : 'grab'; } else if (!drag && tool === 'range') { const h = hit(x, y); cv.style.cursor = h && inG(h.t, h.id) || F().rooms.some(r => inG('room', r.id) && C.inside(r.p, x, y)) ? 'move' : 'crosshair'; } else { cv.style.cursor = tool === 'roof' ? (hover.edge ? 'pointer' : 'grab') : 'crosshair'; draw(); } return; }
    const d = drag, o = cur();
    if (d.k === 'pan') { cam.x = d.cx + e.clientX - d.x; cam.y = d.cy + e.clientY - d.y; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.pickup = null; }
    else if (d.k === 'umove') { U().x = d.ux + x - d.x; U().y = d.uy + y - d.y; }
    else if (d.k === 'pen') { const l = d.p[d.p.length - 1]; if (Math.hypot(x - l[0], y - l[1]) * cam.s > 2.5) d.p.push([Math.round(x), Math.round(y)]); }
    else if (d.k === 'note') { if (d.go || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) { d.go = 1; d.to = [x, y]; } }
    else if (d.k === 'tip' && o) { o.tx = Math.round(x); o.ty = Math.round(y); }
    else if (d.k === 'mar') d.mar = [Math.min(d.x, x), Math.min(d.y, y), Math.max(d.x, x), Math.max(d.y, y)];
    else if (d.k === 'gmove') { if (!d.go && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return; d.go = 1; shiftG(d.o0, x - d.x, y - d.y); derive(); }
    else if (d.k === 'dir') dirTo(d, x, y);
    else if (d.k === 'room' || d.k === 'open') stretch(d, x, y);
    else if (d.k === 'wall' || d.k === 'dim') { let a = sn(x), b = sn(y); const l = d.line; if (!e.altKey && d.k === 'wall' || e.shiftKey) { if (Math.abs(a - l[0]) > Math.abs(b - l[1])) b = l[1]; else a = l[0]; } d.line = [l[0], l[1], a, b]; }
    else if (d.k === 'end' && o) { o['x' + d.n] = sn(x); o['y' + d.n] = sn(y); derive(); }
    else if (d.k === 'rot' && o) { let a = Math.atan2(y - o.y, x - o.x) * 180 / Math.PI - 90; a = e.altKey ? Math.round(a) : Math.round(a / 15) * 15; o.r = ((a % 360) + 360) % 360; }
    else if (d.k === 'move' && o) { if (!d.go && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return; d.go = 1; doMove(d, x, y, e); derive(); }
    else if (d.k === 'hand' && o) { doHandle(d, x, y, e); derive(); }
    draw();
  });
  const onSeg = (o, a, b) => C.segDist(o.x, o.y, a[0], a[1], b[0], b[1]) < 3;
  function doMove(d, x, y, e) {
    const f = F(), b = d.o0, o = cur(), a = b[SETS[sel.t]].find(q => q.id === sel.id), dx = x - d.x, dy = y - d.y;
    if (sel.t === 'room') {
      const mx = sn(a.p[0][0] + dx) - a.p[0][0], my = sn(a.p[0][1] + dy) - a.p[0][1]; o.p = a.p.map(q => [r1(q[0] + mx), r1(q[1] + my)]);
      b.opens.forEach((q, i) => { const on = a.p.some((v, n) => onSeg(q, v, a.p[(n + 1) % a.p.length])); f.opens[i].x = r1(q.x + (on ? mx : 0)); f.opens[i].y = r1(q.y + (on ? my : 0)); });
      b.items.forEach((q, i) => { const top = C.topRoom(b.rooms, q.x, q.y), on = top && top.id === a.id; f.items[i].x = r1(q.x + (on ? mx : 0)); f.items[i].y = r1(q.y + (on ? my : 0)); });
    } else if (sel.t === 'item') {
      if (LIST[o.type].stair) { const w = a.r % 180 ? a.d : a.w, h = a.r % 180 ? a.w : a.d; o.x = sn(a.x + dx - w / 2) + w / 2; o.y = sn(a.y + dy - h / 2) + h / 2; }
      else { o.x = r1(a.x + dx); o.y = r1(a.y + dy); if (!e.altKey) stick(o); }
    } else if (sel.t === 'open') { const s = wallSpot(x, y, a.w, a.type, 700); if (s) { const c = (s.s0 + s.s1) / 2, w = s.wall; o.x = r1(w.x1 + w.dx * c); o.y = r1(w.y1 + w.dy * c); o.a = Math.atan2(w.dy, w.dx); if (a.type === 'nuki') o.w = s.w; } }
    else if (sel.t === 'pen') o.p = a.p.map(q => [Math.round(q[0] + dx), Math.round(q[1] + dy)]);
    else if (sel.t === 'text' || sel.t === 'note') { o.x = Math.round(a.x + dx); o.y = Math.round(a.y + dy); }
    else { const mx = sn(a.x1 + dx) - a.x1, my = sn(a.y1 + dy) - a.y1; o.x1 = a.x1 + mx; o.x2 = a.x2 + mx; o.y1 = a.y1 + my; o.y2 = a.y2 + my; }
  }
  // 部屋の角・辺を動かす。辺は、となりの部屋の同じ壁もいっしょに動く
  function doHandle(d, x, y, e) {
    const f = F(), b = d.o0; f.rooms.forEach((r, i) => r.p = b.rooms[i].p.map(q => q.slice())); f.opens.forEach((o, i) => { o.x = b.opens[i].x; o.y = b.opens[i].y; o.a = b.opens[i].a; });
    const o = cur(), h = d.h, q = d.raw ? [r1(x), r1(y)] : [sn(x), sn(y)], n = o.p.length;
    const edge = (rm, i, ax, to) => { rm.p[i][ax] = to; rm.p[(i + 1) % rm.p.length][ax] = to; };
    const moveEdge = (i, to) => {
      const a = o.p[i].slice(), c = o.p[(i + 1) % n].slice(), ax = Math.abs(a[0] - c[0]) < .5 ? 0 : 1, ot = 1 - ax, from = a[ax]; let lo = Math.min(a[ot], c[ot]), hi = Math.max(a[ot], c[ot]);
      if (linkWalls && !d.solo && !e.altKey) b.rooms.forEach((r, ri) => { if (r.id === o.id) return; r.p.forEach((u, j) => { const v = r.p[(j + 1) % r.p.length]; if (Math.abs(u[ax] - from) < 1 && Math.abs(v[ax] - from) < 1 && Math.min(hi, Math.max(u[ot], v[ot])) - Math.max(lo, Math.min(u[ot], v[ot])) > 1) edge(f.rooms[ri], j, ax, to); }); });
      b.opens.forEach((p, oi) => { const s = ax ? [[lo, from], [hi, from]] : [[from, lo], [from, hi]]; if (onSeg(p, s[0], s[1]) && (ax ? Math.abs(Math.sin(p.a)) < .1 : Math.abs(Math.cos(p.a)) < .1)) f.opens[oi][ax ? 'y' : 'x'] += to - from; });
      edge(o, i, ax, to);
    };
    if (h.e != null) { const a = o.p[h.e], c = o.p[(h.e + 1) % n]; moveEdge(h.e, Math.abs(a[0] - c[0]) < .5 ? q[0] : q[1]); }
    else if (d.sq) { const i = h.i, pv = (i + n - 1) % n, v = Math.abs(o.p[i][0] - o.p[pv][0]) < .5; moveEdge(pv, v ? q[0] : q[1]); moveEdge(i, v ? q[1] : q[0]); }
    else { // 斜めにも動かす。その辺に付いた建具も、同じ割合の位置でついていく
      const i = h.i, p0 = o.p.map(a => a.slice()), done = new Set(); o.p[i] = q;
      for (const [u, v] of [[(i + n - 1) % n, i], [i, (i + 1) % n]]) { const A = p0[u], B = p0[v], A2 = o.p[u], B2 = o.p[v], L = (B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2; if (L < 1) continue; const da = Math.atan2(B2[1] - A2[1], B2[0] - A2[0]) - Math.atan2(B[1] - A[1], B[0] - A[0]); b.opens.forEach((w, oi) => { if (done.has(oi) || !onSeg(w, A, B) || Math.abs(Math.sin(w.a - Math.atan2(B[1] - A[1], B[0] - A[0]))) > .1) return; done.add(oi); const t = ((w.x - A[0]) * (B[0] - A[0]) + (w.y - A[1]) * (B[1] - A[1])) / L, z = f.opens[oi]; z.x = r1(A2[0] + (B2[0] - A2[0]) * t); z.y = r1(A2[1] + (B2[1] - A2[1]) * t); z.a = w.a + da; }); }
    }
  }
  const up = e => {
    ptr.delete(e.pointerId); if (pinch) { if (!ptr.size) pinch = null; return; } const d = drag; drag = null; if (!d) return;
    if (e.type === 'pointercancel') { if (d.undo) P = JSON.parse(snap0); refresh(); return; }
    if (d.k === 'mar' || d.k === 'gmove') { if (d.k === 'gmove' ? !d.go : Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return tapG(d.h); if (d.k === 'gmove') return commit(); const a = inside(d.mar); setG(d.add ? grp.concat(a.filter(q => !inG(q.t, q.id))) : a); return; }
    if (d.k === 'pan') { if (d.aim && talk && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) { talk.aim(...d.aim); return draw(); } if (d.rc && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return cancel(); if (d.pickup) { sel = d.pickup; ui(); openP(); } draw(); return; }
    if ((d.k === 'room' || d.k === 'open') && !d.wait && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) { d.wait = 1; drag = d; hintUi(); draw(); return; } // クリックなら、次のクリックを待つ
    if (d.k === 'open') { finishOpen(d, e); hintUi(); return; }
    if (d.k === 'room') { hintUi(); const r = d.rect; if (r[2] > 200 && r[3] > 200) addRoom(pick.room, C.rect(...r)); else draw(); return; }
    if (d.k === 'wall' || d.k === 'dim') { const l = d.line; if (Math.hypot(l[2] - l[0], l[3] - l[1]) > 100) { const o = { id: C.uid(), x1: l[0], y1: l[1], x2: l[2], y2: l[3] }; if (d.k === 'wall') o.h = 0; F()[SETS[d.k]].push(o); sel = { t: d.k, id: o.id }; commit(); } else draw(); return; }
    if (d.k === 'cal') { if (calib) { calib.pts.push([d.x, d.y]); if (calib.pts.length === 2) doCalib(); hintUi(); } return draw(); }
    if (d.k === 'pen') { if (d.p.length < 2) return draw(); F().pens.push({ id: C.uid(), p: d.p, c: penC, lw: penW }); return commit(); }
    if (d.k === 'note') { const t = [Math.round(d.x), Math.round(d.y)], u = 1 / cam.s, r = cv.getBoundingClientRect(), up2 = d.sy - r.top > 130, right = d.sx - r.left < r.width * .6, q = d.to || [d.x + (right ? 95 : -95) * u, d.y + (up2 ? -60 : 60) * u]; noteDlg({ s: '', kind: noteK }, n => { const o = { id: C.uid(), s: n.s, kind: n.kind, x: Math.round(q[0]), y: Math.round(q[1]), tx: t[0], ty: t[1], size: 200 }; F().notes.push(o); noteK = n.kind; commit(); palette(); }); return draw(); }
    if (d.k === 'tap') return tap(e);
    if (d.k === 'shp') { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) shapeAt(...d.at); return draw(); }
    if (d.k === 'move' && !d.go) { if (shut) { shut = ''; ui(); } if (e.pointerType === 'touch') openP(); draw(); return; }
    if (d.k === 'hand') return shaped(cur(), d.n0);
    if (d.k === 'move') F().rooms = F().rooms.filter(r => C.area(r.p) > 1e4);
    commit();
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { if (!drag) { hover = null; draw(); } });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .008 : .0014)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  cv.addEventListener('dblclick', () => { if (tool === 'select' && sel && sel.t === 'note') return editNote(); if (tool === 'poly' && poly.length > 2) closePoly(); });
  function tap(e) {
    move(e); const [x, y] = W(e);
    if (tool === 'open') { if (!hover.q) { toast('壁の上をクリックしてください'); return draw(); } F().opens.push(hover.q.o); sel = { t: 'open', id: hover.q.o.id }; hover = null; commit(); }
    else if (tool === 'item') { const it = hover.it; F().items.push(it); sel = { t: 'item', id: it.id }; hover = null; commit(); }
    else if (tool === 'text') ask('文字を入れる', '', s => { if (!s) return; const o = { id: C.uid(), s, x: Math.round(x), y: Math.round(y), size: 220 }; F().texts.push(o); sel = { t: 'text', id: o.id }; commit(); });
    else if (tool === 'pickr') pickOne(x, y);
    else if (tool === 'poly') { const p = hover.p, near = (u, v) => Math.hypot(u - poly[0][0], v - poly[0][1]) < Math.max(20, 14 / cam.s); if (poly.length > 2 && (near(...p) || near(x, y))) return closePoly(); const l = poly[poly.length - 1]; if (!l || l[0] !== p[0] || l[1] !== p[1]) poly.push(p); draw(); hintUi(); }
  }
  // ---- 一点ずつ指定して描く部屋（多角形） ---- orth=直角にそろえる
  let orth = false;
  // 最初の点まで閉じた形。直角のときは、足りない角を1つ補う
  function closed() {
    const p = poly.slice(), n = p.length; if (orth && n > 2) { const a = p[n - 2], l = p[n - 1], f = p[0]; if (Math.abs(l[0] - f[0]) > 1 && Math.abs(l[1] - f[1]) > 1) p.push(Math.abs(l[1] - a[1]) < 1 ? [l[0], f[1]] : [f[0], l[1]]); }
    return p.filter((a, i) => { const b = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]; return Math.abs((a[0] - b[0]) * (c[1] - b[1]) - (a[1] - b[1]) * (c[0] - b[0])) > 1; });
  }
  // 辺どうしが交わる・重なる形は、部屋にできない
  function crossed(p) {
    const n = p.length, sd = (a, b, c) => { const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return Math.abs(v) < 1 ? 0 : Math.sign(v); }, on = (a, b, c) => sd(a, b, c) === 0 && c[0] >= Math.min(a[0], b[0]) - .5 && c[0] <= Math.max(a[0], b[0]) + .5 && c[1] >= Math.min(a[1], b[1]) - .5 && c[1] <= Math.max(a[1], b[1]) + .5;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = p[i], b = p[i + 1], c = p[j], d = p[(j + 1) % n]; if (on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b) || sd(a, b, c) * sd(a, b, d) < 0 && sd(c, d, a) * sd(c, d, b) < 0) return true; }
    return false;
  }
  function closePoly() {
    const p = closed(); if (p.length > 2 && crossed(p)) return toast('線が交わっています。「1点戻す」で直してください');
    if (p.length < 3 || C.area(p) < 5e4) return toast('部屋の形になっていません。角を3つ以上、広がるように指定してください'); const re = reId && F().rooms.find(r => r.id === reId); poly = []; hover = null; if (re) { const n0 = lostN(), id = re.id; re.p = p; setTool('select'); sel = { t: 'room', id }; return shaped(re, n0, `「${re.name}」の形を直しました`); }
    reId = null; toast(`「${C.ROOMS[pick.poly].n}」を描きました`); addRoom(pick.poly, p);
  }
  function polyAdd(x, y) {
    const l = poly[poly.length - 1], f = poly[0]; if (poly.length > 2 && Math.hypot(x - f[0], y - f[1]) < 1) return closePoly(); if (!l || l[0] !== x || l[1] !== y) poly.push([x, y]);
    const r = cv.getBoundingClientRect(), u = cam.x + x * cam.s, v = cam.y + y * cam.s, m = 70; if (u < m) cam.x += m - u; if (u > r.width - m) cam.x -= u - r.width + m; if (v < 150) cam.y += 150 - v; if (v > r.height - 150) cam.y -= v - r.height + 150; hover = null; draw(); hintUi();
  }
  function pbar() {
    const e = $('#pbar'), on = view === 'plan' && tool === 'poly'; if (e.hidden === on) e.hidden = !on; $('#undo').disabled = !undo.length && !(on && poly.length); document.body.classList.toggle('poly', on); if (!on) return;
    if (!e.firstChild) e.innerHTML = '<div class="pm"></div><div class="pr"><button data-q="back">1点戻す</button><button data-q="clear">描き直す</button><button data-q="end" class="pri">ここで完成</button><label><input type="checkbox" id="orth"> 直角にそろえる</label></div><div class="pr pn"><span>次の角まで</span><input type="number" id="plen" value="1820" min="10" max="30000" step="10" inputmode="decimal" aria-label="次の角までの長さ（mm）"><span>mm</span><button data-d="-1,0" aria-label="左へ">←</button><button data-d="0,-1" aria-label="上へ">↑</button><button data-d="0,1" aria-label="下へ">↓</button><button data-d="1,0" aria-label="右へ">→</button></div>';
    const n = poly.length, c = n > 2 ? closed() : [], ok = c.length > 2 && !crossed(c) && C.area(c) >= 5e4, re = reId && F().rooms.find(r => r.id === reId), nm = re ? esc(re.name) : C.ROOMS[pick.poly].n; e.querySelector('.pm').innerHTML = !n ? `<b>「${nm}」を${re ? '描き直す' : '一点ずつ描く'}</b>　最初の角を指定してください` : `<b>「${nm}」 ${n}点</b>　${n < 3 ? '次の角を指定してください' : ok ? `いま完成すると ${(C.area(c) / (P.module * P.module * 2)).toFixed(1)}帖` : c.length > 2 && crossed(c) ? '線が交わっています' : '角がまっすぐ並んでいます'}`;
    e.querySelectorAll('[data-q=back],[data-q=clear],[data-d]').forEach(b => b.disabled = !n); e.querySelector('[data-q=end]').disabled = !ok; $('#orth').checked = orth;
  }
  $('#pbar').onclick = e => {
    const q = e.target.dataset.q, d = e.target.dataset.d; if (q === 'back') { poly.pop(); hover = null; } if (q === 'clear') { poly = []; hover = null; } if (q === 'end') return closePoly();
    if (d) { const v = parseFloat($('#plen').value), l = poly[poly.length - 1], [x, y] = d.split(',').map(Number); if (!(v >= 10 && v <= 30000)) return toast('10〜30000の数字で入れてください'); return polyAdd(Math.round((l[0] + x * v) * 100) / 100, Math.round((l[1] + y * v) * 100) / 100); } if (q) { draw(); hintUi(); }
  };
  $('#pbar').onchange = e => { if (e.target.id === 'orth') { orth = e.target.checked; hover = null; draw(); hintUi(); } };
  function addRoom(type, p) {
    const r = { id: C.uid(), type, name: C.ROOMS[type].n, p }, U = P.floors[k + 1]; F().rooms.push(r); sel = { t: 'room', id: r.id };
    if (type === 'kaidan' && U && U.rooms.length) { const s = C.stairs(P, k).find(q => q.o === r); if (s && !s.t.some(t => C.topRoom(U.rooms, ...t.c))) { U.rooms.push({ id: C.uid(), type, name: r.name, p: p.map(q => q.slice()) }); commit(); return toast(`${k + 2}階の同じ場所にも「階段」を作りました`); } } // 上の階が空いていれば、上がった先の場所も作る
    commit();
  }
  function cancel() { if (drag && drag.wait) return settle(); if (grp.length) { if (drag && drag.undo) { P = JSON.parse(snap0); derive(); } drag = null; return setG([]); } if (drag && drag.undo) { P = JSON.parse(snap0); derive(); } drag = null; if (poly.length) poly.pop(); else if (shp) { shp = null; ui(); } else if (calib) calib = null; else if (umove) umove = false; else if (tool !== 'select') setTool('select'); else { sel = null; ui(); } draw(); hintUi(); }

  // ---- 編集の操作 ----
  // AIで描き直した図面は、部屋を全部消したら元の写真も一緒に消す
  const clr = () => { if (U() && U().ai && !F().rooms.length) F().under = null; };
  function del() { if (grp.length) { for (const t in SETS) F()[SETS[t]] = F()[SETS[t]].filter(o => !inG(t, o.id)); grp = []; clr(); commit(); return hintUi(); } if (!sel) return; const a = F()[SETS[sel.t]], i = a.findIndex(o => o.id === sel.id); if (i >= 0) a.splice(i, 1); sel = null; clr(); commit(); }
  function copy() { if (grp.length) { clip = copyG(); return toast(grp.length + '個をコピーしました'); } const o = cur(); if (o) { clip = { t: sel.t, o: JSON.parse(JSON.stringify(o)) }; toast('コピーしました'); } }
  function paste(c) {
    c = c || clip; if (!c) return; if (c.grp) return pasteG(c); const o = JSON.parse(JSON.stringify(c.o)), d = P.module / 2; o.id = C.uid();
    if (o.p) o.p = o.p.map(q => [q[0] + d, q[1] + d]); else if (o.x1 != null) { o.x1 += d; o.x2 += d; o.y1 += d; o.y2 += d; }
    else if (c.t === 'open') { o.x += Math.cos(o.a) * (o.w + 200); o.y += Math.sin(o.a) * (o.w + 200); } else { o.x += d; o.y += d; if (o.tx != null) { o.tx += d; o.ty += d; } }
    F()[SETS[c.t]].push(o); sel = { t: c.t, id: o.id }; commit();
  }
  function rotate(a) {
    const o = cur(); if (tool === 'item' && !(o && !hover)) { ghostRot = ((ghostRot == null ? (hover && hover.it ? hover.it.r : 0) : ghostRot) + a) % 360; if (hover && hover.it) hover.it = ghost(hover.x, hover.y); return draw(); }
    if (!o) return; if (sel.t === 'item') { o.r = (o.r + a + 360) % 360; commit(); } if (sel.t === 'open') { const n = (o.fu ? 1 : 0) + (o.fv ? 2 : 0), m = (n + 1) % 4; o.fu = m & 1; o.fv = m >> 1; commit(); }
    if (sel.t === 'room') { const b = C.bbox(o.p); o.p = o.p.map(q => [b[0] + (b[3] - q[1]), b[1] + (q[0] - b[0])]); if (o.aw) o.aw.s = { n: 'e', e: 's', s: 'w', w: 'n' }[o.aw.s]; commit(); }
  }
  addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#dlg').open) return; const c = e.ctrlKey || e.metaKey, K = e.key.toLowerCase();
    if (view === '3d') { if (v3.mode === 'walk' && !c && (/^arrow/.test(K) || 'wasdqe'.includes(K))) { keys[K.replace('arrow', '')] = 1; e.preventDefault(); wake(); } if (!c) return; }
    if (c && K === 'z') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); } else if (c && K === 'y') { e.preventDefault(); step(redo, undo); }
    else if (c && K === 's') { e.preventDefault(); saveNow().then(() => saveErr || toast('この端末に保存しました')); } else if (c && K === 'p') { e.preventDefault(); printDlg(); }
    else if (view !== 'plan') return;
    else if (c && K === 'c') copy(); else if (c && K === 'v') { if (clip) { e.preventDefault(); paste(); } } else if (c && K === 'd') { e.preventDefault(); const o = cur(); if (grp.length) pasteG(copyG()); else if (o) paste({ t: sel.t, o }); }
    else if (c && K === 'a') { e.preventDefault(); setTool('range'); setG(inside([-1e9, -1e9, 1e9, 1e9])); }
    else if (c) return; else if (K === 'delete' || K === 'backspace') del(); else if (K === 'escape') cancel(); else if (K === 'enter' && poly.length > 2) closePoly(); else if (K === 'r') rotate(90); else if (K === 'f') { const o = cur(); if (tool === 'item' || tool === 'open') { ghostFlip ^= 1; if (hover && hover.it) hover.it.f = ghostFlip; if (hover && hover.q) hover.q.o.fu = ghostFlip; draw(); } else if (o && sel.t === 'item') { o.f = o.f ? 0 : 1; commit(); } else if (o && sel.t === 'open') { o.fu = o.fu ? 0 : 1; commit(); } }
    else if (K === ' ') { e.preventDefault(); space = true; cv.style.cursor = 'grab'; }
    else if (/^arrow/.test(K) && grp.length) { e.preventDefault(); const big = grp.some(g => g.t === 'room' || g.t === 'wall' || g.t === 'item' && LIST[gObj(g).type].stair), g = big ? step_() : e.shiftKey ? 100 : 10; shiftG(JSON.parse(JSON.stringify(F())), K === 'arrowleft' ? -g : K === 'arrowright' ? g : 0, K === 'arrowup' ? -g : K === 'arrowdown' ? g : 0); commit(); }
    else if (/^arrow/.test(K)) { const o = cur(); if (!o || sel.t === 'open') return; e.preventDefault(); const g = sel.t === 'room' || sel.t === 'wall' ? step_() : e.shiftKey ? 100 : 10, x = K === 'arrowleft' ? -g : K === 'arrowright' ? g : 0, y = K === 'arrowup' ? -g : K === 'arrowdown' ? g : 0; if (o.p) o.p = o.p.map(q => [q[0] + x, q[1] + y]); else if (o.x1 != null) { o.x1 += x; o.x2 += x; o.y1 += y; o.y2 += y; } else { o.x += x; o.y += y; } commit(); }
    else { const t = { v: 'select', h: 'room', p: 'poly', t: 'open', i: 'item', w: 'wall', m: 'dim', l: 'text', y: 'roof', s: 'range', n: 'note' }[K]; if (t) setTool(t); }
  });
  addEventListener('keyup', e => { if (e.key === ' ') space = false; delete keys[e.key.toLowerCase().replace('arrow', '')]; }); addEventListener('blur', () => { space = false; for (const q in keys) delete keys[q]; });

  // ---- 左の道具と部品 ----
  const IC = {
    select: '<path d="M5 3l14 8-6 1.5L10 19z" fill="#ffd23f" stroke="#a86a00"/>',
    range: '<path d="M3 4h15v13H3z" fill="#ffe3ee" stroke="#e0457b" stroke-width="2" stroke-dasharray="3.2 2.2"/><path d="M11 10l10 5-4.3 1.2L14 21z" fill="#ffd23f" stroke="#a86a00"/>',
    room: '<path d="M4 4h9v9H4z" fill="#ffb454" stroke="#b5651d"/><path d="M13 4h7v9h-7z" fill="#8fd16a" stroke="#4d8a2f"/><path d="M4 13h16v7H4z" fill="#6cc3f5" stroke="#1c78ad"/>',
    open: '<path d="M3 20h18" stroke="#6b4a2b" stroke-width="2.4"/><path d="M7 20V8a12 12 0 0 1 11 12z" fill="#ffe0b0" stroke="#d9822b"/><path d="M7 20V8" stroke="#a8541a" stroke-width="2.6"/>',
    item: '<path d="M5 12V6h14v6" fill="#ffab91" stroke="#c2452d"/><path d="M3 11h4v3h10v-3h4v7H3z" fill="#ff7f5c" stroke="#c2452d"/><path d="M5 18v2M19 18v2" stroke="#6b4a2b"/>',
    wall: '<path d="M3 5h18v14H3z" fill="#e57b4f" stroke="#a3431c"/><path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19" stroke="#ffe7d6" stroke-width="1.2"/>',
    note: '<path d="M3 4h14v9H9l-4 4v-4H3z" fill="#fff3c4" stroke="#d92d20" stroke-width="1.8"/><path d="M6 7.5h8M6 10h5" stroke="#d92d20"/><path d="M12 20l1-3.5 6-6 2.5 2.5-6 6z" fill="#ffb454" stroke="#8a5200"/>',
    imp: '<path d="M4 3h10l5 5v13H4z" fill="#fff" stroke="#5b6b7a"/><path d="M7 17h9M7 13h3v4M13 10v7" stroke="#2f6fb5"/><path d="M19 1v7M16 5l3 3.4L22 5" stroke="#e0457b" stroke-width="2.4" fill="none"/>',
    text: '<path d="M5 6h14M12 6v13" stroke="#8e44ad" stroke-width="2.8"/>',
    dim: '<path d="M4 6v12M20 6v12" stroke="#1c78ad" stroke-width="2"/><path d="M5 12h14M8 9l-3 3 3 3M16 9l3 3-3 3" stroke="#e0457b" stroke-width="2"/>',
    roof: '<path d="M5 11h14v9H5z" fill="#ffe9b8" stroke="#a86a00"/><path d="M2 12L12 4l10 8z" fill="#e0453a" stroke="#9c2018"/><path d="M10 20v-5h4v5z" fill="#4fa3e0" stroke="#1c6aa5"/>',
    file: '<path d="M6 3h8l4 4v14H6z" fill="#fff" stroke="#1c78ad"/><path d="M14 3v4h4" stroke="#1c78ad"/><path d="M12 11v6M9 14h6" stroke="#2aa84a" stroke-width="2.4"/>',
    openf: '<path d="M3 19V6h6l2 2h8v3" fill="#ffc93c" stroke="#a86a00"/><path d="M3 19l3-8h16l-3 8z" fill="#ffe083" stroke="#a86a00"/>',
    save: '<path d="M4 4h13l3 3v13H4z" fill="#4a8df0" stroke="#1f4fa3"/><path d="M8 4v5h7V4z" fill="#dbe8ff" stroke="#1f4fa3"/><path d="M7 20v-7h10v7z" fill="#fff" stroke="#1f4fa3"/>',
    print: '<path d="M7 9V4h10v5z" fill="#fff" stroke="#5a6a7a"/><path d="M4 9h16v8H4z" fill="#7fb7c9" stroke="#33697b"/><path d="M7 14h10v6H7z" fill="#fff6c9" stroke="#5a6a7a"/>',
    wide: '<path d="M3 9V4h5M21 9V4h-5M3 15v5h5M21 15v5h-5" stroke="#0b7c86" stroke-width="2.6"/><path d="M8 9h8v6H8z" fill="#bfe6ea" stroke="#0b7c86"/>',
    turn: '<path d="M19 12a7 7 0 1 1-2.5-5.4M17 2v5h-5" stroke="#1c78ad" stroke-width="2.6"/>',
    undo: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H8" stroke="#e8792b" stroke-width="2.6"/>',
    redo: '<path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h6" stroke="#2aa84a" stroke-width="2.6"/>',
    del: '<path d="M6 8h12l-1 13H7z" fill="#ff7b6b" stroke="#b3261e"/><path d="M4 7h16M9 7V4h6v3" stroke="#b3261e" stroke-width="2"/><path d="M10 11v7M14 11v7" stroke="#fff"/>',
    side: '<path d="M3 4h18v16H3z" fill="#fff" stroke="#6a3fa0"/><path d="M14 4h7v16h-7z" fill="#cdb4f5" stroke="#6a3fa0"/><path d="M16 8h3M16 12h3M16 16h3" stroke="#6a3fa0"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" stroke="#1c78ad" stroke-width="2.6"/>',
    style: '<path d="M12 3a9 8.500 0 1 0 0 17c2 0 2-1.600 1.400-2.600-.8-1.500 0-2.900 1.800-2.900H18c2 0 3-1.500 3-3.500C21 6.500 17 3 12 3z" fill="#fff1d6" stroke="#8a5a2b"/><circle cx="7.500" cy="11" r="1.700" fill="#e0453a" stroke="none"/><circle cx="10" cy="7" r="1.700" fill="#ffb420" stroke="none"/><circle cx="14.500" cy="6.800" r="1.700" fill="#2aa84a" stroke="none"/><circle cx="17.500" cy="10" r="1.700" fill="#2f6fb5" stroke="none"/>',
    pers: '<path d="M4 11l9 3v7l-9-3z" fill="#ffe2a0" stroke="#a86a00"/><path d="M13 14l8-4v7l-8 4z" fill="#ffc86b" stroke="#a86a00"/><path d="M2 11l7-7 13 5-8 6z" fill="#e0453a" stroke="#9c2018"/>' };
  const ib = (at, ic, n, tt) => `<button ${at} title="${tt || n}"><svg viewBox="0 0 24 24">${IC[ic]}</svg>${n}</button>`;
  $('#files').innerHTML = ib('data-f="new"', 'file', '新規', '新しく描く（今の図面は端末に残ります）') + ib('data-f="open"', 'openf', '開く') + ib('data-f="imp"', 'imp', '取り込み', '写真・PDF・CADの図面を取り込む') + ib('data-f="save"', 'save', '保存', '保存（Ctrl+S）');
$('#edit').innerHTML = ib('id="undo"', 'undo', '戻す', '元に戻す（Ctrl+Z）') + ib('id="redo"', 'redo', 'やり直し', 'やり直す（Ctrl+Y）') + ib('id="del"', 'del', '削除', '選んだものを削除（Deleteキー）') + ib('data-turn', 'turn', '図面回転', '図面全体を右に90°回す');
  $('#acts').innerHTML = ib('id="bw"', 'wide', '広く使う', '上の帯と左の欄をしまって、図面を広く使う／戻す') + ib('id="print"', 'print', '印刷', '印刷・PDF') + ib('id="bp"', 'pers', 'パース', 'パースの小窓を開く／閉じる') + ib('id="by"', 'style', 'デザイン', 'デザイン提案（カントリー調・シンプル・ビンテージなど）を選ぶ') + ib('id="bs"', 'side', '家の設定', '面積・屋根・色の欄を開く／閉じる') + (document.fullscreenEnabled ? ib('id="bf"', 'full', '全画面', '画面いっぱいに広げる／戻す') : '');
  // スマホでは、戻す・やり直し・削除を図面の上に置いて、いつでも押せるようにする
  const small = matchMedia('(max-width:760px)'), place = () => small.matches ? $('#stage').append($('#edit')) : $('#files').after($('#edit')); place(); small.addEventListener('change', () => { place(); if (P) ui(); });
  for (const q of ['#bar', '#palette']) $(q).addEventListener('wheel', e => { const t = $(q); if (small.matches && Math.abs(e.deltaY) > Math.abs(e.deltaX) && t.scrollWidth > t.clientWidth) { t.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  $('#del').onclick = () => { settle(); if (!sel && !grp.length) return; del(); toast('削除しました（「戻す」で元に戻せます）'); };
  $('#by').onclick = () => design();
  $('#bs').onclick = () => { settle(); if (sel) { sel = null; side = true; draw(); } else side = !side; ui(); };
  if ($('#bf')) $('#bf').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast('この画面では全画面にできません'));
  $('#files').onclick = async e => { const b = e.target.closest('button'); if (!b) return; settle(); if (b.dataset.f === 'imp') return pickDraw(); if (b.dataset.f === 'open') return menu(); await saveNow(); if (b.dataset.f === 'save') return saveErr || toast('この端末に保存しました'); load(C.newProject()); saveNow(); setTool('room'); };
  const TOOLS = [['select', '選択', 'V'], ['range', '範囲選択', 'S'], ['room', '部屋', 'H'], ['open', '建具', 'T'], ['wall', '壁', 'W'], ['item', '部品', 'I'], ['roof', '屋根', 'Y'], ['dim', '寸法', 'M'], ['text', '文字', 'L'], ['note', '工事メモ', 'N']];
  $('#tools').innerHTML = TOOLS.map(t => `<button data-t="${t[0]}" title="${t[1]}（${t[2]}キー）"><svg viewBox="0 0 24 24">${IC[t[0]]}</svg>${t[1]}</button>`).join('');
  $('#tools').onclick = e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.t); };
  function setTool(t) { settle(); innM = false; grp = []; if (view !== 'plan') setView('plan'); tool = t; poly = []; shp = null; reId = null; hover = null; ghostRot = null; ghostFlip = 0; calib = null; umove = false; if (t !== 'select') sel = null; cv.style.cursor = t === 'select' ? 'default' : 'crosshair'; ui(); palette(); draw(); }
  function thumb(c, fn, w, h, cw = 84, ch = 54) { const q = 2; c.width = cw * q; c.height = ch * q; const s = Math.min((cw - 10) / w, (ch - 8) / h); fn(PL.canvas(c.getContext('2d'), s * q, cw / 2 * q, ch / 2 * q, 1.5, 0)); }
  function openThumb(c, i, n, cw, ch) { const d = C.OPENS[i], sw = /swing|oyako|double/.test(d.sym), dw = d.w, up = sw ? Math.min(dw, 950) / 2 : 0, e = dw / 2 + 250, ww = { x1: -e, y1: up, dx: 1, dy: 0, nx: 0, ny: -1, len: e * 2, T: 120 }, q = { o: { type: i, fu: 0, fv: 0, n }, wall: ww, s0: 250, s1: 250 + dw }; thumb(c, g => { [[0, 250], [250 + dw, e * 2]].forEach(s => g.poly(PL.wallQuad(ww, s[0], s[1]), { fill: '#4a5058', stroke: null })); if (i === 'nuki') g.line(-dw / 2, up, dw / 2, up, { dash: [3, 3], w: .8 }); PL.open(g, q, '#22262b'); }, e * 2, sw ? dw * 1.15 : 600, cw, ch); }
  const seg = (at, v, o) => `<div class="seg">${Object.entries(o).map(([a, t]) => `<button data-${at}="${a}" class="${String(a) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  const pnum = (l, key, v, st, u) => `<label class="f"><span>${l}</span><input type="number" data-c="${key}" value="${v}" step="${st}"><em>${u || 'mm'}</em></label>`;
  const VAR = t => ({ slide: { 2: '2枚', 3: '3枚', 4: '4枚' }, fold: { 1: '1組', 2: '2組', 3: '3組', 4: '4組' } })[C.OPENS[t].sym];
  function palette() {
    const el = $('#palette'), top = el.scrollTop, group = (L, f) => { const g = {}; for (const i in L) (g[L[i].g] = g[L[i].g] || []).push(i); return Object.entries(g).map(([n, a]) => `<h4>${n}</h4><div class="pg">${a.map(f).join('')}</div>`).join(''); };
    $('#lt').textContent = { select: 'はじめかた', range: '範囲選択', room: '部屋', poly: '部屋', open: '建具', item: '部品', wall: '壁', dim: '寸法', text: '文字', roof: '屋根', note: '工事メモ', pickr: '部屋を拾う' }[tool];
    if (tool === 'room' || tool === 'poly') el.innerHTML = seg('t', tool, { room: '四角', poly: '一点ずつ' }) + `<div class="rl">${Object.keys(C.ROOMS).map(i => `<button class="pi ${pick[tool] === i ? 'on' : ''}" data-i="${i}"><i style="background:${C.ROOMS[i].fill}"></i>${C.ROOMS[i].n}</button>`).join('')}</div>`;
    else if (tool === 'open' && innM) {
      el.innerHTML = `<div class="cfg iop"><p class="gn"><b>内窓（二重サッシ）</b><br>図面の窓を押すと付きます。もう一度押すと外れます。</p><div class="lb">開き方</div>${seg('ik', innK, IK)}<div class="lb">ガラス</div>${seg('ig', innG, IG)}<div class="row"><button class="pri" data-ia="1">この階の窓すべてに付ける</button><button data-ia="0">この階の内窓をすべて外す</button></div><div class="row"><button data-inn="0">建具の一覧にもどる</button></div></div><p>室内側に緑の線で入ります。「おまかせ」は、窓の大きさと枚数に合わせて開き方を決めます。</p>`;
    } else if (tool === 'open') {
      const t = pick.open, d = C.OPENS[t], f = conf(t), v = VAR(t), n = f.n || (d.sym === 'fold' ? 2 : d.panes);
      el.innerHTML = `<div class="cfg"><button class="pri" data-inn="1">内窓（二重サッシ）を付ける</button></div><div class="cfg"><div class="smp"><b>${d.n}</b><canvas id="smp"></canvas></div>${v ? seg('n', n, v) : ''}${d.glass ? seg('iw', f.inn ? 1 : 0, { 0: '内窓なし', 1: '内窓つき' }) : ''}${t === 'nuki' ? '' : seg('two', two ? 1 : 0, { 1: '2点で幅', 0: '決まった幅' }) + (two ? '' : pnum('幅', 'w', f.w, 10)) + pnum('高さ', 'h', f.h, 50) + pnum('上端の高さ', 'top', f.top, 50)}</div>` + group(C.OPENS, i => `<button class="pi th ${t === i ? 'on' : ''}" data-i="${i}"><canvas></canvas>${C.OPENS[i].n}</button>`);
      openThumb($('#smp'), t, n, 170, 76); el.querySelectorAll('.pi').forEach(b => openThumb(b.firstChild, b.dataset.i));
    } else if (tool === 'item') { el.innerHTML = '<div class="cfg"><button data-stp="1">階段を一点ずつ描く（多角形）</button></div>' + group(LIST, i => `<button class="pi th ${pick.item === i ? 'on' : ''}" data-i="${i}"><canvas></canvas>${LIST[i].n}</button>`); el.querySelectorAll('.pi').forEach(b => { const i = b.dataset.i, d = LIST[i]; if (d) thumb(b.firstChild, g => PL.item(g, { type: i, x: 0, y: 0, r: 0, w: d.w, d: d.d, h: d.h, f: 0 }, { stroke: '#333c44' }), Math.max(d.w, 300), Math.max(d.d, 300) * (i === 'zataku' ? 2.6 : 1)); }); }
    else if (tool === 'roof') { const R = P.roof, fl = R.type === 'riku', ed = !fl && R.type !== 'kata'; el.innerHTML = `<div class="cfg">${seg('rt', R.type, { yose: '寄棟', kiri: '切妻', kata: '片流れ', riku: '平ら' })}${fl ? '' : pnum('勾配', 'pitch', R.pitch, .5, '寸') + pnum('軒の出', 'eave', R.eave, 50)}${ed ? pnum('けらばの出', 'kera', R.kera, 50) : ''}</div>${ed ? '<p><span style="color:#0f8ea3">水色＝軒</span>、<span style="color:#15803d">緑＝けらば（妻側）</span><br>辺をクリックすると、軒とけらばが入れ替わります。短い2辺をけらばにすると切妻です。</p>' : ''}<p>ここで変えるのは一番上の階の屋根です。下の階の屋根は自動で付きます。</p>`; }
    else if (tool === 'note') el.innerHTML = `<div class="cfg">${seg('nm', noteM, { memo: 'メモを書く', pen: '手書き' })}${noteM === 'memo' ? `<div class="kd">${kinds(noteK)}</div>` : `<div class="kd">${['#d92d20', '#1769d2', '#d97000', '#15803d', '#22262b'].map(c => `<button class="sw ${c === penC ? 'on' : ''}" data-pc="${c}" style="background:${c}" aria-label="色"></button>`).join('')}</div>${seg('pw', penW, { 25: '細', 50: '中', 110: '太' })}`}</div>${noteM === 'memo' ? '<p>工事する所をクリックすると、内容を書く欄が出ます。引き出し線は自動で付きます。</p><p>ドラッグすると、メモを置く位置も決められます。</p>' : '<p>図面の上を、指やマウスでなぞって書きます。</p>'}<p>直すときは「選択」にして、メモや線をクリック。ダブルクリックで書き直せます。</p>`;
    else if (tool === 'pickr') el.innerHTML = `<div class="cfg"><div class="row"><button class="pri" data-pa="1">部屋名から自動で拾う</button><button data-pa="2">下図の設定</button></div></div><p>下図の部屋の中をクリックすると、壁に囲まれた四角を部屋にします。</p><p>拾えない所は「部屋」でなぞってください。</p>`;
    else if (tool === 'range') {
      const n = {}; grp.forEach(g => n[g.t] = (n[g.t] || 0) + 1); const ks = Object.keys(n), J = { room: '部屋', open: '建具', item: '部品', wall: '壁', text: '文字', dim: '寸法', note: 'メモ', pen: '手書き' };
      el.innerHTML = grp.length ? `<div class="cfg"><p class="gn"><b>${grp.length}個</b>を選択中<br>${ks.map(t => J[t] + n[t]).join('・')}</p><div class="row"><button data-g="dup">複製</button><button data-g="copy">コピー</button><button data-g="none">選択をやめる</button><button class="del" data-g="del">削除</button></div>${ks.length > 1 ? `<div class="row">${ks.map(t => `<button data-g="only" data-k="${t}">${J[t]}だけ</button>`).join('')}</div>` : ''}</div><p>選んだものの上をドラッグすると、まとめて動きます。</p>` : `<div class="cfg"><div class="row"><button data-g="all">この階をすべて選ぶ</button>${clip && clip.grp ? '<button data-g="paste">貼り付け</button>' : ''}</div></div><p>ドラッグで四角く囲むと、中のものをまとめて選びます。</p><p>部屋は全体を囲むと選ばれます。クリックで1つずつ足したり外したりもできます。</p>`;
    } else el.innerHTML = { select: '<p>① <b>部屋</b>：種類を選び、図面の角を2か所クリック（ドラッグでも可）。壁と寸法は自動です。</p><p>② <b>建具</b>：壁の上を2か所クリックすると、その幅で付きます。</p><p>③ <b>部品</b>：家具・設備・階段を置く。</p><p>④ <b>屋根</b>：辺をクリックして寄棟・切妻を切り替え。</p><p>⑤ <b>パース</b>：小窓で立体を見ながら描けます。</p><p><b>直すとき</b>：「選択」で建具・部屋・部品を押すと、右の欄で種類や形を変えられます。</p><p>図面の移動：何もない所をドラッグ（右ドラッグはいつでも）<br>拡大縮小：ホイール／2本指</p>', wall: '<p>ドラッグで間仕切りや腰壁を足します。高さは、描いた後に右の欄で変えられます。</p><p>部屋の境の壁をなくすときは「建具」→「壁なし」です。</p>', dim: '<p>測りたい所をドラッグすると寸法線が入ります。部屋の寸法は自動で出ます。</p>', text: '<p>文字を入れたい所をクリックします。</p>' }[tool];
    el.scrollTop = top;
  }
  // いま付けた建具には、左の欄の変更をそのまま反映する
  const live = () => { const o = cur(), f = conf(pick.open); if (o && sel.t === 'open' && o.type === pick.open) { o.h = f.h; o.sill = f.top - f.h; if (f.n) o.n = f.n; if (C.OPENS[o.type].glass) { if (f.inn && !o.inn) C.setInn(o, innK, innG); if (!f.inn) C.offInn(o); } commit(); } palette(); };
  $('#palette').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
    if (s.nm) { noteM = s.nm; return palette(); } if (s.kind) { noteK = s.kind; return palette(); } if (s.pc) { penC = s.pc; return palette(); } if (s.pw) { penW = +s.pw; return palette(); } if (s.pa) return s.pa === '1' ? pickAll() : underDlg();
    if (s.g) { if (s.g === 'del') $('#del').click(); if (s.g === 'dup') pasteG(copyG()); if (s.g === 'copy') { copy(); toast(grp.length + '個をコピーしました。別の階に切り替えて「貼り付け」もできます'); } if (s.g === 'paste') pasteG(clip); if (s.g === 'none') setG([]); if (s.g === 'all') setG(inside([-1e9, -1e9, 1e9, 1e9])); if (s.g === 'only') setG(grp.filter(g => g.t === s.k)); return; }
    if (s.inn) { settle(); innM = s.inn === '1'; sel = null; hover = null; ui(); palette(); draw(); return hintUi(); } if (s.ia) return innAll(s.ia === '1'); if (s.iw) { conf(pick.open).inn = +s.iw; return live(); }
    if (s.ik || s.ig) { if (s.ik) innK = s.ik; else innG = s.ig; const o = cur(); if (o && sel.t === 'open' && C.hasInn(o)) { C.setInn(o, innK, innG); commit(); } return palette(); }
    if (s.stp) { pick.poly = pick.room = 'kaidan'; sel = null; setTool('poly'); pick.poly = pick.room = 'kaidan'; palette(); return hintUi(); }
    if (s.t) return setTool(s.t); if (s.n) { conf(pick.open).n = +s.n; return live(); } if (s.two) { settle(); two = s.two === '1'; hover = null; palette(); return hintUi(); }
    if (s.rt) { P.roof.type = s.rt; if (s.rt === 'kata' && !'nsew'.includes(P.roof.dir)) P.roof.dir = 's'; commit(); return palette(); }
    if (!s.i) return; settle(); if (tool === 'room' || tool === 'poly') pick.room = pick.poly = s.i; else pick[tool] = s.i; ghostRot = null; ghostFlip = 0; if (sel) { sel = null; ui(); draw(); }
    if (tool === 'open') palette(); else $('#palette').querySelectorAll('.pi').forEach(q => q.classList.toggle('on', q === b)); hintUi();
  };
  $('#palette').addEventListener('change', e => {
    const key = e.target.dataset.c; if (!key) return; let v = parseFloat(e.target.value); if (!isFinite(v)) return palette();
    if (tool === 'roof') { P.roof[key] = key === 'pitch' ? Math.max(.5, Math.min(15, v)) : Math.max(0, Math.min(3000, v)); commit(); return palette(); }
    const f = conf(pick.open); f[key] = Math.round(key === 'top' ? Math.max(100, Math.min(6000, v)) : Math.max(100, Math.min(12000, v))); live();
  });
  // 浮いた欄を、見出しをつかんで動かす
  function floating(el, hd) { hd.addEventListener('pointerdown', e => { if (e.target.closest('button') || innerWidth <= 760 && el.id === 'left') return; const a = el.getBoundingClientRect(), b = el.offsetParent.getBoundingClientRect(), dx = e.clientX - a.left, dy = e.clientY - a.top; hd.setPointerCapture(e.pointerId); const mv = q => { el.style.left = Math.max(0, Math.min(b.width - a.width, q.clientX - b.left - dx)) + 'px'; el.style.top = Math.max(0, Math.min(b.height - 40, q.clientY - b.top - dy)) + 'px'; el.style.right = el.style.bottom = 'auto'; }, end = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', end); hd.removeEventListener('pointercancel', end); }; hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end); }); }
  floating($('#left'), $('#lh')); floating($('#pers'), $('#psh')); 
  // 左の欄をたたむ／上の帯もしまって図面を広く使う（選んだ状態は端末に残す）
  const keepUi = (q, v) => { try { localStorage.setItem(q, v ? '1' : ''); } catch (e) { } }, wasUi = q => { try { return !!localStorage.getItem(q); } catch (e) { return false; } };
  function foldLeft(v) { root_.toggle('lmin', v); $('#lm').textContent = v ? 'ひらく' : 'たたむ'; $('#left').style.cssText = ''; }
  function wide(v) { root_.toggle('wide', v); $('#bw').classList.toggle('on', v); foldLeft(v); }
  const again = () => requestAnimationFrame(() => { if (view === 'plan') fit(); else if (view === 'cmp') cmpUi(); });
  $('#lm').onclick = () => { foldLeft(!folded()); keepUi('madori-fold', folded()); again(); };
  $('#bw').onclick = () => { const v = !root_.contains('wide'); wide(v); keepUi('madori-wide', v); keepUi('madori-fold', v); again(); if (v) toast('上の帯と左の欄をしまいました。もう一度「広く使う」を押すと戻ります'); };
  wide(wasUi('madori-wide')); foldLeft(wasUi('madori-fold'));
  const fine = matchMedia('(pointer:fine)').matches;
  function hintUi() {
    ubar(); pbar(); fixb(); if (shp && (!sel || sel.t !== 'room')) shp = null;
    let s = ''; if (view === 'plan') s = tool === 'open' && innM ? '内窓を付ける窓を押す（もう一度押すと外れる）' : shp ? { ss: '上り口（1段目）にする辺を、階段の線の上で指定', se: '上がりきりにする辺を、階段の線の上で指定', add: '角を足したい所を、部屋の線の上で指定', rem: 'なくしたい角を指定', cut: 'L字に欠きたい角を指定' }[shp] + (fine ? '（Escでやめる）' : '') : umove ? '下図をドラッグして動かす（Escか右クリックで終わる）' : calib ? '下図の上で、長さの分かる2点をクリック（' + calib.pts.length + '/2）' : tool === 'select' ? (sel ? '' : F().rooms.length ? '' : '「部屋」を選んで、図面の上をドラッグしてください') : { range: grp.length ? '選んだものの上をドラッグして移動' : 'ドラッグで囲んで、まとめて選ぶ', room: drag && drag.wait ? '反対の角をクリック（右クリックでやめる）' : '「' + C.ROOMS[pick.room].n + '」の角をクリックし、反対の角をもう一度クリック（ドラッグでも可）', roof: P.floors.some(f => f.rooms.length) ? (['kata', 'riku'].includes(P.roof.type) ? '左の欄で屋根の形を選べます' : '辺をクリックすると、軒とけらば（妻側）が入れ替わります') : '先に部屋を描いてください', poly: poly.length ? '次の角をクリック。最初の赤い点に戻ると完成（右クリックで1点戻る）' : '角を順にクリックして「' + C.ROOMS[pick.poly].n + '」を描く', open: isTwo() ? (drag && drag.k === 'dir' ? '開く向きにマウスを動かして、クリックで決定' : drag && drag.wait ? '終わりの位置をクリック（同じ所なら標準の幅）' : '「' + C.OPENS[pick.open].n + '」の始まりを、壁の上でクリック') : '壁をクリックして「' + C.OPENS[pick.open].n + '」を付ける' + (fine ? '（F：左右反転）' : ''), item: 'クリックで「' + LIST[pick.item].n + '」を置く' + (fine ? '（R：回転、F：反転）' : ''), wall: 'ドラッグで壁を引く' + (fine ? '（Alt：斜めも可）' : ''), dim: 'ドラッグで寸法を測る', text: '文字を入れる所をクリック', note: noteM === 'pen' ? 'なぞって書く' : '工事する所をクリックして、内容を書く', pickr: '下図の部屋の中をクリック' }[tool];
    if (view === '3d' && !GL) s = 'この端末・ブラウザは立体表示（WebGL2）に対応していません'; $('#hint').textContent = s;
  }

  // ---- 右の欄 ----
  const SCHEMES = [['南仏風', '#c2573a', '#fbe7b8', '#2f7f78'], ['青い屋根', '#2f6fb5', '#fdfaf2', '#e08a2e'], ['森', '#4c7a46', '#f0e2c0', '#a8482e'], ['さくら', '#8a4a5e', '#fbd9dc', '#7a4f2e'], ['空色', '#4a5568', '#bfe0ef', '#f2b632'], ['和風', '#4a4f57', '#eee6d6', '#7a4f2e']]; // 名前, 屋根, 外壁, 玄関ドア
  const num = (l, key, v, u, st, mn) => `<label class="f"><span>${l}</span><input type="number" data-p="${key}" value="${Math.round(v * 10) / 10}" step="${st || 10}" min="${mn == null ? 0 : mn}"><em>${u || 'mm'}</em></label>`;
  const seld = (l, key, v, o) => `<label class="f"><span>${l}</span><select data-p="${key}">${Object.entries(o).map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
  const colr = (l, key, v) => `<label class="f"><span>${l}</span><input type="color" data-p="${key}" value="${v}"></label>`;
  const names = L => Object.fromEntries(Object.entries(L).map(([a, b]) => [a, b.n]));
  const openP = () => { // スマホでは、選んだものが欄に隠れないように図面をずらす
    const e = $('#props'), o = cur(); e.classList.add('open'); if (!o || !small.matches || view !== 'plan') return; const b = o.p ? C.bbox(o.p) : null, x = b ? (b[0] + b[2]) / 2 : o.x != null ? o.x : (o.x1 + o.x2) / 2, y = b ? (b[1] + b[3]) / 2 : o.y != null ? o.y : (o.y1 + o.y2) / 2, r = cv.getBoundingClientRect(), h = e.getBoundingClientRect().top - r.top, u = cam.x + x * cam.s, v = cam.y + y * cam.s;
    if (v > h - 50 || v < 60) cam.y += Math.max(90, h * .62) - v; if (u < 40 || u > r.width - 40) cam.x += r.width / 2 - u; draw();
  };
  function ui() {
    $('#title').textContent = P.name; document.title = P.name + ' - マドリックス'; $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
    document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === view)); document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', view === 'plan' && b.dataset.t === (tool === 'poly' ? 'room' : tool))); $('#bp').classList.toggle('on', pers);
    $('#floors').innerHTML = (P.reno && view !== 'cmp' ? `<span class="seg rs"><button data-side="before" class="${P.reno.now === 'before' ? 'on' : ''}">リフォーム前</button><button data-side="after" class="${P.reno.now === 'after' ? 'on' : ''}">リフォーム後</button></span>` : '') + (view === 'plan' && tool !== 'roof' ? P.floors.map((_, i) => `<button data-f="${i}" class="${i === k ? 'on' : ''}">${i + 1}階</button>`).join('') + (P.floors.length < 3 ? '<button data-f="add" title="上の階を足す">＋階</button>' : '') + (U() ? `<span class="seg"><button data-f="under" title="取り込んだ元の図面の設定">元の図面</button><button data-f="hide">${U().hide ? '出す' : '隠す'}</button><button data-f="off" title="取り込んだ元の図面を消す">消す</button></span>` : '') : '');
    const o = cur(), el = $('#props'); gridUi(); let h = '<button class="closeP" data-a="close">閉じる</button>'; if (!sel) el.classList.toggle('open', side && small.matches);
    const on = sel ? tool === 'select' && shut !== sel.id : side; el.classList.toggle('show', on); $('#del').disabled = !sel && !grp.length; $('#bs').classList.toggle('on', !sel && side);
    if (o && sel.t === 'room') {
      const inf = D.info.get(o.id), rc = C.isRect(o.p), b = C.bbox(o.p), M2 = P.module * P.module * 2;
      h += `<h3>部屋</h3>${seld('種類', 'type', o.type, names(C.ROOMS))}<label class="f"><span>名前</span><input type="text" data-p="name" value="${esc(o.name)}"></label><div class="stat"><span>広さ</span><b class="big">${(inf.area / M2).toFixed(1)}<small>帖</small></b></div><div class="stat"><span>面積</span>${(inf.area / 1e6).toFixed(2)} ㎡</div>` + (C.isOut(o) ? '' : (q => `<div class="stat"><span>床／天井</span>${q.area.toFixed(2)}／${q.kind === 'in' ? q.area.toFixed(2) : '−'} ㎡</div><div class="stat"><span>壁（窓・戸を除く）</span>${q.wall.toFixed(2)} ㎡</div>`)(C.summary(P).floors[k].rooms.find(q => q.r === o)) + num('天井の高さ', 'ch', o.ch || P.ceil, 'mm', 10, 1000));
      if (rc) h += num('よこ', 'rw', b[2] - b[0]) + num('たて', 'rh', b[3] - b[1]); h += stairUi(o) + shapeUi(o);
      h += seld('床', 'floor', o.floor || (C.ROOMS[o.type] || {}).floor, C.FLOORS) + (C.isOut(o) ? '' : colr('壁の色', 'wall', o.wall || P.look.wall) + seld('1面だけ変える', 'aws', o.aw ? o.aw.s : '', { '': 'しない', n: '図面の上の壁', s: '図面の下の壁', w: '図面の左の壁', e: '図面の右の壁' }) + (o.aw ? colr('その壁の色', 'awc', o.aw.c) + seld('その仕上げ', 'awm', o.aw.m, STYLE.MATS) : '')) + `<label class="f"><input type="checkbox" id="lk" ${linkWalls ? 'checked' : ''} style="flex:none"> となりの部屋の壁も一緒に動かす</label>${C.isOut(o) ? '' : '<div class="row"><button data-a="sty">この部屋のデザイン提案</button></div>'}<div class="row"><button data-a="front">上に重ねる</button><button data-a="back">下に重ねる</button></div><div class="row"><button data-a="rot">90°回転</button><button data-a="dup">複製</button></div>`;
    } else if (o && sel.t === 'open') {
      const d = C.OPENS[o.type], q = D.opens.find(q => q.o === o); h += `<h3>建具</h3>${q && q.wall ? '' : '<div class="warn">壁からはずれています。壁の上へ動かすか、削除してください。</div>'}${pickType(o)}${num('幅', 'w', o.w)}${VAR(o.type) ? seld('枚数', 'n', o.n || (d.sym === 'fold' ? (o.w > 1100 ? 2 : 1) : d.panes), VAR(o.type)) : ''}`;
      if (o.type !== 'nuki') h += num('高さ', 'h', o.h) + num('床から', 'sill', o.sill, 'mm', 10, -500) + (d.glass ? seld('内窓（二重サッシ）', 'inn', o.inn ? 1 : 0, { 0: 'なし', 1: '付ける' }) + (o.inn ? seld('内窓の開き方', 'ik', o.ik || 'auto', IK) + seld('内窓のガラス', 'ig', o.ig || 'none', IG) : '') : '') + (d.glass ? '' : colr('色', 'color', o.color || (d.ent ? P.look.door : P.look.inDoor))) + '<div class="row"><button data-a="fu">左右反転</button><button data-a="fv">内外反転</button></div><div class="row"><button data-a="dup">複製</button></div>';
    } else if (o && sel.t === 'item') {
      const d = LIST[o.type]; h += `<h3>部品</h3>${pickType(o)}${num('幅', 'w', o.w)}${num('奥行', 'd', o.d)}${d.stair ? '' : num('高さ', 'h', o.h)}${d.stair ? '' : num('床から', 'z', o.z != null ? o.z : d.z || 0)}${num('向き', 'r', o.r, '度', 15)}<div class="row"><button data-a="rot">90°回転</button><button data-a="flip">反転</button><button data-a="dup">複製</button></div>${d.stair ? '<h4>階段</h4>' + stepUi(o, stairOf(o)) + keepBox(o) + '<p class="note">上の階の床は自動で抜けます。自由な形の階段は「部屋」→「一点ずつ」→「階段」で描けます。</p>' : ''}`;
    } else if (o && sel.t === 'wall') h += `<h3>追加した壁</h3>${seld('高さ', 'h', o.h, { 0: '天井まで', 900: '腰壁 900', 1100: '腰壁 1100', 1500: '1500', 1800: '1800' })}${num('厚み', 't', o.t || C.T_INT)}<div class="stat"><span>長さ</span>${Math.round(Math.hypot(o.x2 - o.x1, o.y2 - o.y1)).toLocaleString()} mm</div>`;
    else if (o && sel.t === 'text') h += `<h3>文字</h3><label class="f"><span>内容</span><input type="text" data-p="s" value="${esc(o.s)}"></label>${num('大きさ', 'size', o.size || 220)}${colr('色', 'c', o.c || '#22262b')}`;
    else if (o && sel.t === 'note') h += `<h3>工事メモ</h3>${seld('種類', 'kind', o.kind, names(C.NOTES))}<textarea data-p="s">${esc(o.s)}</textarea>${num('文字', 'size', o.size || 200)}<div class="row"><button data-a="nedit">書き直す</button><button data-a="ntip">${o.tx == null ? '引き出し線を付ける' : '引き出し線をなくす'}</button><button data-a="dup">複製</button></div>`;
    else if (o && sel.t === 'pen') h += `<h3>手書き</h3>${colr('色', 'c', o.c)}${seld('太さ', 'lw', o.lw, { 25: '細', 50: '中', 110: '太' })}`;
    else if (o) h += `<h3>寸法線</h3><div class="stat"><span>長さ</span>${Math.round(Math.hypot(o.x2 - o.x1, o.y2 - o.y1)).toLocaleString()} mm</div>`;
    if (o) h += '<div class="row"><button class="del" data-a="del">削除</button></div>';
    else {
      const s = C.summary(P), R = P.roof, L = P.look, lost = P.floors.reduce((a, _, i) => a + C.derive(P, i).opens.filter(q => !q.wall).length, 0);
      h += `<h3>建物</h3><div class="stat"><span>延床面積</span><b class="big">${(s.total / 3.305785).toFixed(1)}<small>坪</small></b></div><div class="stat"><span></span>${s.total.toFixed(2)} ㎡</div>${P.floors.map((_, i) => `<div class="stat"><span>${i + 1}階</span>${s.floors[i].area.toFixed(2)} ㎡</div>`).join('')}${lost ? `<div class="warn">壁からはずれた建具が${lost}か所あります（赤い丸）。</div>` : ''}
<h4>屋根</h4>${seld('形', '#roof.type', R.type, { yose: '寄棟', kiri: '切妻', kata: '片流れ', riku: '陸屋根（平ら）', ...(R.type === 'free' ? { free: '辺ごとに指定' } : {}) })}${R.type === 'kiri' ? seld('棟の向き', '#roof.dir', ['x', 'y'].includes(R.dir) ? R.dir : 'auto', { auto: '自動', x: '図面の左右', y: '図面の上下' }) : ''}${R.type === 'kata' ? seld('低い側', '#roof.dir', 'nsew'.includes(R.dir) ? R.dir : 's', { s: '図面の下', n: '図面の上', e: '図面の右', w: '図面の左' }) : ''}${R.type !== 'riku' ? num('勾配', '#roof.pitch', R.pitch, '寸', .5, .5) + num('軒の出', '#roof.eave', R.eave, 'mm', 50) : ''}${['kiri', 'free'].includes(R.type) ? num('けらばの出', '#roof.kera', R.kera, 'mm', 50) : ''}${colr('屋根の色', '#roof.color', R.color)}
<h4>デザイン提案</h4><div class="row" style="margin-top:0"><button data-a="sty">${L.sty ? 'いま：' + C.STYLES[L.sty].n + '（選び直す）' : 'カントリー調・シンプルなどから選ぶ'}</button></div>
<h4>外まわりの配色（まとめて変える）</h4><div class="sch">${SCHEMES.map((c, i) => `<button data-a="sch" data-i="${i}" class="${c[1] === R.color && c[2] === L.ext && c[3] === L.door ? 'on' : ''}"><svg viewBox="0 0 40 28"><path d="M6 12h28v15H6z" fill="${c[2]}"/><path d="M1 13L20 1l19 12z" fill="${c[1]}"/><path d="M17 17h7v10h-7z" fill="${c[3]}"/></svg>${c[0]}</button>`).join('')}</div>
<h4>外まわり・内装の色</h4>${seld('外壁', '#look.extMat', L.extMat, { siding: 'サイディング', plain: '塗り壁', boards: '板張り', tile: 'タイル', brick: 'レンガ' })}${colr('外壁の色', '#look.ext', L.ext)}${colr('サッシ', '#look.sash', L.sash)}${colr('玄関ドア', '#look.door', L.door)}${colr('室内ドア', '#look.inDoor', L.inDoor)}${colr('室内の壁', '#look.wall', L.wall)}<div class="row"><button data-a="conf">寸法・方位の設定</button></div>`;
    }
    el.innerHTML = h; el.querySelectorAll('[data-th]').forEach(c => sel.t === 'item' ? itemThumb(c, c.dataset.th) : openThumb(c, c.dataset.th)); hintUi(); if (view === 'table') table(); if (view === 'cmp') cmpUi(); document.body.className = view === '3d' ? 'v3' : view === 'table' ? 'vt' : view === 'cmp' ? 'vc' : ''; if (on) document.body.classList.add('side'); if (tool === 'select') document.body.classList.add('ts'); if (view === 'plan' && (P.reno || U())) document.body.classList.add('hasf'); if (talk) document.body.classList.add('talk'); ubar(); pbar();
  }
  $('#props').addEventListener('change', e => {
    if (e.target.id === 'kw') { const o = cur(); if (!o) return; if (e.target.checked) delete o.keep; else o.keep = 1; return commit(); }
    if (e.target.id === 'lk') { linkWalls = e.target.checked; return; } if (e.target.id === 'sq') { square = e.target.checked; return; } const key = e.target.dataset.p; if (!key) return; let v = e.target.value; if (e.target.type === 'number') { v = parseFloat(v); if (!isFinite(v)) return ui(); v = Math.max(parseFloat(e.target.min) || (e.target.min === '0' ? 0 : -1e5), Math.min(30000, v)); }
    if (key[0] === '#') { const [a, b] = key.slice(1).split('.'); P[a][b] = b === 'pitch' ? Math.max(.5, Math.min(15, v)) : v; commit(); if (tool === 'roof') palette(); return; }
    const o = cur(); if (!o) return;
    if (['w', 'd'].includes(key) && sel.t !== 'room') v = Math.max(50, v); if (key === 'h' && sel.t !== 'wall') v = Math.max(5, v);
    if (sel.t === 'room' && key === 'type') { if (o.name === (C.ROOMS[o.type] || {}).n || !o.name) o.name = C.ROOMS[v].n; o.type = v; delete o.floor; }
    else if (key === 'stk') setSteps(o, v);
    else if (/^el\d/.test(key)) return edgeLen(o, +key.slice(2), v); else if (key === 'n') o.n = +v; else if (key === 'inn') +v ? C.setInn(o, innK, innG) : C.offInn(o); else if (key === 'ik' || key === 'ig') C.setInn(o, key === 'ik' ? v : o.ik, key === 'ig' ? v : o.ig);
    else if (key === 'aws') { if (v) o.aw = { s: v, c: o.aw ? o.aw.c : '#7f9fb0', m: o.aw ? o.aw.m : 'plain' }; else delete o.aw; } else if (key === 'awc') o.aw.c = v; else if (key === 'awm') o.aw.m = v;
    else if (key === 'ch') { if (v === P.ceil) delete o.ch; else o.ch = Math.min(6000, v); }
    else if (key === 'rw' || key === 'rh') { const b = C.bbox(o.p); v = Math.max(300, v); const ax = key === 'rw' ? 0 : 1, i = o.p.findIndex((a, i) => { const c = o.p[(i + 1) % 4]; return Math.abs(a[1 - ax] - c[1 - ax]) < .5 && c[ax] > a[ax]; }); return edgeLen(o, i, v); }
    else if (sel.t === 'wall' || key === 'lw') o[key] = +v; else o[key] = v; commit();
  });
  $('#props').onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const o = cur(), a = b.dataset.a; if (a === 'close') { if (sel) shut = sel.id; else side = false; $('#props').classList.remove('open'); return ui(); } if (a === 'conf') return confDlg(); if (a === 'sty') return design(sel && sel.t === 'room' ? sel.id : null); if (a === 'sch') { const c = SCHEMES[b.dataset.i]; P.roof.color = c[1]; P.look.ext = c[2]; P.look.door = c[3]; return commit(); } if (!o) return;
    if (a === 'pk') { pk = pk === o.id ? '' : o.id; return ui(); } if (a === 'ty') return retype(b.dataset.ty); if (a === 'shp') { shp = shp === b.dataset.m ? null : b.dataset.m; if (shp) $('#props').classList.remove('open'); ui(); return draw(); } if (a === 'redraw') { const id = o.id, t = o.type; setTool('poly'); reId = id; pick.poly = pick.room = t; $('#props').classList.remove('open'); palette(); hintUi(); return draw(); }
    if (a === 'stm' || a === 'stp' || a === 'sta') { const s = stairOf(o); if (!s) return; setSteps(o, a === 'sta' ? 0 : s.n + (a === 'stp' ? 1 : -1)); return commit(); }
    if (a === 'srev') { const g = C.ends(P, k, o); o.st = Object.assign({}, o.st, { n: o.p.length, s: g.e, e: g.s }); return commit(); }
    if (a === 'sup') { const U = P.floors[k + 1]; U.rooms.push({ id: C.uid(), type: 'kaidan', name: C.ROOMS.kaidan.n, p: o.p.map(q => q.slice()) }); commit(); return toast(`${k + 2}階の同じ場所に「階段」を作りました`); }
    if (a === 'nedit') return editNote(); if (a === 'ntip') { if (o.tx == null) { o.tx = o.x; o.ty = o.y + 700; } else { delete o.tx; delete o.ty; } return commit(); }
    if (a === 'del') del(); if (a === 'dup') paste({ t: sel.t, o }); if (a === 'rot') rotate(90); if (a === 'flip') { o.f = o.f ? 0 : 1; commit(); } if (a === 'fu' || a === 'fv') { o[a] = o[a] ? 0 : 1; commit(); }
    if (a === 'front' || a === 'back') { const r = F().rooms; r.splice(r.indexOf(o), 1); a === 'front' ? r.push(o) : r.unshift(o); commit(); }
  };
  $('#floors').onclick = e => { if (e.target.dataset.side) return swapSide(e.target.dataset.side); const f = e.target.dataset.f; if (!f) return; settle(); grp = []; if (f === 'under') return underDlg(); if (f === 'hide') { if (U().hide) delete U().hide; else U().hide = 1; return commit(); } if (f === 'off') return offUnder(); if (f === 'add') { P.floors.push(C.newFloor()); k = P.floors.length - 1; sel = null; commit(); } else { k = +f; sel = null; poly = []; hover = null; refresh(); } };
  document.querySelectorAll('[data-turn]').forEach(b => b.onclick = turnAll);
  $('#zoom').onclick = e => { const z = e.target.dataset.z; if (!z) return; if (view === '3d') { if (z === 'fit') { camSet = false; if (v3.mode === 'walk') startWalk(); } else v3.dist *= z === 'in' ? .85 : 1.18; return wake(); } const r = cv.getBoundingClientRect(); z === 'fit' ? fit() : zoomAt(z === 'in' ? 1.25 : .8, r.width / 2, r.height / 2); };
  $('#undo').onclick = () => step(undo, redo); $('#redo').onclick = () => step(redo, undo); $('#print').onclick = () => printDlg();
  $('#views').onclick = e => { const v = e.target.dataset.v; if (v) setView(v); };
  const on3 = () => view === '3d' || pers;
  function showPers(v) { pers = v; $('#pers').hidden = !v; if (v) { $('#pv').append(gc); $('#pers').append($('#bar3d')); gc.hidden = $('#bar3d').hidden = false; if (v3.mode === 'walk') v3.mode = 'all'; camSet = false; start3d(); } else { $('#plan').after(gc); $('#pad').before($('#bar3d')); gc.hidden = $('#bar3d').hidden = view !== '3d'; } $('#bp').classList.toggle('on', v); }
  $('#bp').onclick = () => { if (view !== 'plan') { setView('plan'); showPers(true); } else showPers(!pers); };
  $('#psh').onclick = e => { const a = e.target.dataset.w; if (a === 'x') showPers(false); if (a === 'big') setView('3d'); };
  function setView(v) { settle(); grp = []; if (v !== 'plan' && pers) { showPers(false); camSet = false; } view = v; sel = null; cv.hidden = v !== 'plan'; $('#gl').hidden = !on3(); $('#table').hidden = v !== 'table'; $('#cmp').hidden = v !== 'cmp'; if (v === 'cmp') { side = false; cm.f = k; cm.hot = 0; cm.s = 0; } $('#zoom').hidden = v === 'table' || v === 'cmp'; $('#zoom [data-turn]').hidden = v !== 'plan'; $('#bar3d').hidden = !on3(); ui(); if (v === 'plan') { fitted ? draw() : fit(); } if (v === '3d') start3d(); else { $('#pad').hidden = true; if (pers) wake(); } }

  // ---- 立体 ----
  let GL = null, dirty3d = true, camSet = false, built = ''; const keys = {}, gc = $('#gl');
  const v3 = { mode: 'all', fl: 0, low: false, yaw: .65, pitch: .42, dist: 20, t: [0, 1, 0], eye: [0, 0, 0], season: 'mid', hour: 10 };
  function start3d() { if (!GL) { try { GL = VIEW3D.Renderer(gc); } catch (e) { console.error(e); } } bar3d(); hintUi(); wake(); }
  function bar3d() {
    const b = (k2, v, t) => `<button data-${k2}="${v}" class="${String(v3[k2]) === String(v) ? 'on' : ''}">${t}</button>`;
    $('#bar3d').innerHTML = `<span class="seg">${b('mode', 'all', '外観')}${b('mode', 'floor', '間取り')}${b('mode', 'walk', '中を歩く')}</span>${v3.mode !== 'all' ? `<span class="seg">${P.floors.map((f, i) => f.rooms.length ? b('fl', i, (i + 1) + '階') : '').join('')}</span>` : ''}${v3.mode === 'floor' ? `<label><input type="checkbox" id="low" ${v3.low ? 'checked' : ''}>壁を低く</label>` : ''}<span class="seg big3">${b('season', 'summer', '夏至')}${b('season', 'mid', '春秋')}${b('season', 'winter', '冬至')}</span><label class="big3">日当たり <input type="range" id="hour" min="5" max="19" step="0.25" value="${v3.hour}"><span id="hh"></span></label><button data-a="png">画像で保存</button>`;
    hh(); $('#pad').hidden = v3.mode !== 'walk' || view !== '3d';
  }
  const hh = () => $('#hh').textContent = Math.floor(v3.hour) + ':' + String(v3.hour % 1 * 60).padStart(2, '0');
  $('#bar3d').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a) return savePng(); for (const q of ['mode', 'fl', 'season']) if (b.dataset[q] != null) { v3[q] = q === 'fl' ? +b.dataset[q] : b.dataset[q]; if (q !== 'season') { camSet = false; if (!P.floors[v3.fl] || !P.floors[v3.fl].rooms.length) v3.fl = 0; if (v3.mode === 'walk') startWalk(); } } bar3d(); wake(); });
  $('#bar3d').addEventListener('input', e => { if (e.target.id === 'hour') { v3.hour = +e.target.value; hh(); } if (e.target.id === 'low') v3.low = e.target.checked; wake(); });
  function startWalk(room) {
    const f = P.floors[v3.fl] || P.floors[0], big = room || f.rooms.filter(r => C.isIn(r)).sort((a, b) => C.area(b.p) - C.area(a.p))[0], M = P.module; if (!big) { v3.eye = [0, 2, 0]; return; } const b = C.bbox(big.p), w = b[2] - b[0], h = b[3] - b[1];
    let p = [b[0] + w * .88, b[1] + h * .16], best = -1; for (const q of [[.9, .12], [.1, .88], [.9, .88], [.1, .12]]) { const x = b[0] + w * q[0], y = b[1] + h * q[1], d = Math.min(2500, ...f.items.filter(i => LIST[i.type].g !== '電気').map(i => Math.hypot(i.x - x, i.y - y) - Math.max(i.w, i.d) / 2)) + (big.aw && { n: q[1] > .5, s: q[1] < .5, e: q[0] < .5, w: q[0] > .5 }[big.aw.s] ? 2500 : 0); if (C.topRoom(f.rooms, x, y) === big && d > best + 50) { best = d; p = [x, y]; } }
    v3.eye = [p[0] / 1000, (P.base + P.floorH * v3.fl + 1500) / 1000, p[1] / 1000]; v3.yaw = Math.atan2(p[0] - (b[0] + w / 2), p[1] - (b[1] + h / 2)); v3.pitch = .08; camSet = true;
  }
  let raf3 = 0, lastT = 0; function wake() { if (!raf3 && on3()) raf3 = requestAnimationFrame(tick); }
  function scene() { const m = v3.mode === 'floor' ? v3.fl : 'all', key = m + '/' + v3.low; if (dirty3d || built !== key) { GL.set(VIEW3D.build(P, m, v3.low)); dirty3d = false; built = key; } return GL.scene; }
  function camera() {
    const s = scene(); if (!camSet) { if (v3.mode === 'walk') startWalk(); else { const a = gc.clientWidth / Math.max(1, gc.clientHeight), top = v3.mode === 'all' ? s.H + 3 : 1; v3.t = [s.c[0], top * .34, s.c[1]]; v3.dist = Math.max(s.r, 5) * (v3.mode === 'all' ? 2.35 : 2.2) * Math.max(1, 1.25 / a); v3.yaw = v3.mode === 'all' ? .6 : .25; v3.pitch = v3.mode === 'all' ? .3 : 1.02; } camSet = true; }
    const cp = Math.cos(v3.pitch), d = [Math.sin(v3.yaw) * cp, Math.sin(v3.pitch), Math.cos(v3.yaw) * cp];
    if (v3.mode === 'walk') return { eye: v3.eye, target: v3.eye.map((v, i) => v - d[i]), fov: 1.15, near: .06 };
    const e = v3.t.map((v, i) => v + d[i] * v3.dist); e[1] = Math.max(.3, e[1]); return { eye: e, target: v3.t, fov: .72, near: .3 };
  }
  function tick(t) {
    raf3 = 0; if (!on3() || !GL) return; const q = Math.min(2, devicePixelRatio || 1), w = Math.round(gc.clientWidth * q), h = Math.round(gc.clientHeight * q); if (!w) return; if (gc.width !== w || gc.height !== h) { gc.width = w; gc.height = h; }
    const dt = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t; let mv = false;
    if (v3.mode === 'walk') { const f = (keys.w || keys.up ? 1 : 0) - (keys.s || keys.down ? 1 : 0), s = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), r = (keys.left || keys.q ? 1 : 0) - (keys.right || keys.e ? 1 : 0); if (f || s || r) { mv = true; v3.yaw += r * dt * 1.6; const S = 2.2 * dt, a = Math.sin(v3.yaw), b = Math.cos(v3.yaw); v3.eye = [v3.eye[0] - a * f * S + b * s * S, v3.eye[1], v3.eye[2] - b * f * S - a * s * S]; } }
    GL.render(camera(), C.sun(P.north, v3.season, v3.hour)); if (mv) wake();
  }
  const p3 = new Map(); let pz = null;
  gc.addEventListener('pointerdown', e => { try { gc.setPointerCapture(e.pointerId); } catch (_) { } p3.set(e.pointerId, [e.clientX, e.clientY, e.button]); pz = null; });
  gc.addEventListener('pointermove', e => {
    const o = p3.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; p3.set(e.pointerId, [e.clientX, e.clientY, o[2]]);
    const pan = (x, y) => { const s = v3.dist * .0011, a = Math.sin(v3.yaw), b = Math.cos(v3.yaw); v3.t[0] -= b * x * s + a * y * s; v3.t[2] -= -a * x * s + b * y * s; };
    if (p3.size === 2) { const a = [...p3.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pz) v3.dist = Math.max(2, Math.min(90, v3.dist * pz / d)); pz = d; pan(dx / 2, dy / 2); }
    else if (o[2] === 2 || o[2] === 1 || e.shiftKey) pan(dx, dy);
    else if (v3.mode === 'walk') { v3.yaw += dx * .004; v3.pitch = Math.max(-1.3, Math.min(1.3, v3.pitch + -dy * .004)); } else { v3.yaw -= dx * .007; v3.pitch = Math.max(-.02, Math.min(1.54, v3.pitch + dy * .006)); } wake();
  });
  const p3e = e => { p3.delete(e.pointerId); pz = null; }; gc.addEventListener('pointerup', p3e); gc.addEventListener('pointercancel', p3e); gc.addEventListener('contextmenu', e => e.preventDefault());
  gc.addEventListener('wheel', e => { e.preventDefault(); if (v3.mode === 'walk') { const s = -e.deltaY * .002; v3.eye = [v3.eye[0] - Math.sin(v3.yaw) * s, v3.eye[1], v3.eye[2] - Math.cos(v3.yaw) * s]; } else v3.dist = Math.max(2, Math.min(90, v3.dist * Math.exp(e.deltaY * .001))); wake(); }, { passive: false });
  $('#pad').addEventListener('pointerdown', e => { const q = e.target.dataset.k; if (!q) return; e.preventDefault(); e.target.setPointerCapture(e.pointerId); keys[q === 'a' ? 'left' : q === 'd' ? 'right' : q] = 1; wake(); });
  for (const t of ['pointerup', 'pointercancel']) $('#pad').addEventListener(t, () => { ['w', 's', 'left', 'right'].forEach(q => delete keys[q]); }); $('#pad').addEventListener('contextmenu', e => e.preventDefault());
  // 別の大きさで1枚描いて画像にする（印刷用）
  // ---- デザイン提案（style.js） ---- 変えた姿を今の図面に当てはめた絵にする。図面そのものは変えない
  const spot = (Q, g) => { for (let i = 0; i < Q.floors.length; i++) { const r = Q.floors[i].rooms.find(r => r.id === g); if (r) return [i, r]; } const at = /^f\d$/.test(g) ? +g[1] : Q.floors.findIndex(f => f.rooms.some(r => C.isIn(r))); return [Math.max(0, at), null]; };
  function design(scope) { settle(); if (P.reno && P.reno.now === 'before') { swapSide('after'); toast('リフォーム後の図面に切り替えました'); } STYLE.open(scope && F().rooms.some(r => r.id === scope) ? scope : null); }
  function pics(f, g) {
    const P0 = P, keep = JSON.stringify([v3.fl, v3.eye, v3.yaw, v3.pitch, v3.mode]), c0 = camSet; try { if (!GL) GL = VIEW3D.Renderer(gc); if (!GL) return null;
      P = JSON.parse(JSON.stringify(P0)); f(P); const [fl, rm] = spot(P, g), s = VIEW3D.build(P, 'all', false), d = s.r * 2.9, ty = (s.H + 3) * .42, sun = C.sun(P.north, 'mid', 10); GL.set(s);
      const out = shot(1000, 594, { eye: [s.c[0] + Math.sin(.6) * d * .95, ty + d * .2, s.c[1] + Math.cos(.6) * d * .95], target: [s.c[0], ty, s.c[1]], fov: .6, near: .3 }, {}, sun); v3.fl = fl; v3.mode = 'walk'; startWalk(rm);
      const cp = Math.cos(v3.pitch), dir = [Math.sin(v3.yaw) * cp, Math.sin(v3.pitch), Math.cos(v3.yaw) * cp]; return { out, in: shot(1000, 594, { eye: v3.eye, target: v3.eye.map((v, i) => v - dir[i]), fov: 1.15, near: .06 }, {}, sun) };
    } catch (e) { console.error(e); return null; } finally { P = P0; [v3.fl, v3.eye, v3.yaw, v3.pitch, v3.mode] = JSON.parse(keep); camSet = c0; dirty3d = true; wake(); }
  }
  function useStyle(f, g, keep, name) {
    settle(); if (keep && !P.reno) keepBefore(); f(P); commit(); const any = P.floors.some(q => q.rooms.length); if (any) { const [fl, rm] = spot(P, g); v3.mode = g === 'out' ? 'all' : 'walk'; v3.fl = fl; camSet = false; setView('3d'); if (v3.mode === 'walk') startWalk(rm); bar3d(); wake(); }
    toast(`「${name}」に変えました（「戻す」で元に戻せます）`);
  }
  const keepBefore = () => { P.reno = { now: 'after', other: take(P) }; P.reno.other.floors.forEach(f => { f.notes = []; f.pens = []; }); cm.s = 0; };
  function shot(w, h, camf, o, sun) { if (!GL) GL = VIEW3D.Renderer(gc); if (!GL) return ''; gc.width = w; gc.height = h; GL.render(camf, sun || C.sun(P.north, v3.season, v3.hour), o); const u = gc.toDataURL(o && o.plain ? 'image/png' : 'image/jpeg', .93); return u; }
  const ART = !!window.claude, dlP = ART ? window.claude.use('downloads') : null;
  const dl = async (name, blob) => {
    if (ART) { const d = await dlP.catch(() => null); if (!d) return toast('この画面ではファイルに保存できません'); name = name.replace(/[\\/:*?"<>|]/g, '_'); const x = /\.dxf$/.test(name); try { await d.save({ filename: x ? name + '.txt' : name, data: blob }); toast(x ? '保存しました。名前の最後の「.txt」を消すとDXFとして開けます' : '保存しました'); } catch (e) { if (e.code !== 'declined') toast('保存できませんでした'); } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]/g, '_'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  };
  function savePng() { if (!GL) return; tick(performance.now()); GL.render(camera(), C.sun(P.north, v3.season, v3.hour)); gc.toBlob(b => dl(P.name + '_立体.png', b)); }

  // ---- 面積・建具の表 ----
  const sm = o => `${o.w.toLocaleString()} × ${o.h.toLocaleString()}`;
  const noteRows = () => P.floors.flatMap((f, i) => f.notes.map(o => { const t = C.topRoom(f.rooms, o.tx == null ? o.x : o.tx, o.tx == null ? o.y : o.ty); return `<tr><td>${i + 1}</td><td class="l">${t ? esc(t.name) : ''}</td><td class="l" style="color:${C.NOTES[o.kind].c};font-weight:600">${C.NOTES[o.kind].n}</td><td class="l">${esc(o.s).replace(/\n/g, '<br>')}</td></tr>`; }));
  const NHEAD = '<tr><th>階</th><th class="l">場所</th><th class="l">種類</th><th class="l">工事の内容</th></tr>', noteTable = () => { const r = noteRows(); return r.length ? `<h2>工事内容の一覧</h2><div class="tw"><table class="t">${NHEAD}${r.join('')}</table></div>` : ''; };
  function tables(s) {
    const f2 = v => v.toFixed(2); let h = `<h2>面積表</h2><div class="tw"><table class="t"><tr><th>項目</th><th>㎡</th><th>坪</th></tr>${s.floors.map((f, i) => f.rooms.length ? `<tr><td>${i + 1}階 床面積</td><td>${f2(f.area)}</td><td>${f2(f.area / 3.305785)}</td></tr>` : '').join('')}<tr class="sum"><td>延床面積</td><td>${f2(s.total)}</td><td>${f2(s.total / 3.305785)}</td></tr><tr><td>建築面積（概算）</td><td>${f2(s.foot)}</td><td>${f2(s.foot / 3.305785)}</td></tr>${P.site ? `<tr><td>敷地面積</td><td>${f2(P.site)}</td><td>${f2(P.site / 3.305785)}</td></tr><tr><td>建ぺい率／容積率（概算）</td><td colspan="2">${(s.foot / P.site * 100).toFixed(1)}％ ／ ${(s.total / P.site * 100).toFixed(1)}％</td></tr>` : ''}</table></div>`;
    const o = s.opens; h += `<h2>建具表</h2><div class="tw"><table class="t"><tr><th>記号</th><th class="l">種類</th><th>幅 × 高さ (mm)</th><th>床から</th>${P.floors.map((_, i) => `<th>${i + 1}階</th>`).join('')}<th>計</th></tr>${o.length ? (() => { let a = 0, b = 0; return o.map(q => `<tr><td>${C.OPENS[q.o.type].g === '窓' ? 'AW' + ++a : 'WD' + ++b}</td><td class="l">${C.OPENS[q.o.type].n}${C.hasInn(q.o) ? '＋' + C.innName(q.o) : ''}</td><td>${sm(q.o)}</td><td>${q.o.sill}</td>${P.floors.map((_, i) => `<td>${q.by[i] || ''}</td>`).join('')}<td>${q.n}</td></tr>`).join(''); })() : '<tr><td colspan="9">まだありません</td></tr>'}</table></div>`;
    return h + roomTable(s);
  }
  // 部屋ごとの床・天井・壁の面積。ed＝天井の高さを書き込める表にする
  function roomTable(s, ed) {
    const f2 = v => v.toFixed(2); let h = `<h2>${ed ? '部屋ごとの床・天井・壁の面積' : '部屋別の仕上げ数量'}</h2>${ed ? `<label class="f chh"><span>天井の高さ（全体）</span><input type="number" data-ch="all" value="${P.ceil}" step="10" min="1000" max="6000"><em>mm</em></label>` : ''}<div class="tw"><table class="t"><tr><th>階</th><th class="l">部屋</th><th>帖</th><th>天井高 mm</th><th>床 ㎡</th><th>天井 ㎡</th><th>壁 ㎡</th><th>巾木 m</th><th class="l">床材</th></tr>${s.floors.map((f, i) => f.rooms.map(q => `<tr><td>${i + 1}</td><td class="l">${esc(q.r.name)}</td><td>${q.kind === 'void' ? '' : q.jo.toFixed(1)}</td><td>${q.kind === 'out' ? '' : ed ? `<input type="number" data-ch="${q.r.id}" data-fl="${i}" value="${q.r.ch || P.ceil}" step="10" min="1000" max="6000" aria-label="${esc(q.r.name)}の天井の高さ" class="${q.r.ch ? 'own' : ''}">` : q.r.ch || P.ceil}</td><td>${q.kind === 'void' ? '' : f2(q.area)}</td><td>${q.kind === 'in' ? f2(q.area) : ''}</td><td>${q.kind === 'out' ? '' : f2(q.wall)}</td><td>${q.kind === 'in' ? f2(q.peri) : ''}</td><td class="l">${C.FLOORS[q.r.floor || C.ROOMS[q.r.type].floor]}</td></tr>`).join('') + (f.rooms.some(q => q.kind === 'in') ? (a => `<tr class="sum"><td>${i + 1}</td><td class="l">屋内の計</td><td></td><td></td><td>${f2(a('area'))}</td><td>${f2(a('area'))}</td><td>${f2(a('wall'))}</td><td>${f2(a('peri'))}</td><td></td></tr>`)(v => f.rooms.filter(q => q.kind === 'in').reduce((t, q) => t + q[v], 0)) : '')).join('')}</table></div>`;
    return h + (ed ? '<p class="note">寸法は壁の中心から中心で計算しています。壁は、窓・戸・壁なしの部分を引いた面積です。部屋の天井の高さを書き換えると、その部屋だけ変わります（空にすると全体の高さに戻ります）。</p>' : '');
  }
  const NOTE = '<p class="note">面積と数量は壁の中心線で計算した目安です。建築面積は軒・ポーチ・バルコニーを含みません。確認申請などには、建築士が確かめた数値を使ってください。</p>';
  $('#table').addEventListener('change', e => { const s = e.target.dataset; if (!s.ch) return; const t = e.target.value.trim(), v = Math.max(1000, Math.min(6000, parseFloat(t))); if (s.ch === 'all') { if (!isFinite(v)) return ui(); P.ceil = v; P.floorH = Math.max(v + 200, P.floorH); } else { const r = P.floors[+s.fl].rooms.find(q => q.id === s.ch); if (!r) return; if (!isFinite(v) || v === P.ceil) delete r.ch; else r.ch = v; } commit(); });
  function table() { const s0 = C.summary(P); $('#table').innerHTML = roomTable(s0, 1) + tables(s0).split('<h2>部屋別の仕上げ数量')[0] + noteTable() + NOTE + '<div class="row" style="max-width:420px"><button id="csv">表計算ソフト用（CSV）で保存</button></div>'; $('#csv').onclick = () => { const q = v => { v = v.replace(/,/g, ''); if (/^[=+@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }, rows = []; $('#table').querySelectorAll('h2,tr').forEach(e => rows.push(e.tagName === 'H2' ? '\r\n' + q(e.textContent) : [...e.children].map(c => q(c.firstElementChild && c.firstElementChild.tagName === 'INPUT' ? c.firstElementChild.value : c.textContent)).join(','))); dl(P.name + '_面積建具.csv', new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv' })); }; }

  // ---- リフォーム前・後の比較 ---- P はいま描いている方、P.reno.other がもう片方
  const RK = ['floors', 'roof', 'look', 'ceil', 'floorH', 'base'], take = q => Object.fromEntries(RK.map(a => [a, JSON.parse(JSON.stringify(q[a]))]));
  const pairAB = () => { const o = Object.assign({}, P, P.reno.other); return P.reno.now === 'after' ? [o, P] : [P, o]; };
  const cm = { mode: 'side', memo: !matchMedia('(max-width:760px)').matches, hot: 0, x: 0, y: 0, s: 0, X: null, at: {} };
  function startReno() { settle(); P.reno = { now: 'after', other: take(P) }; P.reno.other.floors.forEach(f => { f.notes = []; f.pens = []; }); cm.s = 0; // 工事メモは「後」の図面にだけ残す
    commit(); toast('今の図面を「リフォーム前」として残しました'); }
  // 描く側を切り替える。取り消しの1手には数えない
  function swapSide(to) { settle(); if (!P.reno || P.reno.now === to) return; const o = take(P); Object.assign(P, P.reno.other); P.reno = { now: to, other: o }; loadUnder(); k = Math.min(k, P.floors.length - 1); sel = null; grp = []; poly = []; hover = null; snap0 = JSON.stringify(P); saveSoon(); refresh(); if (tool === 'roof') palette(); }
  const cmpBox = X => { const b = [1e9, 1e9, -1e9, -1e9], add = q => { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]); }; for (const f of [X.A.floors[X.k], X.B.floors[X.k]]) f.rooms.forEach(r => add(C.bbox(r.p))); [...X.notes, ...X.notesA].forEach(o => { const q = C.noteBox(o); add([q.x0, q.y0, q.x1, q.y1]); if (o.tx != null) add([o.tx, o.ty, o.tx, o.ty]); }); X.list.filter(c => c.g !== '部屋').forEach(c => { add([c.x - 300, c.y - 300, c.x + 300, c.y + 300]); if (c.ax != null) add([c.ax - 300, c.ay - 300, c.ax + 300, c.ay + 300]); }); return b[0] > b[2] ? [0, 0, 9100, 7280] : b; };
  const LEG = `<span class="lg">${['del', 'add', 'chg'].map(q => `<span><i style="background:${RENO.COL[q]}"></i>${RENO.NAME[q]}</span>`).join('')}</span>`;
  function cmpUi() {
    const el = $('#cmp'), sc = el.querySelector('.cl') ? el.querySelector('.cl').scrollTop : 0;
    if (!P.reno) { el.innerHTML = '<div class="c0"><h3>リフォーム前と後を比べる</h3><p>① 先に「平面図」で、今の家（リフォーム前）を描きます。</p><p>② 下のボタンで、その図面を「リフォーム前」として残します。</p><p>③ 続けて図面を描き替えると、それが「リフォーム後」になり、変わった所が色と番号で出ます。</p><div class="row"><button class="pri" data-c="start">今の図面を「リフォーム前」にする</button></div></div>'; return; }
    const [A, B] = pairAB(), nf = Math.max(A.floors.length, B.floors.length), all = Array.from({ length: nf }, (_, i) => RENO.diff(A, B, i)); cm.f = Math.min(cm.f == null ? k : cm.f, nf - 1); const X = cm.X = all[cm.f], sa = C.summary(A), sb = C.summary(B), ts = s => `${s.total.toFixed(2)}㎡（${(s.total / 3.305785).toFixed(1)}坪）`, wide = small.matches ? 0 : 1;
    if (wide && cm.mode === 'list') cm.mode = 'side'; const btn = (a, v, n, c) => `<button data-${a}="${v}" class="${c ? 'on' : ''}">${n}</button>`;
    el.innerHTML = `<div class="cb"><span class="seg">${btn('m', 'side', '並べる', cm.mode === 'side')}${btn('m', 'over', '重ねる', cm.mode === 'over')}${btn('m', 'list', '一覧', cm.mode === 'list')}</span><span class="seg">${all.map((q, i) => btn('k', i, `${i + 1}階（${q.list.length}）`, i === cm.f)).join('')}</span>${LEG}${X.notes.length + X.notesA.length ? `<button data-c="memo" class="${cm.memo ? 'on' : ''}">工事メモ</button>` : ''}<button data-c="fit">全体</button><button data-c="edit">リフォーム後を描く</button></div>
<div class="cw ${cm.mode}">${cm.mode === 'side' ? `<figure><figcaption class="fa">リフォーム前<small>${ts(sa)}</small></figcaption><div class="cv"><canvas data-s="a"></canvas></div></figure>` : ''}<figure><figcaption class="fb">${cm.mode === 'over' ? '前と後を重ねた図' : 'リフォーム後'}<small>${ts(sb)}</small></figcaption><div class="cv"><canvas data-s="${cm.mode === 'over' ? 'ab' : 'b'}"></canvas></div></figure>
<div class="cl"><div class="stat"><span>延床面積</span>${sa.total.toFixed(2)} → ${sb.total.toFixed(2)}㎡</div><div class="stat"><span>この階の壁</span>なくす ${X.gone.toFixed(1)}m／新しく ${X.born.toFixed(1)}m</div>${X.list.length ? ['部屋', '壁', '建具', '部品'].map(g => { const a = X.list.filter(c => c.g === g); return a.length ? `<h4>${g}（${a.length}）</h4>` + a.map(c => `<button class="ci ${cm.hot === c.no ? 'on' : ''}" data-no="${c.no}"><i style="background:${RENO.COL[c.s]}">${c.no}</i><span><em style="color:${RENO.COL[c.s]}">${RENO.NAME[c.s]}</em> ${esc(c.text)}</span></button>`).join('') : ''; }).join('') : '<p class="note">この階には、まだ違いがありません。「リフォーム後を描く」で図面を描き替えてください。</p>'}${X.notes.length ? `<h4>工事メモ（${X.notes.length}）</h4>` + X.notes.map((o, i) => `<button class="ci" data-nt="${i}"><span><em style="color:${C.NOTES[o.kind].c}">${C.NOTES[o.kind].n}</em> ${esc(o.s)}</span></button>`).join('') : ''}<div class="row"><button data-c="again">今の「後」を「前」にし直す</button><button class="del" data-c="stop">比較をやめる</button></div></div></div>`;
    if (el.querySelector('.cl')) el.querySelector('.cl').scrollTop = sc; el.querySelectorAll('canvas').forEach(c => cmpRO.observe(c)); cmpDraw();
  }
  let rafC = 0; const cmpRO = new ResizeObserver(() => cmpDraw()); function cmpDraw() { if (!rafC) rafC = requestAnimationFrame(() => { rafC = 0; if (view !== 'cmp' || !P.reno || !cm.X) return; const q = dpr(); $('#cmp').querySelectorAll('canvas').forEach(c => { const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; if (c.width !== Math.round(w * q) || c.height !== Math.round(h * q)) { c.width = Math.round(w * q); c.height = Math.round(h * q); }
    if (!cm.s) { const b = cmpBox(cm.X); cm.s = Math.min((w - 36) / (b[2] - b[0]), (h - 36) / (b[3] - b[1]), .25); cm.x = (b[0] + b[2]) / 2; cm.y = (b[1] + b[3]) / 2; }
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.setTransform(q, 0, 0, q, 0, 0); cm.at[c.dataset.s] = RENO.draw(PL.canvas(x, cm.s, w / 2 - cm.x * cm.s, h / 2 - cm.y * cm.s, 1, 9), cm.X, c.dataset.s, cm.hot, [cm.x - w / cm.s, cm.y - h / cm.s, cm.x + w / cm.s, cm.y + h / cm.s], cm.memo ? 9 : 0); }); }); }
  const cmpHot = n => { cm.hot = cm.hot === n ? 0 : n; cmpUi(); const b = $('#cmp .ci.on'); if (b) b.scrollIntoView({ block: 'nearest' }); };
  $('#cmp').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset; if (s.m) { cm.mode = s.m; cm.s = 0; return cmpUi(); } if (s.k) { cm.f = +s.k; cm.hot = 0; cm.s = 0; return cmpUi(); }
    if (s.no) { const c = cm.X.list[+s.no - 1]; if (cm.mode === 'list') { cm.mode = 'side'; cm.hot = 0; cm.s = 0; } else if (cm.hot !== +s.no && cm.s > 0) { cm.x = c.x; cm.y = c.y; } return cmpHot(+s.no); }
    if (s.nt) { const o = cm.X.notes[+s.nt]; cm.memo = true; if (cm.mode === 'list') { cm.mode = 'side'; } cm.hot = 0; if (cm.s > 0) { cm.x = (o.x + (o.tx == null ? o.x : o.tx)) / 2; cm.y = (o.y + (o.ty == null ? o.y : o.ty)) / 2; } return cmpUi(); } if (s.c === 'memo') { cm.memo = !cm.memo; return cmpUi(); }
    if (s.c === 'start') startReno(); if (s.c === 'fit') { cm.s = 0; cmpDraw(); } if (s.c === 'edit') { swapSide('after'); k = Math.min(cm.f, P.floors.length - 1); setView('plan'); refresh(); fit(); }
    if (s.c === 'again') sure('今の「リフォーム後」を「リフォーム前」として残し直しますか？', 'し直す', () => { swapSide('after'); startReno(); }); if (s.c === 'stop') sure('比較をやめますか？「リフォーム後」の図面だけが残ります（「戻す」で元に戻せます）。', 'やめる', () => { swapSide('after'); P.reno = null; commit(); });
  });
  const pc = new Map(); let pd = 0, pm = 0;
  $('#cmp').addEventListener('pointerdown', e => { if (e.target.tagName !== 'CANVAS') return; try { e.target.setPointerCapture(e.pointerId); } catch (_) { } pc.set(e.pointerId, [e.clientX, e.clientY]); pd = 0; if (pc.size === 1) pm = 0; });
  $('#cmp').addEventListener('pointermove', e => { const o = pc.get(e.pointerId); if (!o) return; const n = pc.size, dx = e.clientX - o[0], dy = e.clientY - o[1]; pm += Math.abs(dx) + Math.abs(dy); pc.set(e.pointerId, [e.clientX, e.clientY]); cm.x -= dx / cm.s / n; cm.y -= dy / cm.s / n; if (n === 2) { const a = [...pc.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pd) cm.s = Math.max(.01, Math.min(.5, cm.s * d / pd)); pd = d; } cmpDraw(); });
  for (const t of ['pointerup', 'pointercancel']) $('#cmp').addEventListener(t, e => { const had = pc.delete(e.pointerId); pd = 0; if (!had || pm > 6 || t !== 'pointerup') return; const c = e.target, r = c.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / cm.s + cm.x, y = (e.clientY - r.top - r.height / 2) / cm.s + cm.y, h = (cm.at[c.dataset.s] || []).find(q => Math.hypot(q.x - x, q.y - y) < 14 / cm.s); if (h) cmpHot(h.no); });
  $('#cmp').addEventListener('wheel', e => { if (e.target.tagName !== 'CANVAS') return; e.preventDefault(); const r = e.target.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, s = Math.max(.01, Math.min(.5, cm.s * Math.exp(-e.deltaY * .0014))); cm.x += x / cm.s - x / s; cm.y += y / cm.s - y / s; cm.s = s; cmpDraw(); }, { passive: false });

  // ---- ダイアログ ----
  const dlg = $('#dlg'); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  function show(h, f) { dlg.onclose = null; dlg.className = ''; dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); dlg.querySelectorAll('[data-x]').forEach(b => b.onclick = () => dlg.close()); f && f(dlg); }
  function ask(t, v, f) { show(`<h3>${esc(t)}</h3><form><input type="text" style="width:100%" value="${esc(v)}"><div class="row"><button type="button" data-x>やめる</button><button class="pri">決定</button></div></form>`, d => { const i = d.querySelector('input'); i.select(); d.querySelector('form').onsubmit = e => { e.preventDefault(); dlg.close(); f(i.value.trim()); }; }); }
  function sure(t, y, f) { show(`<h3>${esc(t)}</h3><div class="row"><button data-x>やめる</button><button class="del" id="y">${y}</button></div>`, () => $('#y').onclick = () => { dlg.close(); f(); }); }
  $('#title').onclick = () => confDlg();
  function confDlg() {
    show(`<h3>図面の設定</h3><label class="f"><span>名前</span><input type="text" id="cN" value="${esc(P.name)}"></label>
<label class="f"><span>基準寸法</span><select id="cM">${[910, 909, 955, 985, 1000].map(m => `<option ${m === P.module ? 'selected' : ''} value="${m}">${m}${{ 910: '（尺モジュール）', 909: '（3尺ちょうど）', 1000: '（メーターモジュール）', 955: '（京間）', 985: '（関西間）' }[m]}</option>`).join('')}</select></label>
<label class="f"><span>天井の高さ</span><input type="number" id="cC" value="${P.ceil}" step="50"><em>mm</em></label><label class="f"><span>階の高さ</span><input type="number" id="cF" value="${P.floorH}" step="50"><em>mm（床から上の階の床）</em></label><label class="f"><span>床の高さ</span><input type="number" id="cB" value="${P.base}" step="50"><em>mm（地面から1階の床）</em></label>
<label class="f"><span>北の向き</span><input type="number" id="cR" value="${P.north}" step="5"><em>度（0＝図面の上、右回り）</em></label><label class="f"><span>敷地面積</span><input type="number" id="cA" value="${P.site || ''}" step="0.01"><em>㎡（建ぺい率の計算用）</em></label>
<h4>下図（なぞる元の図面・写真）</h4><div class="row"><button id="uL">${U() ? '下図の設定' : '図面を取り込む（写真・PDF・CAD）'}</button></div>
<div class="row"><button data-x>やめる</button><button class="pri" id="cOk">決定</button></div>`, () => {
      const n = (i, a, b, d) => { const v = parseFloat($(i).value); return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
      const apply = () => {
        P.name = $('#cN').value.trim() || P.name; const m = +$('#cM').value; if (m !== P.module) { const r = m / P.module; P.floors.concat(P.reno ? P.reno.other.floors : []).forEach(f => { f.rooms.forEach(q => q.p = q.p.map(a => [r1(a[0] * r), r1(a[1] * r)])); f.opens.forEach(q => { q.x = r1(q.x * r); q.y = r1(q.y * r); if (q.type === 'nuki') q.w *= r; }); f.items.forEach(q => { q.x = r1(q.x * r); q.y = r1(q.y * r); if (LIST[q.type].stair) { q.w = Math.round(q.w * r); q.d = Math.round(q.d * r); } }); f.walls.concat(f.dims).forEach(q => ['x1', 'y1', 'x2', 'y2'].forEach(a => q[a] = r1(q[a] * r))); f.texts.concat(f.notes).forEach(q => { q.x *= r; q.y *= r; if (q.tx != null) { q.tx *= r; q.ty *= r; } }); f.pens.forEach(q => q.p = q.p.map(a => [a[0] * r, a[1] * r])); }); P.module = m; }
        P.ceil = n('#cC', 1000, 6000, P.ceil); P.floorH = Math.max(P.ceil + 200, n('#cF', 2000, 6000, P.floorH)); P.base = n('#cB', 200, 1500, P.base); P.north = ((n('#cR', -360, 720, 0) % 360) + 360) % 360; P.site = n('#cA', 0, 1e6, 0);
      };
      $('#cOk').onclick = () => { apply(); dlg.close(); commit(); };
      $('#uL').onclick = () => { apply(); dlg.close(); commit(); setView('plan'); U() ? underDlg() : pickDraw(); };
    });
  }
  const pickFile = (acc, f) => { const i = $('#file'); i.accept = acc; i.value = ''; i.onchange = () => i.files[0] && f(i.files[0]); i.click(); };
  // ---- 工事内容の書き込み ----
  let noteM = 'memo', noteK = 'chg', penC = '#d92d20', penW = 50;
  const kinds = v => Object.entries(C.NOTES).map(([a, d]) => `<button type="button" data-kind="${a}" style="${a === v ? `background:${d.c};color:#fff` : `color:${d.c}`};border-color:${d.c}">${d.n}</button>`).join('');
  const PHR = { del: ['間仕切り壁', '床', '天井', '造作家具', '設備', '建具'], add: ['間仕切り壁', '造作棚', 'コンセント', '照明', '手すり', '断熱材'], chg: ['クロス張り替え', '床張り替え', '内窓を付ける', '便器交換', '洗面台交換', 'キッチン交換', 'ユニットバス交換', '引き戸に替える'], fix: ['床の補強', '雨漏り補修', '建て付け調整', '塗り直し', 'ひび割れ補修'], memo: ['現場で寸法を確認', 'お客様に確認', '既存のまま'] };
  function noteDlg(n, f) {
    let kd = n.kind; show('<h3>工事の内容</h3><form><div class="kd" id="nk"></div><textarea id="ns" placeholder="例：床を張り替える（合板12mm＋フロア）"></textarea><div class="kd" id="np"></div><div class="row"><button type="button" data-x>やめる</button><button class="pri">決定</button></div></form>', d => {
      const t = $('#ns'), re = () => { $('#nk').innerHTML = kinds(kd); $('#np').innerHTML = PHR[kd].map(s => `<button type="button" class="ph1">${s}</button>`).join(''); }; t.value = n.s; re(); t.focus();
      $('#nk').onclick = e => { if (e.target.dataset.kind) { kd = e.target.dataset.kind; re(); } }; $('#np').onclick = e => { if (e.target.className === 'ph1') { t.value = (t.value ? t.value.replace(/\n?$/, '\n') : '') + e.target.textContent; t.focus(); } };
      t.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); d.querySelector('form').requestSubmit(); } };
      d.querySelector('form').onsubmit = e => { e.preventDefault(); const s = t.value.trim().slice(0, 500); dlg.close(); if (s) f({ s, kind: kd }); };
    });
  }
  function editNote() { const o = cur(); if (o) noteDlg(o, n => { o.s = n.s; o.kind = n.kind; commit(); }); }

  // ---- 図面の取り込み ----
  const ACC = 'image/*,.pdf,.dxf,.jww,.dwg,.jwc,.sfc,.p21', busy = s => show(`<h3>${s}</h3><p class="note">大きい図面では少し時間がかかります。</p>`), stop = s => show(`<h3>取り込めませんでした</h3><p>${s}</p><div class="row"><button data-x>閉じる</button></div>`);
  const pickDraw = () => pickFile(ACC, importFile), hasAI = () => !!window.claude; let imp = null; // hasAI＝AIが動くページ（claude.ai）で開いている
  async function importFile(f) {
    settle(); const ext = (f.name.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase(); if (f.size > 8e7) return stop('ファイルが大きすぎます（80MBまで）。');
    if (['dwg', 'jwc', 'sfc', 'p21', 'sxf'].includes(ext)) return stop(ext.toUpperCase() + '形式は直接読めません。元のCADで「DXF」か「JWW」で保存し直すか、PDFにしてから取り込んでください。');
    busy('図面を読み取っています…'); await new Promise(q => setTimeout(q, 40));
    try {
      const buf = await f.arrayBuffer(), h = new TextDecoder('latin1').decode(buf.slice(0, 1024)); let s;
      if (h.includes('%PDF-')) { const d = await IMPORT.pdf(buf); s = { kind: 'pdf', doc: d, list: Array.from({ length: d.pages }, (_, i) => (i + 1) + 'ページ'), at: 0, cur: await d.page(1) }; }
      else if (h.startsWith('JwwData.') || ext === 'dxf') { const a = h.startsWith('JwwData.') ? IMPORT.jww(buf) : IMPORT.dxf(buf); s = { kind: 'cad', all: a, list: a.map(q => q.name), at: 0, cur: a[0].cad }; }
      else s = { kind: 'photo', cur: await IMPORT.image(f) };
      imp = Object.assign(s, { name: f.name, fl: k }); impReset(); impDlg();
    } catch (e) { const m = e && e.message; stop(m === 'net' ? 'PDFを読む部品を受け取れませんでした。インターネットにつないで、もう一度お試しください。' : e && e.name === 'PasswordException' ? 'パスワード付きのPDFは読めません。' : m === 'empty' ? '図面の線が見つかりませんでした。' : m === 'binary' ? 'このDXFは読めない形式です。「テキスト（ASCII）形式のDXF」で保存し直してください。' : m === 'image' ? 'この写真は読めませんでした。JPEGかPNGにしてからお試しください。' : 'ファイルの中身を読めませんでした。こわれているか、対応していない形式です。'); }
  }
  const impSize = () => imp.cur.cad ? [imp.cur.w, imp.cur.h] : [imp.cur.c.width, imp.cur.c.height];
  function impReset() { const [w, h] = impSize(), m = imp.cur.cad ? 0 : .02; imp.win = null; imp.quad = false; imp.p = [[w * m, h * m], [w * (1 - m), h * m], [w * (1 - m), h * (1 - m)], [w * m, h * (1 - m)]]; imp.den = imp.cur.den || 0; imp.path = null; imp.thumb = null; }
  const impBox = () => { const X = imp.p.map(q => q[0]), Y = imp.p.map(q => q[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
  function turn() { // 右へ90°回す
    const c = imp.cur, h = impSize()[1]; if (c.cad) { const l = []; for (let i = 0; i < c.l.length; i += 2) l.push(h - c.l[i + 1], c.l[i]); imp.cur = { cad: 1, w: c.h, h: c.w, l, t: c.t.map(q => [h - q[1], q[0], q[2], q[3] + Math.PI / 2, q[4]]) }; }
    else { const o = document.createElement('canvas'), x = (o.width = c.c.height, o.height = c.c.width, o.getContext('2d')); x.translate(o.width, 0); x.rotate(Math.PI / 2); x.drawImage(c.c, 0, 0); imp.cur = Object.assign({}, c, { c: o, t: c.t.map(q => [h - q[1], q[0], q[2], q[3] + Math.PI / 2, q[4]]) }); } const d = imp.den; impReset(); imp.den = d;
  }
  function impDlg() {
    const I = imp, cad = I.cur.cad, sel2 = (id, l, o) => `<label class="f"><span>${l}</span><select id="${id}">${o}</select></label>`, op = (v, n, on) => `<option value="${v}" ${on ? 'selected' : ''}>${n}</option>`;
    show(`<h3>取り込む範囲を選ぶ</h3><p class="note" style="margin-top:0">${I.quad ? '図面の四隅に丸を合わせてください。ゆがみを直して、まっすぐな図面にします。' : '使う平面図を、ドラッグで囲んでください（丸をつかむと直せます）。'}</p><div class="iv"><canvas id="iv"></canvas></div>
${I.list && I.list.length > 1 ? sel2('iL', cad ? '図面' : 'ページ', I.list.map((n, i) => op(i, n, i === I.at)).join('')) : ''}${I.kind === 'pdf' ? sel2('iS', '縮尺', op(0, 'わからない（2点の長さで合わせる）', !I.den) + [20, 30, 40, 50, 60, 75, 80, 100, 125, 150, 200, 250, 300, 500].map(v => op(v, '1/' + v, v === I.den)).join('')) : ''}${sel2('iF', '取り込む階', [0, 1, 2].filter(i => i <= P.floors.length).map(i => op(i, (i + 1) + '階', i === I.fl)).join(''))}
<div class="row"><button id="iZ">${I.win ? '全体を表示' : '囲んだ所を大きく表示'}</button><button id="iR">90°回す</button>${cad ? '' : `<button id="iQ">${I.quad ? 'ゆがみ直しをやめる' : '写真のゆがみを直す'}</button>`}</div><div class="row"><button data-x>やめる</button><button ${cad ? 'class="pri"' : ''} id="iOk">${cad ? 'この範囲を取り込む' : '下図として取り込むだけ'}</button>${cad ? '' : `<button class="pri" id="iA">${hasAI() ? 'AIで読んで描き直す' : '自動で間取りを描く'}</button>`}</div><p class="note">${cad ? '図面はこの端末の中で読み取ります。どこにも送りません。' : !hasAI() ? '「自動で間取りを描く」は、太い線の壁・寸法の数字・部屋名を読んで、編集できる図面にします。図面はこの端末の中で読み取り、どこにも送りません（文字を読む部品を受け取るため、インターネットが必要です）。1つの階だけを、寸法の数字も入るように囲んでください。' : '「AIで読んで描き直す」は、囲んだ範囲の画像をAI（Claude）に送り、部屋・寸法・建具を編集できる図面にします。お客さまのお名前や住所が入らないように囲んでください。斜めに撮った写真は、先に「写真のゆがみを直す」で四隅を合わせると正確です。「下図として取り込むだけ」なら、どこにも送りません。'}</p>`, d => {
      if ($('#iA')) $('#iA').onclick = () => impAi();
      d.classList.add('wide'); d.onclose = () => { d.classList.remove('wide'); if (imp === I) imp = null; }; impPaint(); impHands($('#iv'));
      if ($('#iL')) $('#iL').onchange = async e => { I.at = +e.target.value; if (I.kind === 'cad') I.cur = I.all[I.at].cad; else { $('#iOk').disabled = true; try { I.cur = await I.doc.page(I.at + 1); } catch (_) { return stop('このページを読めませんでした。'); } } if (imp !== I) return; const f = I.fl; impReset(); I.fl = f; impDlg(); };
      if ($('#iS')) $('#iS').onchange = e => I.den = +e.target.value; $('#iF').onchange = e => I.fl = +e.target.value; $('#iR').onclick = () => { turn(); impDlg(); }; if ($('#iQ')) $('#iQ').onclick = () => { I.quad = !I.quad; if (!I.quad) { const b = impBox(); I.p = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]; } impDlg(); };
      $('#iZ').onclick = () => { if (I.win) I.win = null; else { const b = impBox(), m = Math.max(b[2] - b[0], b[3] - b[1]) * .06; I.win = [b[0] - m, b[1] - m, b[2] + m, b[3] + m]; } impDlg(); }; $('#iOk').onclick = () => impDone();
    });
  }
  function impPaint() {
    const c = $('#iv'); if (!c || !imp) return; const [W0, H0] = impSize(), w = imp.win || [0, 0, W0, H0], mw = Math.min(950, dlg.clientWidth - 30), mh = innerHeight * (small.matches ? .4 : .56), s = Math.min(mw / (w[2] - w[0]), mh / (w[3] - w[1])), cw = (w[2] - w[0]) * s, ch = (w[3] - w[1]) * s, q = dpr(); imp.s = s; imp.o = [w[0], w[1]];
    if (c.width !== Math.round(cw * q) || c.height !== Math.round(ch * q)) { c.width = Math.round(cw * q); c.height = Math.round(ch * q); } c.style.width = cw + 'px'; c.style.height = ch + 'px';
    const key = [s, w, q].join(); if (!imp.thumb || imp.thumb.key !== key) { const t = document.createElement('canvas'); t.width = c.width; t.height = c.height; const x = t.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); x.scale(q, q); if (imp.cur.cad && !imp.path) { const p = imp.path = new Path2D(), l = imp.cur.l; for (let i = 0; i < l.length; i += 4) { p.moveTo(l[i], l[i + 1]); p.lineTo(l[i + 2], l[i + 3]); } } paintArt(x, imp.cur.cad ? { a: imp.cur, path: imp.path } : { a: { w: W0, h: H0 }, img: imp.cur.c }, s, -w[0] * s, -w[1] * s, 1); t.key = key; imp.thumb = t; }
    const x = c.getContext('2d'), p = imp.p.map(a => [(a[0] - w[0]) * s, (a[1] - w[1]) * s]); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(imp.thumb, 0, 0); x.setTransform(q, 0, 0, q, 0, 0);
    x.beginPath(); x.rect(0, 0, cw, ch); p.forEach((a, i) => i ? x.lineTo(...a) : x.moveTo(...a)); x.closePath(); x.fillStyle = 'rgba(30,45,60,.38)'; x.fill('evenodd'); x.beginPath(); p.forEach((a, i) => i ? x.lineTo(...a) : x.moveTo(...a)); x.closePath(); x.strokeStyle = '#e0457b'; x.lineWidth = 2.5; x.stroke();
    for (const a of p) { x.beginPath(); x.arc(a[0], a[1], 8, 0, 6.2832); x.fillStyle = '#fff'; x.fill(); x.stroke(); }
  }
  function impHands(c) {
    let g = null; const at = e => { const r = c.getBoundingClientRect(), [w, h] = impSize(); return [Math.max(0, Math.min(w, (e.clientX - r.left) * (imp.win ? imp.win[2] - imp.win[0] : w) / r.width + imp.o[0])), Math.max(0, Math.min(h, (e.clientY - r.top) * (imp.win ? imp.win[3] - imp.win[1] : h) / r.height + imp.o[1]))]; };
    const rect = (a, b) => imp.p = [[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])], [Math.min(a[0], b[0]), Math.max(a[1], b[1])]];
    c.onpointerdown = e => { const q = at(e); let i = -1, bd = (e.pointerType === 'touch' ? 30 : 18) / imp.s; imp.p.forEach((a, j) => { const d = Math.hypot(a[0] - q[0], a[1] - q[1]); if (d < bd) { bd = d; i = j; } }); if (imp.quad && i < 0) return; try { c.setPointerCapture(e.pointerId); } catch (_) { } g = imp.quad ? { i } : i >= 0 ? { a: imp.p[(i + 2) % 4].slice() } : { a: q, p0: imp.p, sx: e.clientX, sy: e.clientY }; };
    c.onpointermove = e => { if (!g) return; const q = at(e); if (g.i != null) imp.p[g.i] = q; else if (!g.p0 || Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 6) rect(g.a, q); impPaint(); };
    c.onpointerup = c.onpointercancel = () => { if (g && g.p0) { const b = impBox(); if ((b[2] - b[0]) * imp.s < 14 || (b[3] - b[1]) * imp.s < 14) imp.p = g.p0; } g = null; impPaint(); };
  }
  // 囲んだ範囲をAIに読ませて描き直す（redraw.js）
  function impAi() {
    const I = imp, b = impBox(); if ((b[2] - b[0]) * I.s < 40 || (b[3] - b[1]) * I.s < 40) return toast('平面図の所を囲んでください'); let a, c, mm = 0;
    try { if (I.quad) { c = IMPORT.warp(I.cur.c, I.p, 0); a = { src: c.toDataURL('image/jpeg', .86), w: c.width, h: c.height, t: [] }; } else { a = IMPORT.cropImage(I.cur, b); c = document.createElement('canvas'); c.width = a.w; c.height = a.h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, a.w, a.h); x.drawImage(I.cur.c, b[0], b[1], b[2] - b[0], b[3] - b[1], 0, 0, a.w, a.h); if (I.cur.mm && I.den) mm = (b[2] - b[0]) * I.cur.mm * I.den / a.w; } } catch (e) { return stop('この範囲は読み取れませんでした。'); }
    REDRAW.start(c, a, I.fl, mm, () => { imp = I; impDlg(); }, () => { imp = I; impDone(); });
  }
  async function impDone() {
    const I = imp, b = impBox(); if ((b[2] - b[0]) * I.s < 10 || (b[3] - b[1]) * I.s < 10) return toast('範囲を囲んでください'); imp = null; busy('取り込んでいます…'); await new Promise(q => setTimeout(q, 40));
    let a, w = 0; try { if (I.cur.cad) { a = IMPORT.cropCad(I.cur, b); w = b[2] - b[0]; if (!a.l.length) return stop('囲んだ中に線がありません。'); } else if (I.quad) { const c = IMPORT.warp(I.cur.c, I.p, 0); a = { src: c.toDataURL('image/jpeg', .86), w: c.width, h: c.height, t: [] }; } else { a = IMPORT.cropImage(I.cur, b); if (I.cur.mm && I.den) w = (b[2] - b[0]) * I.cur.mm * I.den; } } catch (e) { return stop('この範囲は取り込めませんでした。'); }
    const id = C.uid(); try { await db.set('img:' + id, a); art.set(id, await shape(a)); } catch (e) { return stop('端末の空きが足りず、図面を保存できませんでした。'); }
    dlg.close(); setView('plan'); while (P.floors.length <= I.fl) P.floors.push(C.newFloor()); k = I.fl; F().under = { id, x: 0, y: 0, w: w || 12000, op: .6 }; setTool(w ? 'pickr' : 'select'); if (!w) calib = { pts: [] }; commit(); showUnder();
    if (w) toast((a.t.some(t => IMPORT.word(t[4])) ? '実際の大きさで取り込みました。「自動で拾う」で部屋にできます' : '実際の大きさで取り込みました。部屋の中をクリックすると部屋になります'));
  }
  function showUnder() { const r = cv.getBoundingClientRect(), u = U(); if (!u || !uArt()) return; const L = leftW(), t = small.matches ? 50 : 20; cam.s = Math.max(.012, Math.min(.6, Math.min((r.width - L - 30) / u.w, (r.height - t - 30) / uH()))); cam.x = (r.width + L) / 2 - (u.x + u.w / 2) * cam.s; cam.y = (r.height + t) / 2 - (u.y + uH() / 2) * cam.s; auto = null; draw(); }
  // 部屋がなく、取り込んだ元の図面だけが見えているときの案内
  let ubarX = ''; function ubar() {
    const b = $('#ubar'), u = U(), A = uArt(), on = view === 'plan' && tool === 'select' && u && A && !u.hide && !F().rooms.length && !calib && !umove && !talk && ubarX !== u.id; b.hidden = !on; if (!on || b.dataset.id === u.id) return; b.dataset.id = u.id;
    b.innerHTML = `<b>取り込んだ元の図面だけが表示されています</b><div class="row">${A.a.cad || !hasAI() ? (A.a.cad ? '' : '<button class="pri" data-b="ai">自動で間取りを描く</button>') + '<button data-b="one">部屋の中を押して部屋にする</button><button data-b="draw">なぞって描く</button><button data-b="cal">長さを合わせる</button>' : '<button class="pri" data-b="ai">AIで読んで描き直す</button>'}<button class="del" data-b="off">この図面を消す</button><button data-b="x">このまま下図に使う</button></div>`;
    b.onclick = e => { const a = e.target.dataset.b; if (a === 'off') offUnder(); if (a === 'x') { ubarX = U().id; ubar(); } if (a === 'ai') aiUnder(); if (a === 'one') setTool('pickr'); if (a === 'draw') setTool('room'); if (a === 'cal') { calib = { pts: [] }; hintUi(); draw(); } };
  }
  // すでに取り込んである写真を、AIに読ませて描き直す
  function aiUnder() { const u = U(), A = uArt(); if (!u || !A || A.a.cad) return; const c = document.createElement('canvas'); c.width = A.a.w; c.height = A.a.h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(A.img, 0, 0, c.width, c.height); REDRAW.start(c, { src: c.toDataURL('image/jpeg', .86), w: c.width, h: c.height, t: A.a.t || [] }, k, 0, () => { dlg.close(); underDlg(); }, () => { dlg.close(); setTool('pickr'); toast('部屋の中を押すと、壁に囲まれた所が部屋になります'); }); }
  function offUnder() { F().under = null; calib = null; umove = false; if (tool === 'pickr') setTool('select'); commit(); saveNow(); hintUi(); toast('元の図面を消しました（「戻す」で元に戻せます）'); }
  function underDlg() {
    const u = U(); if (!u) return pickDraw();
    show(`<h3>元の図面（${k + 1}階の下図）</h3><label class="f"><span>濃さ</span><input type="range" id="uO" min="0" max="1" step=".05" value="${u.op}"></label><h4>部屋にする</h4><div class="row">${uArt() && !uArt().a.cad ? `<button data-u="ai" class="pri">${hasAI() ? 'AIで読んで描き直す' : '自動で間取りを描く'}</button>` : ''}<button data-u="all">部屋名から自動で拾う</button><button data-u="one">1部屋ずつ拾う</button></div><h4>大きさと位置</h4><div class="row"><button data-u="cal">長さを合わせる</button><button data-u="move">位置を動かす</button><button data-u="see">下図を画面に合わせる</button></div><h4>入れ替え</h4><div class="row"><button data-u="new">別の図面を取り込む</button><button data-u="off" class="del">元の図面を消す</button></div><div class="row"><button data-x>閉じる</button></div>`, d => {
      $('#uO').oninput = e => { u.op = +e.target.value; delete u.hide; draw(); }; d.onclose = () => { d.onclick = null; if (JSON.stringify(P) !== snap0) commit(); };
      d.onclick = e => { const a = e.target.dataset.u; if (!a) return; dlg.close(); if (view !== 'plan') setView('plan'); if (a === 'ai') aiUnder(); if (a === 'all') pickAll(); if (a === 'one') setTool('pickr'); if (a === 'cal') { setTool('select'); calib = { pts: [] }; hintUi(); } if (a === 'move') { setTool('select'); umove = true; hintUi(); } if (a === 'see') showUnder(); if (a === 'new') pickDraw(); if (a === 'off') offUnder(); };
    });
  }
  function doCalib() { const [a, b] = calib.pts, d = Math.hypot(a[0] - b[0], a[1] - b[1]); calib = null; if (d < 50 || !U()) return; ask('この2点の間は何mmですか？', Math.round(d), s => { const v = parseFloat(s.normalize('NFKC').replace(/,/g, '')); if (!(v > 50)) return toast('mmの数字で入れてください'); const r = v / d, u = U(), ux = sn(a[0], P.module), uy = sn(a[1], P.module); u.x = ux - (a[0] - u.x) * r; u.y = uy - (a[1] - u.y) * r; u.w *= r; setTool('pickr'); commit(); showUnder(); toast('下図の大きさを合わせました。部屋の中をクリックすると部屋になります'); }); }
  // 下図の壁に囲まれた四角を、升目や となりの部屋に合わせる
  let mk = null; const mask = () => { const u = U(), v = uArt(); if (!v) return null; const key = u.id + '/' + u.w; if (!mk || mk.key !== key) { mk = IMPORT.mask(v.a, v.img, u); if (mk) mk.key = key; } if (mk) { mk.x = u.x; mk.y = u.y; } return mk; };
  const inkTexts = () => { const u = U(), z = u.w / uArt().a.w; const all = uArt().a.t.map(t => ({ x: u.x + t[0] * z, y: u.y + t[1] * z, jo: IMPORT.jo(t[4]), w: IMPORT.word(t[4]) })); // 広さが別の文字なら、すぐ近くのものを使う
    return all.filter(t => t.w).map(t => { if (!t.jo) { const n = all.filter(q => q.jo && !q.w && Math.hypot(q.x - t.x, q.y - t.y) < 1300).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0]; if (n) t.jo = n.jo; } return t; }); };
  function fitRect(r, rooms) { return r.map((v, i) => { const ax = i % 2, near = rooms.flatMap(q => q.p.map(a => a[ax])).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]; if (near != null && Math.abs(near - v) < 120) return near; const s = sn(v, P.module / 4); return Math.abs(s - v) <= 60 ? s : Math.round(v / 10) * 10; }); }
  function align(r) { // 最初の部屋の角が升目に乗るように、下図のほうを少しずらす
    if (P.floors.some(f => f.rooms.length)) return r; const dx = sn(r[0], P.module) - r[0], dy = sn(r[1], P.module) - r[1]; U().x += dx; U().y += dy; return [r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy];
  }
  const mkRoom = (r, w) => ({ id: C.uid(), type: w.type, name: w.name, p: C.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]) });
  function pickOne(x, y) {
    if (!U() || !uArt()) return toast('先に図面を取り込んでください'); const m = mask(); if (!m) return toast('下図が大きすぎて読み取れません。「長さを合わせる」で大きさを直してください'); let r = IMPORT.room(m, x, y); if (!r) return toast('壁に囲まれた所が見つかりません。「部屋」でなぞってください');
    const t = inkTexts().filter(q => q.x > r[0] && q.x < r[2] && q.y > r[1] && q.y < r[3]).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0], w = t ? t.w : { type: pick.room, name: C.ROOMS[pick.room].n }; r = fitRect(align(r), F().rooms); if (r[2] - r[0] < 300 || r[3] - r[1] < 300) return;
    const o = mkRoom(r, w); F().rooms.push(o); commit(); toast(`「${o.name}」にしました。種類を変えるときは「選択」でクリック`);
  }
  async function pickAll() {
    if (!U() || !uArt()) return toast('先に図面を取り込んでください'); const ts = inkTexts(); if (!ts.length) { setTool('pickr'); return toast('部屋名の文字が読み取れない図面です。部屋の中を1つずつクリックしてください'); } const m = mask(); if (!m) return toast('下図が大きすぎて読み取れません');
    const ar = r => (r[2] - r[0]) * (r[3] - r[1]), cut = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); let got = [], miss = 0;
    for (const t of ts) { const r = IMPORT.room(m, t.x, t.y), jo = r && ar(r) / 1.62e6; if (r && !(t.jo && (jo < t.jo * .65 || jo > t.jo * 1.5))) got.push({ r, w: t.w }); else miss++; } got.sort((a, b) => ar(b.r) - ar(a.r)); const old = F().rooms.map(q => C.bbox(q.p)); got = got.filter((g, i) => !got.slice(0, i).some(q => !q.no && cut(q.r, g.r) > .7 * ar(q.r)) && !old.some(b => cut(b, g.r) > .6 * Math.min(ar(g.r), ar(b))) || (g.no = 1, false));
    if (!got.length) { setTool('pickr'); return toast('部屋を見分けられませんでした。部屋の中を1つずつクリックするか、「部屋」でなぞってください'); }
    const x0 = U().x, y0 = U().y; align(got[0].r); const dx = U().x - x0, dy = U().y - y0; for (const g of got) { const r = fitRect([g.r[0] + dx, g.r[1] + dy, g.r[2] + dx, g.r[3] + dy], F().rooms); if (r[2] - r[0] >= 300 && r[3] - r[1] >= 300) F().rooms.push(mkRoom(r, g.w)); }
    setTool('select'); commit(); toast(`${got.length}部屋を拾いました。${miss ? '拾えなかった' + miss + 'か所は「部屋」でなぞってください。' : ''}形を下図と見比べて直してください`);
  }
  $('#stage').addEventListener('dragover', e => e.preventDefault()); $('#stage').addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) importFile(f); });
  addEventListener('paste', e => { if ($('#dlg').open || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(q => /^image|pdf/.test(q.type)); if (f) { e.preventDefault(); importFile(f); } });

  $('#bMenu').onclick = () => menu();
  // ---- アプリにする（ホーム画面・デスクトップに追加） ----
  let instE = null; const alone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, instUi = () => { $('#inst').hidden = ART || alone(); };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); instE = e; }); addEventListener('appinstalled', () => { instE = null; $('#inst').hidden = true; toast('アプリとして追加しました'); }); instUi();
  async function install() {
    if (instE) { const e = instE; instE = null; e.prompt(); try { await e.userChoice; } catch (_) { } return; }
    const u = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(u) || /Macintosh/.test(u) && navigator.maxTouchPoints > 1, li = a => `<ol class="ins">${a.map(s => `<li>${s}</li>`).join('')}</ol>`;
    const how = ios ? li(['画面の<b>共有ボタン</b>（四角から上向きの矢印）を押す', '<b>ホーム画面に追加</b>を選ぶ', '右上の<b>追加</b>を押す']) : /Android/.test(u) ? li(['ブラウザの右上の<b>︙</b>を押す', '<b>ホーム画面に追加</b>か<b>アプリをインストール</b>を選ぶ', '<b>インストール</b>を押す']) : li(['EdgeかChromeでこのページを開く', 'Edgeは右上の<b>…</b>→<b>アプリ</b>、Chromeは右上の<b>︙</b>→<b>キャスト、保存、共有</b>を選ぶ', '<b>インストール</b>を選ぶ']);
    show(`<h3>アプリにする</h3><p>アイコンから開けて、画面いっぱいに使えます。一度開いておけば、電波のない現場でも図面を描けます。</p>${how}<p class="note">図面は、アプリを入れた端末の中に保存されます。ほかの端末へ移すときは「ファイルに保存」を使ってください。AIへの相談とPDFの初回の取り込みには、インターネットが必要です。</p><div class="row"><button data-x>閉じる</button></div>`);
  }
  $('#inst').onclick = install;
  async function menu() {
    settle();
    if (saveT) await saveNow(); let a = []; try { a = (await Promise.all((await db.keys()).filter(q => String(q).startsWith('p:')).map(q => db.get(q)))).sort((x, y) => (y.at || 0) - (x.at || 0)); } catch (e) { }
    show(`<h3>図面</h3><div class="grid2"><button data-n="new">新しく描く</button><button data-n="dup">この図面を複製</button><button data-n="under">写真・PDF・CADを取り込む</button><button data-n="exp">ファイルに保存</button><button data-n="imp">ファイルを開く</button><button data-n="dxf">DXFで書き出す（Jw_cad等）</button><button data-n="png">平面図を画像で保存</button>${ART || alone() ? '' : '<button data-n="inst">アプリにする</button>'}</div>
<h4>この端末にある図面</h4><div class="list">${a.map(p => `<div><button class="o" data-o="${p.id}">${esc(p.name)}${p.id === P.id ? '（表示中）' : ''}<small>${p.at ? new Date(p.at).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</small></button><button class="del" data-d="${p.id}" aria-label="削除">削除</button></div>`).join('')}</div><p class="note">図面はこの端末の中だけに保存されます。大事な図面は「ファイルに保存」で控えを取ってください。</p><div class="row"><button data-x>閉じる</button></div>`, d => d.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return; const n = b.dataset.n, o = b.dataset.o, x = b.dataset.d;
      if (o) { const p = a.find(q => q.id === o); dlg.close(); load(fix(p)); } if (x) { const p = a.find(q => q.id === x); return sure('「' + p.name + '」を削除しますか？元に戻せません。', '削除する', async () => { await db.del('p:' + x); await db.del('chat:' + x).catch(() => { }); for (const q of uIds(fix(p)).flatMap(vIds)) await db.del('img:' + q).catch(() => { }); if (x === P.id) { load(C.newProject()); await saveNow(); } menu(); }); }
      if (!n) return; dlg.close(); if (n === 'inst') return install(); setView('plan');
      if (n === 'under') return pickDraw();
      if (n === 'new') { load(C.newProject()); saveNow(); setTool('room'); }
      if (n === 'dup') { const p = JSON.parse(JSON.stringify(P)); p.id = C.uid(); p.name += '（写し）'; for (const q of uIds(p)) { const v = await db.get('img:' + q), id = C.uid(); if (v) await db.set('img:' + id, v); allF(p).forEach(f => { if (f.under && f.under.id === q) f.under.id = id; }); } load(p); saveNow(); toast('複製しました'); }
      if (n === 'exp') { const p = JSON.parse(JSON.stringify(P)); p.arts = {}; for (const q of uIds(P)) p.arts[q] = await db.get('img:' + q); dl(P.name + '.madori.json', new Blob([JSON.stringify(p)], { type: 'application/json' })); }
      if (n === 'imp') pickFile('.json,application/json', async f => { try { const raw = JSON.parse(await f.text()), p = fix(raw), arts = Object.assign({}, raw.arts); if (raw.under && raw.underData) arts[raw.under.id] = raw.underData; p.id = C.uid(); for (const q of uIds(p)) { const v = IMPORT.check(Object.prototype.hasOwnProperty.call(arts, q) ? arts[q] : null), id = C.uid(); if (v) await db.set('img:' + id, v); allF(p).forEach(f => { if (f.under && f.under.id === q) { if (v) f.under.id = id; else f.under = null; } }); } load(p); saveNow(); toast('開きました'); } catch (e2) { toast('このアプリの図面ファイルではないようです'); } });
      if (n === 'dxf') dxf(); if (n === 'png') { const e2 = C.extent(P, k); if (!e2) return toast('まだ何も描かれていません'); const c = planImage(k, e2, 1400, .12, 1.3, 1); c.toBlob(q => dl(`${P.name}_${k + 1}階.png`, q)); }
    });
  }
  // 読み込んだデータの形を確かめて、足りない所を補う
  function fix(p) {
    const b = C.newProject(), n = (v, d) => typeof v === 'number' && isFinite(v) ? v : d, col = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d; if (!p || !Array.isArray(p.floors) || !p.floors.length) throw new Error('bad');
    const o = Object.assign(b, { id: String(p.id || b.id), name: String(p.name || b.name).slice(0, 80), at: n(p.at, 0), memo: String(p.memo || '') }); for (const q of ['module', 'snap', 'ceil', 'floorH', 'base', 'north', 'site']) o[q] = n(p[q], b[q]); o.snap = [0, 1, 2, 3, 4, 6].includes(o.snap) ? o.snap : 2; o.grid = n(p.grid, 0) > 0 ? Math.max(10, Math.min(5000, p.grid)) : 0; if (o.module < 300) o.module = 910;
    const r = p.roof || {}, l = p.look || {}; o.roof = { type: ['yose', 'kiri', 'kata', 'riku', 'free'].includes(r.type) ? r.type : 'yose', pitch: n(r.pitch, 4), eave: n(r.eave, 600), kera: n(r.kera, n(r.eave, 600)), gab: Object.fromEntries(Object.keys(r.gab || {}).filter(q => /^\d+[nsew]$/.test(q) && r.gab[q]).map(q => [q, 1])), dir: ['x', 'y', 'n', 's', 'e', 'w'].includes(r.dir) ? r.dir : 'auto', color: col(r.color, b.roof.color) }; for (const q in b.look) o.look[q] = q === 'sty' ? (STYLE.has(l[q]) ? l[q] : '') : q === 'extMat' ? (['siding', 'plain', 'boards', 'tile', 'brick'].includes(l[q]) ? l[q] : 'siding') : col(l[q], b.look[q]);
    const ok = (a, ks) => ks.every(q => typeof a[q] === 'number' && isFinite(a[q])), arr = v => Array.isArray(v) ? v.filter(q => q && typeof q === 'object') : [], cc = q => { for (const c of ['wall', 'color', 'c']) if (q[c] && col(q[c], '') === '') delete q[c]; q.id = String(q.id || C.uid()).replace(/[^\w-]/g, ''); return q; };
    const und = u => u && ok(u, ['x', 'y', 'w', 'op']) && u.w > 0 ? { id: String(u.id).replace(/[^\w-]/g, ''), x: u.x, y: u.y, w: u.w, op: u.op, ...(u.hide ? { hide: 1 } : {}), ...(u.ai ? { ai: 1 } : {}) } : null;
    o.floors = p.floors.slice(0, 3).map(f => ({ rooms: arr(f.rooms).filter(q => Array.isArray(q.p) && q.p.length > 2 && q.p.every(a => Array.isArray(a) && isFinite(a[0]) && isFinite(a[1]))).map(q => { if (!C.ROOMS[q.type]) q.type = 'room'; if (q.floor && !C.FLOORS[q.floor]) delete q.floor; if (!(q.ch >= 1000 && q.ch <= 6000)) delete q.ch; if (q.st != null) { const a = q.st, sg = v => Array.isArray(v) && v.length === 3 && Number.isInteger(v[0]) && v[0] >= 0 && v[0] < q.p.length && v[1] >= 0 && v[1] < v[2] && v[2] <= 1 ? v : undefined; if (a && typeof a === 'object') { q.st = { n: q.p.length }; if (sg(a.s) && a.n === q.p.length) q.st.s = a.s; if (sg(a.e) && a.n === q.p.length) q.st.e = a.e; if (a.k >= 2 && a.k <= 40) q.st.k = Math.round(a.k); } else delete q.st; } if (q.sty != null && !STYLE.has(q.sty)) delete q.sty; if (q.aw != null) { const a = q.aw; if (a && /^[nsew]$/.test(a.s) && col(a.c, '') && Object.prototype.hasOwnProperty.call(STYLE.MATS, a.m)) q.aw = { s: a.s, c: a.c, m: a.m }; else delete q.aw; } q.name = String(q.name || ''); return cc(q); }), opens: arr(f.opens).filter(q => C.OPENS[q.type] && ok(q, ['x', 'y', 'a', 'w', 'h', 'sill'])).map(q => { if (!IK[q.ik]) delete q.ik; if (!IG[q.ig]) delete q.ig; return cc(q); }), items: arr(f.items).filter(q => LIST[q.type] && ok(q, ['x', 'y', 'r', 'w', 'd', 'h'])).map(q => { if (q.st != null && !(q.st >= 2 && q.st <= 40)) delete q.st; return cc(q); }), walls: arr(f.walls).filter(q => ok(q, ['x1', 'y1', 'x2', 'y2'])).map(cc), dims: arr(f.dims).filter(q => ok(q, ['x1', 'y1', 'x2', 'y2'])).map(cc), texts: arr(f.texts).filter(q => ok(q, ['x', 'y'])).map(q => { q.s = String(q.s || ''); return cc(q); }),
      notes: arr(f.notes).filter(q => ok(q, ['x', 'y'])).map(q => { q.s = String(q.s || '').slice(0, 500); if (!C.NOTES[q.kind]) q.kind = 'memo'; if (!ok(q, ['tx', 'ty'])) { delete q.tx; delete q.ty; } q.size = Math.max(60, Math.min(2000, n(q.size, 200))); return cc(q); }), pens: arr(f.pens).filter(q => Array.isArray(q.p) && q.p.length > 1 && q.p.every(a => Array.isArray(a) && isFinite(a[0]) && isFinite(a[1]))).map(q => { q.c = col(q.c, '#d92d20'); q.lw = n(q.lw, 50); return cc(q); }),
      under: und(f.under || p.under) }));
o.under = null; if (o.ceil === 2400 && !o.floors.some(f => f.rooms.length)) o.ceil = 2420;
    o.reno = null; if (p.reno && p.reno.other) { try { o.reno = { now: p.reno.now === 'before' ? 'before' : 'after', other: take(fix(Object.assign({}, p, p.reno.other, { reno: null }))) }; } catch (e) { } } return o;
  }
  // 平面図を画像にする。S=px/mm
  function planImage(f, b, m, S, lw, comp, notes) {
    const c = document.createElement('canvas'), w = b[2] - b[0] + m * 2, h = b[3] - b[1] + m * 2; c.width = Math.round(w * S); c.height = Math.round(h * S); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const g = PL.canvas(x, S, (m - b[0]) * S, (m - b[1]) * S, lw, 0); PL.draw(g, P, f, C.derive(P, f), { notes }); if (comp) PL.compass(g, b[2] + m - 500, b[1] - m + 750, 330, P.north); return c;
  }
  // Shift_JIS にする（Jw_cad は Shift_JIS の DXF を読む）
  function sjis(s) { const m = new Map(), t = new TextDecoder('shift_jis'); for (let a = 0x81; a < 0xfd; a++) { if (a > 0x9f && a < 0xe0) continue; for (let b = 0x40; b < 0xfd; b++) { if (b === 0x7f) continue; const c = t.decode(new Uint8Array([a, b])); if (c.length === 1 && c !== '\ufffd' && !m.has(c)) m.set(c, [a, b]); } } for (let a = 0xa1; a < 0xe0; a++) m.set(t.decode(new Uint8Array([a])), [a]); const o = []; for (const c of s) { const n = c.charCodeAt(0); if (c.length === 1 && n < 128) o.push(n); else o.push(...(m.get(c) || [63])); } return new Uint8Array(o); }
  function dxf() { if (!F().rooms.length) return toast('この階には、まだ何も描かれていません'); const g = PL.dxf(); PL.draw(g, P, k, D, { colors: false }); dl(`${P.name}_${k + 1}階.dxf`, new Blob([sjis(g.end())], { type: 'application/dxf' })); toast(`${k + 1}階をDXF（単位mm）で書き出しました`); }

  // ---- 印刷 ----
  const coName = () => { try { return localStorage.getItem('madori-co') || ''; } catch (e) { return ''; } };
  function printDlg() {
    const fl = P.floors.map((f, i) => f.rooms.length ? i : -1).filter(i => i >= 0); if (!fl.length) return toast('まだ何も描かれていません');
    show(`<h3>印刷・PDF</h3><label class="f"><span>用紙</span><select id="pS"><option value="A4">A4 横</option><option value="A3">A3 横</option></select></label><label class="f"><span>縮尺</span><select id="pC"><option value="0">用紙に合わせる（自動）</option>${[50, 75, 100, 150, 200].map(v => `<option value="${v}">1/${v}</option>`).join('')}</select></label>
<h4>のせるもの</h4>${fl.map(i => `<label class="f"><input type="checkbox" data-pf="${i}" checked> ${i + 1}階 平面図</label>`).join('')}<label class="f"><input type="checkbox" id="pE" checked> 立面図（4面）</label>${P.reno ? '<label class="f"><input type="checkbox" id="pR" checked> リフォーム前・後の比較図</label>' : ''}${P.floors.some(f => f.notes.length + f.pens.length) ? '<label class="f"><input type="checkbox" id="pM" checked> 工事メモ（図面への書き込みと一覧）</label>' : ''}<label class="f"><input type="checkbox" id="pV" checked> 外観パース</label><label class="f"><input type="checkbox" id="pT" checked> 面積表・建具表</label>
<label class="f"><span>会社名</span><input type="text" id="pN" value="${esc(coName())}"></label><p class="note">PDFにするときは、印刷の画面で送信先を「PDFに保存」にします。縮尺どおりに出すには、印刷の倍率を100％（実際のサイズ）にしてください。</p><div class="row"><button data-x>やめる</button><button class="pri" id="pOk">${ART ? '印刷用ファイルを保存' : '印刷へ進む'}</button></div>`, () => $('#pOk').onclick = () => {
      const o = { s: $('#pS').value, c: +$('#pC').value, f: [...dlg.querySelectorAll('[data-pf]')].filter(q => q.checked).map(q => +q.dataset.pf), e: $('#pE').checked, r: $('#pR') && $('#pR').checked, m: $('#pM') && $('#pM').checked, v: $('#pV').checked, t: $('#pT').checked, n: $('#pN').value.trim() }; try { localStorage.setItem('madori-co', o.n); } catch (e) { } dlg.close(); if (sheets(o)) doPrint();
    });
  }
  function sheets(o) {
    const [pw, ph] = o.s === 'A3' ? [400, 277] : [277, 190], day = new Date().toLocaleDateString('ja-JP'), R = 11.8, out = [];
    const sheet = (t, sc, body) => out.push(`<div class="sheet" style="width:${pw}mm;height:${ph}mm">${body}<div class="tb">${o.n ? `<div><small>作成</small>${esc(o.n)}</div>` : ''}<div><small>工事名</small>${esc(P.name)}</div><div><small>図面</small>${t}</div><div><small>縮尺</small>${sc}</div><div><small>日付</small>${day}</div></div></div>`);
    const auto = (w, h) => { for (const s of [50, 60, 75, 100, 150, 200, 300, 500]) if (w / s <= pw && h / s <= ph - 12) return s; return 1000; }; let over = false;
    const area = i => {
      const all = C.extent(P, i), rb = P.floors[i].rooms.reduce((a, r) => { const b = C.bbox(r.p); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; }, [1e9, 1e9, -1e9, -1e9]), m = 1300; let b = [Math.min(all[0], rb[0] - m), Math.min(all[1], rb[1] - m), Math.max(all[2], rb[2] + m + 400), Math.max(all[3], rb[3] + m)]; b = [b[0] - 100, b[1] - 100, b[2] + 100, b[3] + 100]; return b;
    };
    const same = Math.max(0, ...o.f.map(i => { const b = area(i); return auto(b[2] - b[0], b[3] - b[1]); })); // 全部の階を同じ縮尺にそろえる
    for (const i of o.f) {
      const b = area(i), w = b[2] - b[0], h = b[3] - b[1], sc = o.c || same; if (w / sc > pw || h / sc > ph) over = true;
      const c = planImage(i, b, 0, R / sc, R * .13, 0, !!o.m), cc = document.createElement('canvas'); cc.width = cc.height = 260; const g = cc.getContext('2d'); PL.compass(PL.canvas(g, .2, 130, 145, 2, 0), 0, 0, 380, P.north);
      sheet(`${i + 1}階 平面図${P.reno ? (P.reno.now === 'after' ? '（リフォーム後）' : '（リフォーム前）') : ''}`, '1/' + sc, `<img src="${c.toDataURL('image/png')}" style="position:absolute;left:${(pw - w / sc) / 2}mm;top:${Math.max(0, (ph - 12 - h / sc) / 2)}mm;width:${w / sc}mm;height:${h / sc}mm;max-width:none"><img src="${cc.toDataURL()}" style="position:absolute;right:0;top:0;width:17mm">`);
    }
    if (o.r && P.reno) {
      const [A, B] = pairAB(), nf = Math.max(A.floors.length, B.floors.length);
      for (let i = 0; i < nf; i++) {
        const X = RENO.diff(A, B, i); if (!X.list.length && !X.notes.length) continue; const li = c => `<div style="break-inside:avoid;line-height:4.6mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><b style="color:${RENO.COL[c.s]}">${c.no} ${RENO.NAME[c.s]}</b> ${esc(c.text)}</div>`, cols = (a, t) => `<div style="position:absolute;left:0;right:0;top:${t}mm;display:grid;grid-template-columns:repeat(3,1fr);gap:0 5mm;font-size:8pt">${[0, 1, 2].map(j => { const n = Math.ceil(a.length / 3); return `<div style="min-width:0">${a.slice(j * n, j * n + n).map(li).join('')}</div>`; }).join('')}</div>`;
        const rows = Math.min(10, Math.ceil(X.list.length / 3)), lh = rows * 4.6 + 3, W2 = (pw - 6) / 2, H2 = ph - 14 - 8 - lh, b0 = cmpBox(X), b = [b0[0] - 400, b0[1] - 400, b0[2] + 400, b0[3] + 400], w = b[2] - b[0], h = b[3] - b[1], sc = [50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500].find(s => w / s <= W2 && h / s <= H2) || 800, S = R / sc;
        const im = s => { const c = document.createElement('canvas'); c.width = Math.round(w * S); c.height = Math.round(h * S); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); RENO.draw(PL.canvas(x, S, -b[0] * S, -b[1] * S, R * .24, 0), X, s, 0, b, o.m ? .1 : 0); return `<div style="width:${W2}mm;text-align:center"><div style="background:${s === 'a' ? '#7a6a5c' : '#1565b8'};color:#fff;font-size:11pt;line-height:7mm">リフォーム${s === 'a' ? '前' : '後'}</div><img src="${c.toDataURL('image/png')}" style="width:${w / sc}mm;height:${h / sc}mm;margin:0 auto"></div>`; };
        sheet(`${i + 1}階 リフォーム前・後 比較図`, '1/' + sc, `<div style="display:flex;gap:6mm">${im('a')}${im('b')}</div>${cols(X.list.slice(0, 30), ph - 14 - lh + 1)}`);
        const cap = Math.floor((ph - 26) / 4.6) * 3; for (let j = 30; j < X.list.length; j += cap) sheet(`${i + 1}階 変わる所の一覧（続き）`, '−', cols(X.list.slice(j, j + cap), 2));
      }
    }
    if (o.m) { const rows = noteRows(), n = Math.floor((ph - 30) / 9); while (rows.length) sheet('工事内容の一覧', '−', `<h2>工事内容の一覧</h2><table class="t" style="width:100%">${NHEAD}${rows.splice(0, n).join('')}</table>`); }
    if (o.e || o.v) {
      if (!GL) { try { GL = VIEW3D.Renderer(gc); } catch (e) { } } if (!GL) toast('立体表示に対応していないため、立面図とパースは省きました');
      else {
        const Q = JSON.parse(JSON.stringify(P)); if (o.e) {
          Q.floors.forEach(f => f.items = f.items.filter(t => LIST[t.type].g !== '外まわり')); const s = VIEW3D.build(Q, 'all', false); GL.set(s); const rb = s.box, e = P.roof.eave + 400, W1 = rb[2] - rb[0] + e * 2, W2 = rb[3] - rb[1] + e * 2, wmax = Math.max(W1, W2), last = P.floors.reduce((a, f, i) => f.rooms.length ? i : a, 0), Hh = P.base + P.floorH * last + P.ceil + 400 + (P.roof.type === 'riku' ? 300 : (['kata', 'free'].includes(P.roof.type) ? 1 : .55) * Math.min(W1, W2) * P.roof.pitch / 10) + 300;
          const sc = [50, 75, 100, 150, 200, 300, 500].find(q => wmax * 2 / q <= pw - 8 && Hh * 2 / q <= ph - 34) || 500, n = (P.north % 360 + 360) % 360, nm = a => ['北', '北東', '東', '南東', '南', '南西', '西', '北西'][Math.round((((a - n) % 360) + 360) % 360 / 45) % 8], side = [[180, 0, 1, W1], [90, 1, 0, W2], [0, 0, -1, W1], [270, -1, 0, W2]];
          const k2 = 300 / 25.4 / sc, cells = side.map(q => { const w = q[3], cyy = (Hh / 2 - 100) / 1000, u = shot(Math.round(w * k2), Math.round(Hh * k2), { ortho: [w / 2000, Hh / 2000], target: [s.c[0], cyy, s.c[1]], eye: [s.c[0] + q[1] * 80, cyy, s.c[1] + q[2] * 80] }, { plain: 1 }, { x: q[1] * .6 + q[2] * .35, y: q[2] * .6 - q[1] * .35, z: .62, alt: 45 }); return `<div style="text-align:center;font-size:9pt"><img src="${u}" style="width:${w / sc}mm;height:${Hh / sc}mm;margin:auto;border-bottom:.35mm solid #222">${nm(q[0])}側 立面図</div>`; });
          sheet('立面図', '1/' + sc, `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6mm 0;align-items:end;padding-top:4mm">${cells.join('')}</div>`);
        }
        if (o.v) { const s = VIEW3D.build(P, 'all', false); GL.set(s); const w = 2400, h = Math.round(w * (ph - 14) / pw), d = s.r * 2.1, ty = (s.H + 3) * .42, u = shot(w, h, { eye: [s.c[0] + Math.sin(.6) * d * .95, ty + d * .28, s.c[1] + Math.cos(.6) * d * .95], target: [s.c[0], ty, s.c[1]], fov: .68, near: .3 }, {}); sheet('外観パース', '−', `<img src="${u}" style="width:${pw}mm;height:${ph - 14}mm">`); }
        dirty3d = true;
      }
    }
    if (o.t) { const t = document.createElement('div'); t.innerHTML = tables(C.summary(P)); const parts = []; let c = null; [...t.children].forEach(e => { if (e.tagName === 'H2') { c = []; parts.push(c); } c.push(e.outerHTML); });
      // 長い表は1ページに入る行数で分ける
      const max = Math.floor((ph - 40) / 6), rows = [...t.querySelectorAll('table')[2].rows].map(r => r.outerHTML), hd = rows.shift(); sheet('面積表・建具表', '−', `<div style="display:flex;gap:12mm;align-items:flex-start"><div>${parts[0].join('')}</div><div>${parts[1].join('')}</div></div>`);
      const col = []; while (rows.length) col.push(`<table class="t">${hd}${rows.splice(0, max).join('')}</table>`); while (col.length) sheet('部屋別の仕上げ数量', '−', `<h2>部屋別の仕上げ数量</h2><div style="display:flex;gap:8mm;align-items:flex-start">${col.splice(0, o.s === 'A3' ? 3 : 2).join('')}</div>${NOTE}`); }
    if (!out.length) { toast('のせるものを選んでください'); return false; } if (over) toast('この縮尺では用紙からはみ出します。自動か、小さい縮尺を選んでください');
    let st = $('#pg'); if (!st) { st = document.createElement('style'); st.id = 'pg'; document.head.append(st); } st.textContent = `@page{size:${o.s} landscape;margin:10mm}`; $('#sheets').innerHTML = out.join(''); wake(); return true;
  }
  async function doPrint() { await Promise.all([...$('#sheets').querySelectorAll('img')].map(i => i.decode().catch(() => { }))); if (!ART) return window.print();
    let css = ''; try { css = await (await fetch('styles.css')).text(); } catch (e) { } const h = `<!DOCTYPE html><html lang="ja"><meta charset="utf-8"><title>${esc(P.name)}</title><style>${css}\n${$('#pg').textContent}\nhtml,body{overflow:auto;height:auto;background:#fff}#sheets{display:block}.sheet{position:relative;margin:0 auto 8mm}.sheet img{display:block}.tb{position:absolute;right:0;bottom:0;border:.3mm solid #222;display:flex;font-size:9pt;background:#fff}.tb div{padding:1mm 3mm}.tb small{display:block;font-size:6.5pt}@media print{.sheet{margin:0}}</style><div id="sheets">${$('#sheets').innerHTML}</div><script>onload=()=>print()<\/script></html>`;
    $('#sheets').innerHTML = ''; await dl(P.name + '_印刷用.html', new Blob([h], { type: 'text/html' })); }
  addEventListener('afterprint', () => { $('#sheets').innerHTML = ''; });

  new ResizeObserver(() => { if (view === 'plan') { fitted && auto && (auto.s !== cam.s || auto.x !== cam.x || auto.y !== cam.y) ? draw() : fit(); } else wake(); }).observe($('#stage')); new ResizeObserver(() => wake()).observe($('#pv'));
  // ---- はじまり ----
  (async () => {
    let p = null; try { const id = await db.get('last'); if (id) p = fix(await db.get('p:' + id)); } catch (e) { }
    const first = !p; load(p || C.newProject()); if (first) saveNow(); setTool(first ? 'room' : 'select'); setView('plan');
    window.MADORI = { importFile, pickAll, pickOne, art, get imp() { return imp; }, impDone, get cam() { return cam; }, cm, swapSide, startReno, get P() { return P; }, get D() { return D; }, load, commit, sheets, setView, v3, sjis, fix, bar3d, wake, setTool, recam() { camSet = false; wake(); }, dxf() { const g = PL.dxf(); PL.draw(g, P, k, D, { colors: false }); return g.end(); } };
    STYLE.init({ get P() { return P; }, show, pics, use: useStyle });
    REDRAW.init({ get P() { return P; }, set k(v) { k = v; }, derive, stick, commit, setView, setTool, show, fit, toast, esc, keepArt: async (id, a) => { await db.set('img:' + id, a); art.set(id, await shape(a)); } });
    // 相談のチャット（chat.js）に渡す口
    if (window.CHAT) CHAT.init({ get P() { return P; }, get k() { return k; }, set k(v) { k = v; }, get D() { return D; }, get view() { return view; }, get tool() { return tool; }, get cam() { return cam; }, F, derive, hit, stick, wallSpot, commit, draw, fit, toast, setTool, setView, swapSide, pickDraw, db, esc, small, undo: () => { const n = undo.length; step(undo, redo); return n > 0; }, back: () => { P = JSON.parse(snap0); derive(); }, get mark() { return snap0; },
      keep: keepBefore, talk(v) { settle(); talk = v; sel = null; grp = []; if (v && tool !== 'select' && view === 'plan') setTool('select'); ui(); } });
  })();
  try { if (!ART && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }
})();
