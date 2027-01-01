// ===== リフォーム前・後の比較：違いを見つける計算と、図面への色付け =====
(function (root) {
  'use strict';
  const C = root.CORE, PL = root.PLAN, LIST = root.PARTS.LIST, R = {};
  R.COL = { del: '#d92d20', add: '#1769d2', chg: '#e07b00' }; R.NAME = { del: 'なくす', add: '新しく', chg: '変える' };
  const jo = (P, a) => (Math.round(a / (P.module * P.module * 2) * 10) / 10) + '帖', pad = (P, k) => { const q = Object.assign({}, P, { floors: P.floors.slice() }); while (q.floors.length <= k) q.floors.push(C.newFloor()); return q; };
  const near = (a, b, t) => Math.abs(a - b) < t, size = o => `${Math.round(o.w).toLocaleString()}×${Math.round(o.h).toLocaleString()}`;
  // 線分の集まり [a,b] から [c,d] を引く
  const minus = (s, c, d) => s.flatMap(([a, b]) => d <= a || c >= b ? [[a, b]] : [[a, c], [d, b]].filter(q => q[1] - q[0] > 1));
  // 壁のうち「壁なし」にした所を除いた範囲
  const live = (w, D) => w.opens.filter(q => q.o.type === 'nuki' && !(q.o.under >= 1000)).reduce((s, q) => minus(s, q.s0, q.s1), [[0, w.len]]);
  // X にあって Y にない壁
  function lost(X, Y) {
    let out = [];
    for (const w of X.walls) {
      let s = live(w, X);
      for (const o of Y.walls) {
        if (Math.abs(w.dx * o.dy - w.dy * o.dx) > .02 || Math.abs((o.x1 - w.x1) * w.nx + (o.y1 - w.y1) * w.ny) > 50) continue;
        const t = (o.x1 - w.x1) * w.dx + (o.y1 - w.y1) * w.dy, f = o.dx * w.dx + o.dy * w.dy > 0 ? 1 : -1; for (const [a, b] of live(o, Y)) s = minus(s, Math.min(t + a * f, t + b * f) - 70, Math.max(t + a * f, t + b * f) + 70);
      }
      for (const [a, b] of s) if (b - a > 100) out.push({ x1: w.x1 + w.dx * a, y1: w.y1 + w.dy * a, x2: w.x1 + w.dx * b, y2: w.y1 + w.dy * b, dx: w.dx, dy: w.dy, nx: w.nx, ny: w.ny, T: w.T, len: b - a });
    }
    for (let go = true; go;) { // 一直線につながる壁は1本にまとめる
      go = false; for (let i = 0; i < out.length && !go; i++) for (let j = 0; j < out.length && !go; j++) { const a = out[i], b = out[j]; if (i !== j && near(a.dx, b.dx, .01) && near(a.dy, b.dy, .01) && Math.hypot(a.x2 - b.x1, a.y2 - b.y1) < 160) { a.x2 = b.x2; a.y2 = b.y2; a.len = Math.hypot(a.x2 - a.x1, a.y2 - a.y1); a.T = Math.max(a.T, b.T); out.splice(j, 1); go = true; } }
    }
    return out;
  }
  // 同じ id 同士を組にし、残りは「まったく同じもの」同士を組にする
  function pairs(a, b, same) { const m = new Map(b.map(o => [o.id, o])), p = [], ra = []; for (const o of a) { const q = m.get(o.id); if (q) { p.push([o, q]); m.delete(o.id); } else ra.push(o); } let rb = [...m.values()]; const left = ra.filter(o => { const i = rb.findIndex(q => same(o, q)); if (i < 0) return true; rb.splice(i, 1); return false; }); return { p, del: left, add: rb }; }
  // A=リフォーム前、B=リフォーム後。k 階の違いの一覧
  R.diff = function (A, B, k) {
    A = pad(A, k); B = pad(B, k); const DA = C.derive(A, k), DB = C.derive(B, k), fa = A.floors[k], fb = B.floors[k], list = [], put = (g, s, x, y, text, more) => list.push(Object.assign({ g, s, x, y, text }, more));
    // 部屋
    const see = (f, D) => f.rooms.filter(r => D.info.get(r.id) && D.info.get(r.id).area > 1e5), rm = pairs(see(fa, DA), see(fb, DB), (a, b) => a.type === b.type && a.name === b.name && C.bbox(a.p).every((v, i) => near(v, C.bbox(b.p)[i], 2)));
    const ia = r => DA.info.get(r.id), ib = r => DB.info.get(r.id), fl = r => C.FLOORS[r.floor || C.ROOMS[r.type].floor];
    rm.del.forEach(r => put('部屋', 'del', ...ia(r).label, `${r.name}（${jo(A, ia(r).area)}）`, { a: r }));
    rm.add.forEach(r => put('部屋', 'add', ...ib(r).label, `${r.name}（${jo(B, ib(r).area)}）`, { b: r }));
    rm.p.forEach(([a, b]) => { const t = [], ja = jo(A, ia(a).area), jb = jo(B, ib(b).area); if (a.name !== b.name) t.push(`${a.name} → ${b.name}`); else if (a.type !== b.type) t.push(`種類 ${C.ROOMS[a.type].n} → ${C.ROOMS[b.type].n}`); if (ja !== jb) t.push(`広さ ${ja} → ${jb}`); const sn = (Q, r) => { const s = C.stairs(Q, k).find(s => s.o === r); return s ? s.n : 0; }, na = sn(A, a), nb = sn(B, b); if (na && nb && na !== nb) t.push(`段数 ${na} → ${nb}`); if (fl(a) !== fl(b)) t.push(`床 ${fl(a)} → ${fl(b)}`); if (!C.isOut(b) && (a.wall || A.look.wall) !== (b.wall || B.look.wall)) t.push('壁の色'); const aw = r => r.aw ? `${r.aw.c}/${r.aw.m}/${r.aw.s}` : ''; if (aw(a) !== aw(b)) t.push(b.aw ? 'アクセントの壁' : 'アクセントの壁をなくす'); if ((a.ch || A.ceil) !== (b.ch || B.ceil)) t.push(`天井の高さ ${a.ch || A.ceil} → ${b.ch || B.ceil}㎜`); const u = ia(a).label, v = ib(b).label; if (!t.length && Math.hypot(u[0] - v[0], u[1] - v[1]) > 100) t.push('位置'); if (t.length) put('部屋', 'chg', ...v, (a.name === b.name ? b.name + '：' : '') + t.join('、'), { a, b, ax: u[0], ay: u[1] }); });
    // 壁
    const wl = (w, s) => put('壁', s, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, `壁 ${(w.len / 1000).toFixed(2)}m`, { w }); const gone = lost(DA, DB), born = lost(DB, DA); gone.forEach(w => wl(w, 'del')); born.forEach(w => wl(w, 'add'));
    // 建具
    const od = (f, D) => f.opens.filter(o => o.type !== 'nuki' && D.opens.some(q => q.o === o && q.wall)), ot = (o, D) => D.opens.find(q => q.o === o), keys = ['type', 'w', 'h', 'sill'], op = pairs(od(fa, DA), od(fb, DB), (a, b) => keys.every(q => a[q] === b[q]) && near(a.x, b.x, 5) && near(a.y, b.y, 5)), nm = o => C.OPENS[o.type].n;
    op.del.forEach(o => put('建具', 'del', o.x, o.y, `${nm(o)} ${size(o)}`, { a: o, qa: ot(o, DA) })); op.add.forEach(o => put('建具', 'add', o.x, o.y, `${nm(o)} ${size(o)}`, { b: o, qb: ot(o, DB) }));
    op.p.forEach(([a, b]) => { const t = []; if (a.type !== b.type) t.push(`${nm(a)} → ${nm(b)}`); if (size(a) !== size(b)) t.push(`大きさ ${size(a)} → ${size(b)}`); if (a.sill !== b.sill) t.push('高さの位置'); if (!near(a.x, b.x, 5) || !near(a.y, b.y, 5)) t.push('位置'); if (!!a.fu !== !!b.fu || !!a.fv !== !!b.fv) t.push('開く向き'); if ((a.n || 0) !== (b.n || 0)) t.push('枚数'); if (C.hasInn(a) !== C.hasInn(b)) t.push(C.hasInn(b) ? C.innName(b) + 'を付ける' : '内窓をはずす'); else if (C.hasInn(a) && C.innName(a) !== C.innName(b)) t.push(`${C.innName(a)} → ${C.innName(b)}`); if ((a.color || '') !== (b.color || '')) t.push('色'); if (t.length) put('建具', 'chg', b.x, b.y, (a.type === b.type ? nm(b) + '：' : '') + t.join('、'), { a, b, qa: ot(a, DA), qb: ot(b, DB), ax: a.x, ay: a.y }); });
    // 部品
    const it = pairs(fa.items, fb.items, (a, b) => a.type === b.type && near(a.x, b.x, 5) && near(a.y, b.y, 5) && a.r === b.r && a.w === b.w && a.d === b.d && (a.st || 0) === (b.st || 0)), iname = o => LIST[o.type].n;
    it.del.forEach(o => put('部品', 'del', o.x, o.y, iname(o), { a: o })); it.add.forEach(o => put('部品', 'add', o.x, o.y, iname(o), { b: o }));
    it.p.forEach(([a, b]) => { const t = []; if (LIST[b.type].stair && C.itemSteps(a) !== C.itemSteps(b)) t.push(`段数 ${C.itemSteps(a)} → ${C.itemSteps(b)}`); if (!near(a.x, b.x, 20) || !near(a.y, b.y, 20)) t.push('位置'); if (a.r !== b.r || !!a.f !== !!b.f) t.push('向き'); if (a.w !== b.w || a.d !== b.d || a.h !== b.h) t.push('大きさ'); if (t.length) put('部品', 'chg', b.x, b.y, iname(b) + '：' + t.join('、'), { a, b, ax: a.x, ay: a.y }); });
    list.forEach((c, i) => c.no = i + 1);
    const m = a => a.reduce((s, w) => s + w.len, 0) / 1000; return { A, B, DA, DB, list, k, notes: fb.notes, notesA: fa.notes, gone: m(gone), born: m(born) };
  };
  // side: 'a' 前の図、'b' 後の図、'ab' 重ね
  R.draw = function (g, X, side, hot, box, memo) {
    const after = side !== 'a', P = after ? X.B : X.A, D = after ? X.DB : X.DA, pale = { del: 'rgba(217,45,32,.3)', add: 'rgba(23,105,210,.26)', chg: 'rgba(255,170,30,.34)' };
    PL.draw(g, P, X.k, D, { names: false, dims: false, edit: false, notes: false }); g.poly([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]], { fill: 'rgba(255,255,255,.55)', stroke: null });
    const show = X.list.filter(c => side === 'ab' || c.s === 'chg' || (after ? c.s === 'add' : c.s === 'del')), old = c => !after || c.s === 'del';
    for (const c of show) if (c.g === '部屋' && !(side === 'ab' && c.s === 'del')) { const r = old(c) ? c.a : c.b; (old(c) ? X.DA : X.DB).info.get(r.id).traps.forEach(t => g.poly(t, { fill: pale[c.s], stroke: null })); }
    for (const c of show) { const col = R.COL[c.s], big = hot === c.no ? 2 : 1, o = old(c) ? c.a : c.b;
      if (c.g === '壁') g.poly(PL.wallQuad(c.w, 0, c.w.len, c.w.T + 50), { fill: c.s === 'del' && side === 'ab' ? 'rgba(217,45,32,.45)' : col, stroke: col, w: 1.5 * big, dash: c.s === 'del' ? [5, 3] : [] });
      if (c.g === '部品') PL.item(g, o, { stroke: col, w: 1.6 * big, fill: pale[c.s] });
    }
    for (const c of show) if (c.g === '建具') { const q = old(c) ? c.qa : c.qb, col = R.COL[c.s]; if (!q || !q.wall) continue; PL.open(g, q, col); g.poly(PL.wallQuad(q.wall, q.s0, q.s1, q.wall.T + 150), { stroke: col, w: hot === c.no ? 4 : 2, fill: pale[c.s] }); }
    P.floors[X.k].rooms.forEach(r => { const f = D.info.get(r.id); if (f.area < 1e6) return; const b = C.bbox(r.p), s = r.name + (C.isOut(r) || C.ROOMS[r.type].k === 'void' ? '' : jo(P, f.area)), n = [...s].length * .8, w = (b[2] - b[0]) * g.S, px = g.px(1) * g.S; for (const [t, m] of [[s, n], [r.name, [...r.name].length]]) if (w > m * 9 * px) { g.text(t, f.label[0], f.label[1], { size: Math.min(260, (b[2] - b[0]) * .8 / m), min: 9 * px, halo: 'rgba(255,255,255,.9)' }); break; } });
    if (memo) PL.notes(g, P.floors[X.k], memo);
    // 番号の丸。重なるときは少しずらす
    const u = g.px(1), at = []; for (const c of show) { let x = old(c) && c.ax != null ? c.ax : c.x, y = old(c) && c.ay != null ? c.ay : c.y; if (c.g === '部屋') y += 17 * u; for (let i = 0; i < 14 && at.some(q => Math.hypot(q.x - x, q.y - y) < 17 * u); i++) { x += 17 * u; if (i % 3 === 2) { x -= 51 * u; y += 17 * u; } } at.push({ x, y, no: c.no }); const big = hot === c.no ? 12 : 9; g.arc(x, y, big * u, 0, 6.2832, { fill: R.COL[c.s], stroke: '#fff', w: 1.5 }); g.text(String(c.no), x, y, { size: big * 1.25 * u, min: 0, bold: 1, fill: '#fff' }); }
    return at;
  };
  root.RENO = R;
})(typeof window !== 'undefined' ? window : globalThis);
