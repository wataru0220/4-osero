// ===== 平面図の描画。g（描く先）を替えて、画面・印刷・DXF に同じ図を出す =====
(function (root) {
  'use strict';
  const C = root.CORE, PL = {};
  const INK = '#22262b', SUB = '#6d747b';

  // --- 描く先：キャンバス。S=1mmあたりのpx、lw=線の太さの倍率 ---
  PL.canvas = function (ctx, S, ox, oy, lw, minPx) {
    const X = x => x * S + ox, Y = y => y * S + oy;
    const st = o => { ctx.lineWidth = (o.w || 1) * lw; ctx.setLineDash((o.dash || []).map(v => v * lw)); ctx.strokeStyle = o.stroke || INK; ctx.globalAlpha = o.al == null ? 1 : o.al; ctx.lineJoin = 'miter'; };
    const fin = o => { if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); } if (o.stroke !== null && (o.stroke || !o.fill)) ctx.stroke(); ctx.globalAlpha = 1; };
    return {
      S, layer() { }, px: v => v * lw / S,
      line(x1, y1, x2, y2, o = {}) { st(o); ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); ctx.stroke(); ctx.globalAlpha = 1; },
      poly(p, o = {}) { st(o); ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1]))); if (!o.open) ctx.closePath(); fin(o); },
      arc(x, y, r, a0, a1, o = {}) { st(o); ctx.beginPath(); ctx.arc(X(x), Y(y), r * S, a0, a1); fin(o); },
      text(s, x, y, o = {}) {
        const px = Math.max((o.size || 200) * S, (o.min == null ? minPx : o.min));
        ctx.save(); ctx.translate(X(x), Y(y)); if (o.rot) ctx.rotate(o.rot);
        ctx.font = (o.bold ? '600 ' : '') + px + 'px "Yu Gothic UI","Hiragino Sans","Noto Sans JP",sans-serif'; ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle';
        if (o.halo) { ctx.lineWidth = px * .28; ctx.lineJoin = 'round'; ctx.strokeStyle = o.halo; ctx.setLineDash([]); ctx.strokeText(s, 0, 0); }
        ctx.fillStyle = o.fill || INK; ctx.fillText(s, 0, 0); ctx.restore();
      },
      image(img, x, y, w, h, al) { ctx.globalAlpha = al; ctx.drawImage(img, X(x), Y(y), w * S, h * S); ctx.globalAlpha = 1; }
    };
  };
  // --- 描く先：DXF(R12)。Jw_cad・AutoCAD で開ける ---
  PL.dxf = function () {
    const o = ['0', 'SECTION', '2', 'ENTITIES']; let lay = 'ZUMEN';
    const n = v => (Math.round(v * 100) / 100).toString(), ln = (a, b, c, d) => o.push('0', 'LINE', '8', lay, '10', n(a), '20', n(-b), '11', n(c), '21', n(-d));
    return {
      S: .1, layer(l) { lay = l; }, px: v => v * 10, line: ln, image() { },
      poly(p, s = {}) { if (s.stroke === null && !s.cad) return; for (let i = 0; i + (s.open ? 1 : 0) < p.length; i++) { const q = p[(i + 1) % p.length]; ln(p[i][0], p[i][1], q[0], q[1]); } },
      arc(x, y, r, a0, a1) {
        if (Math.abs(a1 - a0) > 6.28) o.push('0', 'CIRCLE', '8', lay, '10', n(x), '20', n(-y), '40', n(r));
        else { const d = a => (((-a * 180 / Math.PI) % 360) + 360) % 360; o.push('0', 'ARC', '8', lay, '10', n(x), '20', n(-y), '40', n(r), '50', n(d(a1)), '51', n(d(a0))); }
      },
      text(s, x, y, t = {}) {
        const h = (t.size || 200) * .8, w = [...s].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? .5 : 1), 0) * h, r = t.rot || 0, k = t.align === 'left' ? 0 : w / 2;
        o.push('0', 'TEXT', '8', lay, '10', n(x - Math.cos(r) * k - Math.sin(r) * h / 2), '20', n(-(y - Math.sin(r) * k + Math.cos(r) * h / 2)), '40', n(h), '1', s, '50', n(-r * 180 / Math.PI));
      },
      end() { o.push('0', 'ENDSEC', '0', 'EOF'); return o.join('\r\n') + '\r\n'; }
    };
  };

  const wallQuad = (w, s0, s1, t) => { const h = (t || w.T) / 2, a = [w.x1 + w.dx * s0, w.y1 + w.dy * s0], b = [w.x1 + w.dx * s1, w.y1 + w.dy * s1]; return [[a[0] + w.nx * h, a[1] + w.ny * h], [b[0] + w.nx * h, b[1] + w.ny * h], [b[0] - w.nx * h, b[1] - w.ny * h], [a[0] - w.nx * h, a[1] - w.ny * h]]; };
  PL.wallQuad = wallQuad;

  // --- 部品 ---
  // 部品の色（平面図）。個別になければ分類の色
  const TINT = { '水回り': '#a9dcf5', '家具': '#e9b97c', '階段・柱': '#ffd9a0', '電気': '#ffe34d', '外まわり': '#c9d3da', fridge: '#c3ccd6', washer: '#c5d6f2', bed1: '#a9b9f5', bed2: '#a9b9f5', tv: '#8fa0b3', piano: '#8b8fa0', aircon: '#bdeaf7', car: '#ff9a8a', tree: '#8fd07a', shrub: '#a3d977', paving: '#dcdcd6', shed: '#c5b8e8', carport: '#bfe3ee' };
  const pale = c => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * .5 + 127).toString(16).padStart(2, '0')).join('');
  const tint = (type, d) => TINT[type] || (/sofa/i.test(type) ? '#ffab91' : /bed/i.test(type) ? '#a9b9f5' : TINT[d.g]) || '#e6dccb';
  PL.item = function (g, it, o) {
    const d = root.PARTS.LIST[it.type]; if (!d) return;
    const auto = !(o && o.fill); o = Object.assign({ w: .8, stroke: '#4a5158', fill: tint(it.type, d) }, o); let nth = 0; if (auto && it.type === 'tree') g.arc(it.x, it.y, it.w * .36, 0, 6.2832, { fill: pale(o.fill), stroke: null });
    const T = root.PARTS.toWorld(it), a = it.r * Math.PI / 180, ell = (cx, cy, rx, ry) => { const p = []; for (let i = 0; i < 28; i++) { const t = i / 28 * 6.2832; p.push(T(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry)); } return p; };
    const line = Object.assign({}, o, { fill: null });
    for (const s of d.d2(it.w, it.d, it)) { if (auto && 'rce'.includes(s[0]) && nth++ === 1 && !d.stair) o = Object.assign({}, o, { fill: pale(o.fill) }); switch (s[0]) {
      case 'r': {
        const [, x, y, w, h] = s, r = Math.min(s[5] || 0, w / 2, h / 2); let p = [];
        if (!r) p = [T(x, y), T(x + w, y), T(x + w, y + h), T(x, y + h)];
        else[[x + w - r, y + r, -1.5708], [x + w - r, y + h - r, 0], [x + r, y + h - r, 1.5708], [x + r, y + r, 3.1416]].forEach(c => { for (let i = 0; i <= 5; i++) { const t = c[2] + i / 5 * 1.5708; p.push(T(c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r)); } });
        g.poly(p, o); break;
      }
      case 'c': { const c = T(s[1], s[2]); g.arc(c[0], c[1], s[3], 0, 6.2832, o); break; }
      case 'e': g.poly(ell(s[1], s[2], s[3], s[4]), o); break;
      case 'l': { const p = T(s[1], s[2]), q = T(s[3], s[4]); g.line(p[0], p[1], q[0], q[1], line); break; }
      case 'pl': g.poly(s[1].map(p => T(p[0], p[1])), Object.assign({}, line, { open: 1, fill: auto && it.type === 'tree' ? o.fill : null })); break;
      case 'pg': g.poly(s[1].map(p => T(p[0], p[1])), o); break;
      case 'tx': { const c = T(s[2], s[3]); g.text(s[1], c[0], c[1], { size: 190, fill: '#565d64', min: 0, rot: it.r % 180 ? a % Math.PI : 0 }); }
    } }
  };

  // --- 建具 --- q={o,wall,s0,s1}
  PL.open = function (g, q, col) {
    const o = q.o, w = q.wall, d = C.OPENS[o.type], L = q.s1 - q.s0, t = w.T / 2, fu = o.fu ? -1 : 1, fv = o.fv ? -1 : 1, m = (q.s0 + q.s1) / 2;
    const P = (u, v) => [w.x1 + w.dx * (m + u * fu) + w.nx * v * fv, w.y1 + w.dy * (m + u * fu) + w.ny * v * fv];
    const ln = (a, b, c, e, s) => { const p = P(a, b), r = P(c, e); g.line(p[0], p[1], r[0], r[1], Object.assign({ w: 1.2, stroke: col }, s)); };
    const bx = (a, b, c, e, s) => g.poly([P(a, b), P(c, b), P(c, e), P(a, e)], Object.assign({ w: 1, stroke: col, fill: '#fff' }, s));
    const h = L / 2, sym = d.sym;
    if (sym === 'none') return;
    g.poly([P(-h, -t), P(h, -t), P(h, t), P(-h, t)], { fill: d.glass ? '#d3f1ff' : d.ent ? '#ffe0c2' : '#fff6e6', stroke: null });
    const leaf = (u0, len, dir) => { // u0=吊元、dir=閉じたときの向き
      const a = P(u0, t), b = P(u0, t + len), c = P(u0 + dir * len, t), a1 = Math.atan2(b[1] - a[1], b[0] - a[0]); let a2 = Math.atan2(c[1] - a[1], c[0] - a[0]);
      g.line(a[0], a[1], b[0], b[1], { w: 1.8, stroke: col });
      let df = a2 - a1; while (df > Math.PI) df -= 6.2832; while (df < -Math.PI) df += 6.2832;
      g.arc(a[0], a[1], len, df > 0 ? a1 : a1 + df, df > 0 ? a1 + df : a1, { w: .7, stroke: col });
    };
    if (d.glass || d.ent || sym === 'slide') { ln(-h, -t, h, -t, { w: .7 }); ln(-h, t, h, t, { w: .7 }); }
    ln(-h, -t, -h, t); ln(h, -t, h, t);
    if (sym === 'slide') {
      const n = o.n || d.panes, pw = L / n, e = 28;
      for (let i = 0; i < n; i++) { const up = n === 4 ? (i === 1 || i === 2) : i % 2, y = up ? e : -e; bx(-h + pw * i - (i ? e : 0), y - 15, -h + pw * (i + 1) + (i < n - 1 ? e : 0), y + 15, { w: .9, fill: d.glass ? '#58bdf0' : d.paper ? '#ffe08a' : '#e8a862' }); }
    } else if (sym === 'fix') ln(-h, 0, h, 0);
    else if (sym === 'case') { ln(-h, 0, h, 0); ln(-h, t, -h + L * .7, t + L * .7, { w: .9 }); }
    else if (sym === 'swing') leaf(-h, L, 1);
    else if (sym === 'oyako') { const a = Math.min(900, L * .74); leaf(-h, a, 1); leaf(h, L - a, -1); }
    else if (sym === 'double') { leaf(-h, h, 1); leaf(h, h, -1); }
    else if (sym === 'pocket') { bx(-h, -14, h, 14); ln(h, t + 18, h + L, t + 18, { w: .8, dash: [4, 3] }); ln(h + L, t + 18, h + L, t, { w: .8 }); }
    else if (sym === 'fold') { const n = o.n || (L > 1100 ? 2 : 1), pw = L / n / 2, k = pw * .8; for (let i = 0; i < n; i++) { const s = i < n / 2 ? 1 : -1, a = s > 0 ? -h + i * pw * 2 : h - (n - 1 - i) * pw * 2; ln(a, t, a + s * pw * .3, t + k); ln(a + s * pw * .3, t + k, a + s * pw * .6, t); } ln(-h, 0, h, 0, { w: .6, dash: [4, 3] }); }
    else if (sym === 'open') { ln(-h, -t, h, -t, { w: .6, dash: [4, 3] }); ln(-h, t, h, t, { w: .6, dash: [4, 3] }); }
    else if (sym === 'shut') { ln(-h, 0, h, 0, { w: 1.6, dash: [8, 3] }); }
    if (C.hasInn(o)) { const s = C.inSide(q) * fv, c = '#0b8a6b', k = C.innKind(o), a = t + 12, z = t + 72, v = (a + z) / 2, n = k === 's4' ? 4 : 2; bx(-h, s * a, h, s * z, { w: 1.1, stroke: c, fill: '#dcfbee' });
      if (k[0] === 's') for (let i = 0; i < n; i++) { const r = n === 4 ? (i === 1 || i === 2) : i % 2, y = r ? z - 16 : a + 16; bx(-h + L / n * i - (i ? 25 : 0), s * (y - 12), -h + L / n * (i + 1) + (i < n - 1 ? 25 : 0), s * (y + 12), { w: .9, stroke: c, fill: '#4fd3a3' }); }
      else { bx(-h, s * (v - 12), h, s * (v + 12), { w: .9, stroke: c, fill: '#4fd3a3' }); if (k === 'open') ln(-h, s * z, -h + L * .7, s * (z + L * .7), { w: .9, stroke: c }); } }
  };

  // --- 工事内容の書き込み・手書き --- mn＝文字の最小の大きさ（画面の点）
  PL.note = function (g, o, mn) {
    const q = C.noteBox(o, g.px(mn || 0)), c = C.NOTES[o.kind].c;
    if (o.tx != null && !(o.tx > q.x0 && o.tx < q.x1 && o.ty > q.y0 && o.ty < q.y1)) { const x = Math.max(q.x0, Math.min(q.x1, o.tx)), y = Math.max(q.y0, Math.min(q.y1, o.ty)); g.line(x, y, o.tx, o.ty, { stroke: '#fff', w: 4 }); g.line(x, y, o.tx, o.ty, { stroke: c, w: 1.8 }); g.arc(o.tx, o.ty, Math.max(45, g.px(3.5)), 0, 6.2832, { fill: c, stroke: '#fff', w: 1 }); }
    g.poly(C.rect(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0), { fill: '#fffdf3', stroke: c, w: 1.8 }); q.ls.forEach((s, i) => g.text(s, q.x0 + q.z * .45, q.y0 + q.z * (.25 + 1.35 * (i + .5)), { size: q.z, min: 0, align: 'left', fill: c, bold: 1 }));
  };
  PL.pen = (g, o, col) => g.poly(o.p, { open: 1, stroke: col || o.c, w: Math.max(1.5, o.lw / g.px(1)) });
  PL.notes = (g, F, mn) => { g.layer('MEMO'); (F.pens || []).forEach(o => PL.pen(g, o)); (F.notes || []).forEach(o => PL.note(g, o, mn)); };

  // --- 階段 --- 段の線と、上る向きの矢印
  PL.stair = function (g, s, o) {
    const c = Object.assign({ w: .8, stroke: '#4a5158' }, o); s.t.forEach((t, i) => { if (i) g.line(t.l[0][0], t.l[0][1], t.l[1][0], t.l[1][1], c); }); g.line(s.e[0][0], s.e[0][1], s.e[1][0], s.e[1][1], c); const m = s.t.map(t => t.c); if (m.length < 2) return; g.poly(m, Object.assign({}, c, { open: 1, fill: null })); const a = m[m.length - 1], z = m[m.length - 2], l = Math.hypot(a[0] - z[0], a[1] - z[1]) || 1, x = (a[0] - z[0]) / l, y = (a[1] - z[1]) / l;
    g.poly([[a[0] - x * 110 - y * 70, a[1] - y * 110 + x * 70], a, [a[0] - x * 110 + y * 70, a[1] - y * 110 - x * 70]], Object.assign({}, c, { open: 1, fill: null })); g.arc(m[0][0], m[0][1], 35, 0, 6.2832, Object.assign({}, c, { fill: '#fff' }));
  };

  // --- 図面全体 --- opt: grid,dims,items,names,area,ghost,colors,notes,under(下図を描く関数)
  PL.draw = function (g, P, k, D, opt) {
    const F = P.floors[k], M = P.module, M2 = M * M * 2;
    if (opt.under) opt.under();
    const see = opt.under ? .4 : 1;
    if (opt.ghost && k > 0) { const B = opt.ghostD; if (B) { B.walls.forEach(w => g.line(w.x1, w.y1, w.x2, w.y2, { w: 3, stroke: '#a9b8c6', al: .55 })); } }
    g.layer('YUKA');
    F.rooms.forEach(r => {
      const d = C.ROOMS[r.type] || C.ROOMS.room, inf = D.info.get(r.id);
      if (opt.colors !== false && d.fill !== '#ffffff') inf.traps.forEach(t => g.poly(t, { fill: d.fill, stroke: see === 1 ? d.fill : null, w: .6, al: see }));
      const ob = C.isOut(r);
      if (ob) g.poly(r.p, { w: 1, stroke: SUB });
      const bb = C.bbox(r.p), fl = r.floor || d.floor;
      if (inf.traps.length && Math.abs(inf.area - C.area(r.p)) < 100) {
        if (fl === 'tatami') C.tatami(r, M).forEach(m => g.poly(C.rect(m[0], m[1], m[2], m[3]), { w: .7, stroke: '#9aa97a' }));
        else if (C.isRect(r.p) && (['tile', 'terra', 'stone'].includes(fl) || fl === 'deck')) {
          const s = fl === 'deck' ? 145 : 300, c = { w: .4, stroke: '#9aa2a8', al: .6 };
          if (fl !== 'deck') for (let x = bb[0] + s; x < bb[2] - 5; x += s) g.line(x, bb[1], x, bb[3], c);
          for (let y = bb[1] + s; y < bb[3] - 5; y += s) g.line(bb[0], y, bb[2], y, c);
        }
      }
      if (d.k === 'void') { g.line(bb[0], bb[1], bb[2], bb[3], { w: .7, stroke: SUB, dash: [6, 4] }); g.line(bb[2], bb[1], bb[0], bb[3], { w: .7, stroke: SUB, dash: [6, 4] }); }
    });
    if (opt.grid) opt.grid(g);
    if (opt.items !== false) {
      g.layer('BIHIN');
      if (k > 0) C.stairs(P, k - 1).forEach(s => { if (!s.room) return; if (!C.stairs(P, k).some(q => q.room && C.inside(q.p, s.t[0].c[0], s.t[0].c[1]))) { if (!F.rooms.some(r => r.type === 'kaidan' && C.inside(r.p, s.t[s.t.length - 1].c[0], s.t[s.t.length - 1].c[1]))) { const h = s.cut(P.ceil - 2000); if (h) g.poly(h, { fill: '#fff6ea', stroke: '#8d949a', w: 1 }); } PL.stair(g, s, { stroke: '#8d949a' }); } });
      C.stairs(P, k).forEach(s => { if (s.room) PL.stair(g, s); });
      if (k > 0) P.floors[k - 1].items.forEach(t => { if (root.PARTS.LIST[t.type] && root.PARTS.LIST[t.type].stair) PL.item(g, t, { stroke: '#8d949a' }); });
      const el = t => (root.PARTS.LIST[t.type] || {}).g === '電気', lo = t => (root.PARTS.LIST[t.type] || {}).low;
      F.items.filter(lo).forEach(t => PL.item(g, t)); F.items.filter(t => !el(t) && !lo(t)).forEach(t => PL.item(g, t));
      F.items.filter(el).forEach(t => PL.item(g, t, { stroke: '#b3402e' }));
    }
    g.layer('KABE');
    D.rails.forEach(w => g.poly(wallQuad(w, -50, w.len + 50), { fill: '#fff', stroke: INK, w: 1 }));
    const col = w => w.h ? '#9a8f80' : w.kind === 'ext' ? '#2b3036' : '#4a5058';
    D.walls.filter(w => w.kind !== 'ext').concat(D.walls.filter(w => w.kind === 'ext')).forEach(w => C.solid(w).forEach(s => g.poly(wallQuad(w, s[0], s[1]), { fill: col(w), stroke: null, cad: 1, al: see === 1 ? 1 : .8 })));
    g.layer('TATEGU');
    D.opens.forEach(q => q.wall ? PL.open(g, q, INK) : (opt.edit && g.arc(q.o.x, q.o.y, 160, 0, 6.2832, { stroke: '#d0342c', fill: 'rgba(208,52,44,.2)', w: 2 })));
    g.layer('MOJI');
    if (opt.names !== false) F.rooms.forEach(r => {
      const inf = D.info.get(r.id); if (inf.area < 1e5) return;
      const p = inf.label, bb = C.bbox(r.p), w = bb[2] - bb[0], n = [...r.name].length, small = inf.area < 2.6e6;
      const sz = Math.min(small ? 190 : 270, Math.max(120, w * .82 / Math.max(2, n))), jo = inf.area / M2, sub = opt.area !== false && inf.area > 3e6 && !C.isOut(r) && C.ROOMS[r.type].k !== 'void';
      // 画面が小さいときは、部屋からはみ出す文字を縮め、それでも入らなければ省く
      const one = r.name + (Math.round(jo * 10) / 10) + '帖', on = [...one].length * .78;
      if (opt.edit && sub && w * g.S > on * 10.5 && (bb[3] - bb[1]) * g.S > 16) { g.text(one, p[0], p[1], { size: Math.min(300, w * .8 / on), halo: 'rgba(255,255,255,.85)', min: opt.minText }); return; }
      const wp = w * g.S, mt = opt.minText ? Math.min(opt.minText, wp * .94 / n) : 0, big = opt.minText ? wp > 66 && (bb[3] - bb[1]) * g.S > 30 : 1, two = sub && big;
      if (!opt.minText || mt >= 6.5 || sz * g.S >= 6.5) g.text(r.name, p[0], p[1] - (two ? Math.max(sz * .55, g.px(opt.minText ? 6 : 0)) : 0), { size: sz, bold: 1, halo: 'rgba(255,255,255,.85)', min: mt });
      if (two) g.text((Math.round(jo * 10) / 10) + '帖（' + (inf.area / 1e6).toFixed(1) + '㎡）', p[0], p[1] + Math.max(sz * .75, g.px(opt.minText ? 7 : 0)), { size: 165, halo: 'rgba(255,255,255,.85)', fill: '#4a5159', min: opt.minText ? opt.minText * .85 : 0 });
    });
    F.texts.forEach(t => g.text(t.s, t.x, t.y, { size: t.size || 220, fill: t.c || INK, halo: 'rgba(255,255,255,.8)' }));
    g.layer('SUNPO');
    F.dims.forEach(d => PL.dim(g, d.x1, d.y1, d.x2, d.y2, 0, '#1f5f8b'));
    if (opt.dims !== false) PL.autoDims(g, P, k);
    if (opt.notes !== false) PL.notes(g, F, opt.minText);
  };
  // --- 屋根伏図 --- 水色＝軒、緑＝けらば
  PL.roof = function (g, P, T, hot) {
    const ps = C.roofPieces(T), flat = P.roof.type === 'riku', key = q => q && q.side + Math.round(q.pl[2]);
    const at = (x, y) => ps.find(q => C.inside(q.poly, x, y));
    g.layer('YANE');
    for (const q of ps) {
      g.poly(q.poly, { fill: q.side === 'n' || q.side === 's' || flat ? '#fbfbfa' : '#eef8f8', stroke: null });
      if (flat) continue; const v = q.side === 'n' || q.side === 's', b = C.bbox(q.poly), a = v ? 0 : 1, c = 1 - a;
      for (let t = Math.ceil(b[a] / 227.5) * 227.5 + .1; t < b[a + 2]; t += 227.5) { const hits = []; q.poly.forEach((u, i) => { const w = q.poly[(i + 1) % q.poly.length]; if ((u[a] > t) !== (w[a] > t)) hits.push(u[c] + (w[c] - u[c]) * (t - u[a]) / (w[a] - u[a])); }); if (hits.length === 2) v ? g.line(t, hits[0], t, hits[1], { w: .7, stroke: '#8a9196' }) : g.line(hits[0], t, hits[1], t, { w: .7, stroke: '#4d9c9c' }); }
    }
    for (const q of ps) q.poly.forEach((u, i) => { // 面が変わる所だけ太線（棟・隅・谷・外周）
      const w = q.poly[(i + 1) % q.poly.length], l = Math.hypot(w[0] - u[0], w[1] - u[1]); if (l < 2) return; const dx = (w[0] - u[0]) / l, dy = (w[1] - u[1]) / l, n = Math.max(1, Math.ceil(l / 230)); let st = null;
      for (let j = 0; j <= n; j++) { const m = (j + .5) * l / n, x = u[0] + dx * m, y = u[1] + dy * m, on = j < n && key(at(x - dy * 8, y + dx * 8)) !== key(at(x + dy * 8, y - dx * 8)); if (on && st == null) st = j * l / n; if (!on && st != null) { g.line(u[0] + dx * st, u[1] + dy * st, u[0] + dx * j * l / n, u[1] + dy * j * l / n, { w: 2.2, stroke: INK }); st = null; } }
    });
    const edit = !['kata', 'riku'].includes(P.roof.type); T.edges.forEach(e => { const k = edit && T.gab[e.key]; g.line(e.x1, e.y1, e.x2, e.y2, { w: hot === e.key ? 6 : k ? 4 : 2.5, stroke: hot === e.key ? '#f0a020' : k ? '#22c55e' : '#3cc4d8' }); });
  };
  PL.dim = function (g, x1, y1, x2, y2, off, col) {
    const l = Math.hypot(x2 - x1, y2 - y1); if (l < 5) return;
    const dx = (x2 - x1) / l, dy = (y2 - y1) / l, nx = dy, ny = -dx, c = { w: .8, stroke: col || SUB };
    const a = [x1 + nx * off, y1 + ny * off], b = [x2 + nx * off, y2 + ny * off];
    g.line(a[0], a[1], b[0], b[1], c); g.arc(a[0], a[1], 32, 0, 6.2832, { fill: col || SUB, stroke: null }); g.arc(b[0], b[1], 32, 0, 6.2832, { fill: col || SUB, stroke: null });
    let r = Math.atan2(dy, dx); if (r > 1.58 || r <= -1.56) r += Math.PI; if (r > 3.2) r -= 6.2832;
    const s = l < 700 ? 130 : 170, lift = Math.max(s * .72, g.px(g.S < 1 ? 7 : 0)), up = Math.cos(r) * nx * 0 + 1;
    g.text(Math.round(l).toLocaleString(), (a[0] + b[0]) / 2 + Math.sin(r) * lift * up, (a[1] + b[1]) / 2 - Math.cos(r) * lift * up, { size: s, rot: r, fill: col || '#3e464d', min: l * g.S > 34 ? 9 : 0, halo: 'rgba(255,255,255,.8)' });
  };
  // 外側から見えている部屋の切れ目ごとの寸法＋全体の寸法
  PL.autoDims = function (g, P, k) {
    const rooms = P.floors[k].rooms.filter(r => !C.isOut(r)); if (!rooms.length) return;
    let b = [1e12, 1e12, -1e12, -1e12]; rooms.forEach(r => { const q = C.bbox(r.p); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; });
    const e = C.extent(P, k), xs = [], ys = []; rooms.forEach(r => r.p.forEach(q => { xs.push(q[0]); ys.push(q[1]); }));
    const u = a => a.sort((p, q) => p - q).filter((v, i, z) => !i || v - z[i - 1] > 1), X = u(xs), Y = u(ys);
    const brk = (A, B, flip, hor) => { const out = [A[0]]; let prev = null; for (let i = 0; i + 1 < A.length; i++) { const m = (A[i] + A[i + 1]) / 2; let hit = null; for (let j = 0; j + 1 < B.length && !hit; j++) { const jj = flip ? B.length - 2 - j : j, n = (B[jj] + B[jj + 1]) / 2; hit = hor ? C.topRoom(rooms, m, n) : C.topRoom(rooms, n, m); } if (i && hit !== prev) out.push(A[i]); prev = hit; } out.push(A[A.length - 1]); return out; };
    const rb = P.floors[k].rooms.reduce((a, r) => { const q = C.bbox(r.p); return [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]; }, b);
    const G = Math.max(420, g.px(15)), run = (v, f) => { for (let i = 0; i + 1 < v.length; i++) f(v[i], v[i + 1], 0); if (v.length > 2) f(v[0], v[v.length - 1], 1); };
    run(brk(X, Y, 0, 1), (p, q, t) => PL.dim(g, p, rb[1] - G * (1.3 + t), q, rb[1] - G * (1.3 + t), 0));
    run(brk(X, Y, 1, 1), (p, q, t) => PL.dim(g, p, rb[3] + G * (1.3 + t), q, rb[3] + G * (1.3 + t), 0));
    run(brk(Y, X, 0, 0), (p, q, t) => PL.dim(g, rb[0] - G * (1.2 + t), p, rb[0] - G * (1.2 + t), q, 0));
    run(brk(Y, X, 1, 0), (p, q, t) => PL.dim(g, rb[2] + G * (1.5 + t), p, rb[2] + G * (1.5 + t), q, 0));
    return e;
  };
  PL.compass = function (g, x, y, r, north) {
    const a = north * Math.PI / 180, R = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)];
    g.arc(x, y, r, 0, 6.2832, { w: 1, stroke: INK, fill: '#fff' }); g.poly([R(0, -r), R(r * .32, r * .5), R(0, r * .2)], { fill: INK, stroke: INK, w: 1 }); g.poly([R(0, -r), R(-r * .32, r * .5), R(0, r * .2)], { fill: '#fff', stroke: INK, w: 1 });
    const n = R(0, -r * 1.45); g.text('N', n[0], n[1], { size: r * .6, bold: 1 });
  };
  root.PLAN = PL;
})(window);
