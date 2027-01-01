// ===== マドリックス：計算（画面に依存しない） =====
// 単位は mm。x は右、y は下（平面図の見た目どおり）。部屋は後から描いたものが上に重なる。
(function (root) {
  'use strict';
  const C = {};

  // ---- 部屋の種類 ---- k: in=屋内 / out=屋外 / void=吹抜、floor=床材、fill=平面図の色、drop=床の下がり(mm)
  C.ROOMS = {
    ldk:    { n: 'LDK', g: '居室', fill: '#ffe0a3', floor: 'wood' },
    living: { n: 'リビング', g: '居室', fill: '#ffd59e', floor: 'wood' },
    dining: { n: 'ダイニング', g: '居室', fill: '#ffe98f', floor: 'wood' },
    kitchen:{ n: 'キッチン', g: '居室', fill: '#ffc9a3', floor: 'wood' },
    ima:    { n: '居間', g: '居室', fill: '#ffcf99', floor: 'wood' },
    shokudo:{ n: '食堂', g: '居室', fill: '#fff29a', floor: 'wood' },
    ld:     { n: 'LD', g: '居室', fill: '#ffdcb0', floor: 'wood' },
    dk:     { n: 'DK', g: '居室', fill: '#ffd3b0', floor: 'wood' },
    bed:    { n: '主寝室', g: '居室', fill: '#d9ccff', floor: 'wood' },
    room:   { n: '洋室', g: '居室', fill: '#cfe0ff', floor: 'wood' },
    kids:   { n: '子供室', g: '居室', fill: '#ffcfe3', floor: 'wood' },
    washitsu:{ n: '和室', g: '居室', fill: '#cdeb9b', floor: 'tatami' },
    butsuma:{ n: '仏間', g: '居室', fill: '#dfe39a', floor: 'tatami' },
    study:  { n: '書斎', g: '居室', fill: '#c6d4f7', floor: 'wood' },
    genkan: { n: '玄関', g: '通路・水回り', fill: '#f3c4b0', floor: 'tile', drop: 150 },
    hall:   { n: 'ホール', g: '通路・水回り', fill: '#fff3d1', floor: 'wood' },
    rouka:  { n: '廊下', g: '通路・水回り', fill: '#fff3d1', floor: 'wood' },
    kaidan: { n: '階段', g: '通路・水回り', fill: '#ffe3c2', floor: 'wood' },
    senmen: { n: '洗面脱衣室', g: '通路・水回り', fill: '#b5ecec', floor: 'cf' },
    bath:   { n: '浴室', g: '通路・水回り', fill: '#9fdcfa', floor: 'tile' },
    toilet: { n: 'トイレ', g: '通路・水回り', fill: '#c0f0dc', floor: 'cf' },
    kaji:   { n: '家事室', g: '通路・水回り', fill: '#c4e6ff', floor: 'cf' },
    engawa: { n: '縁側', g: '通路・水回り', fill: '#f7d79a', floor: 'wood' },
    nando:  { n: '納戸', g: '収納', fill: '#e3d5c6', floor: 'wood' },
    monoire:{ n: '物入', g: '収納', fill: '#e3d5c6', floor: 'wood' },
    shuno:  { n: '収納', g: '収納', fill: '#e3d5c6', floor: 'wood' },
    closet: { n: 'クローゼット', g: '収納', fill: '#ecd3ea', floor: 'wood' },
    wic:    { n: 'WIC', g: '収納', fill: '#ecd3ea', floor: 'wood' },
    oshiire:{ n: '押入', g: '収納', fill: '#ddd9b8', floor: 'wood' },
    pantry: { n: 'パントリー', g: '収納', fill: '#f4dcb4', floor: 'wood' },
    sic:    { n: 'シューズ収納', g: '収納', fill: '#ebcfc2', floor: 'tile', drop: 150 },
    tokonoma:{ n: '床の間', g: '収納', fill: '#e6cf8f', floor: 'wood' },
    doma:   { n: '土間', g: 'その他', fill: '#d6d3cc', floor: 'concrete', drop: 150 },
    garage: { n: '車庫', g: 'その他', fill: '#cfd6de', floor: 'concrete', drop: 150 },
    sun:    { n: 'サンルーム', g: 'その他', fill: '#e4f7a8', floor: 'tile' },
    fukinuke:{ n: '吹抜', g: 'その他', fill: '#ffffff', floor: 'none', k: 'void' },
    porch:  { n: 'ポーチ', g: '屋外', fill: '#f0d2c0', floor: 'tile', k: 'out', drop: 170 },
    balcony:{ n: 'バルコニー', g: '屋外', fill: '#c8ecd2', floor: 'concrete', k: 'out', drop: 50, rail: 1 },
    terrace:{ n: 'テラス', g: '屋外', fill: '#d5eec0', floor: 'tile', k: 'out', drop: 170 },
    deck:   { n: 'ウッドデッキ', g: '屋外', fill: '#eec892', floor: 'deck', k: 'out', drop: 60 }
  };
  C.FLOORS = { wood: 'フローリング', pine: 'パインの床', dark: '濃い木の床', white: '白い木の床', gray: 'グレーの木の床', tatami: '畳', tile: 'タイル', terra: 'テラコッタタイル', stone: '石目のタイル', cf: 'クッションフロア', carpet: 'カーペット', concrete: 'コンクリート', deck: 'デッキ材', none: '床なし' };
  C.isOut = r => !!r && (C.ROOMS[r.type] || {}).k === 'out';
  C.isIn = r => !!r && !C.isOut(r);

  // ---- 建具 ---- sill=床からの高さ、h=高さ
  C.OPENS = {
    hiki:   { n: '引違い窓', g: '窓', w: 1650, h: 1100, sill: 900, sym: 'slide', panes: 2, glass: 1 },
    hakidashi:{ n: '掃き出し窓', g: '窓', w: 1650, h: 2000, sill: 0, sym: 'slide', panes: 2, glass: 1 },
    haki4:  { n: '掃き出し窓(4枚)', g: '窓', w: 2550, h: 2000, sill: 0, sym: 'slide', panes: 4, glass: 1 },
    koshi:  { n: '小窓(引違い)', g: '窓', w: 750, h: 700, sill: 1300, sym: 'slide', panes: 2, glass: 1 },
    tate:   { n: 'たてすべり窓', g: '窓', w: 400, h: 1100, sill: 900, sym: 'case', glass: 1 },
    fix:    { n: 'FIX窓', g: '窓', w: 750, h: 1100, sill: 900, sym: 'fix', glass: 1 },
    taka:   { n: '高窓(横長)', g: '窓', w: 1650, h: 400, sill: 1700, sym: 'fix', glass: 1 },
    genkan: { n: '玄関ドア', g: '玄関', w: 900, h: 2300, sill: -150, sym: 'swing', ent: 1 },
    oyako:  { n: '親子ドア', g: '玄関', w: 1240, h: 2300, sill: -150, sym: 'oyako', ent: 1 },
    genhiki:{ n: '玄関引戸', g: '玄関', w: 1700, h: 2200, sill: -150, sym: 'slide', panes: 2, ent: 1 },
    katte:  { n: '勝手口', g: '玄関', w: 750, h: 2000, sill: 0, sym: 'swing', ent: 1 },
    shutter:{ n: 'シャッター', g: '玄関', w: 2600, h: 2200, sill: -150, sym: 'shut', ent: 1 },
    door:   { n: '片開き戸', g: '室内', w: 750, h: 2000, sill: 0, sym: 'swing' },
    ryou:   { n: '両開き戸', g: '室内', w: 1500, h: 2000, sill: 0, sym: 'double' },
    kata:   { n: '片引き戸', g: '室内', w: 750, h: 2000, sill: 0, sym: 'pocket' },
    hikido: { n: '引違い戸', g: '室内', w: 1650, h: 2000, sill: 0, sym: 'slide', panes: 2 },
    fusuma: { n: 'ふすま(2枚)', g: '室内', w: 1700, h: 1800, sill: 0, sym: 'slide', panes: 2, paper: 1 },
    fusuma4:{ n: 'ふすま(4枚)', g: '室内', w: 2600, h: 1800, sill: 0, sym: 'slide', panes: 4, paper: 1 },
    shoji:  { n: '障子(2枚)', g: '室内', w: 1650, h: 1800, sill: 0, sym: 'slide', panes: 2, paper: 2 },
    ori:    { n: '折れ戸', g: '室内', w: 1500, h: 2000, sill: 0, sym: 'fold' },
    kaiko:  { n: '開口(枠のみ)', g: '室内', w: 900, h: 2000, sill: 0, sym: 'open' },
    nuki:   { n: '壁なし', g: '室内', w: 910, h: 9999, sill: -150, sym: 'none' }
  };

  // 内窓（二重窓）を付けられるのは、ガラスの窓だけ。室内側の向き（壁の法線の＋側なら1）
  C.inSide = q => { const m = (q.s0 + q.s1) / 2, ps = q.wall.pieces || [], p = ps.find(v => v.s0 <= m && v.s1 >= m) || ps[0]; return !p || C.isIn(p.a) ? 1 : -1; };
  C.hasInn = o => !!(o.inn && C.OPENS[o.type].glass);
  // 内窓の開き方 o.ik とガラス o.ig（どちらも、なければおまかせ・指定なし）
  C.INN = { s2: '引違い2枚', s4: '引違い4枚', open: '開き窓', fix: 'FIX' }; C.INNG = { single: '単板ガラス', pair: '複層ガラス', lowe: 'Low-E複層ガラス', vac: '真空ガラス' };
  const has = (L, k) => Object.prototype.hasOwnProperty.call(L, k);
  C.innKind = o => has(C.INN, o.ik) ? o.ik : (o.n || C.OPENS[o.type].panes) === 4 ? 's4' : o.w < 600 ? 'open' : 's2';
  C.innName = o => `内窓（${C.INN[C.innKind(o)]}${has(C.INNG, o.ig) ? '・' + C.INNG[o.ig] : ''}）`;
  C.setInn = (o, k, g) => { o.inn = 1; if (has(C.INN, k)) o.ik = k; else delete o.ik; if (has(C.INNG, g)) o.ig = g; else delete o.ig; }; C.offInn = o => { delete o.inn; delete o.ik; delete o.ig; };
  C.uid = () => Math.random().toString(36).slice(2, 9);
  C.newProject = function (name) {
    return {
      v: 1, id: C.uid(), name: name || '新しい間取り', module: 910, snap: 2, grid: 0,
      ceil: 2420, floorH: 2900, base: 500, north: 0, site: 0,
      roof: { type: 'yose', pitch: 4, eave: 600, kera: 600, gab: {}, dir: 'auto', color: '#c2573a' },
      look: { ext: '#fbe7b8', extMat: 'siding', sash: '#3a3d40', door: '#2f7f78', inDoor: '#c9a26d', wall: '#f7f4ee', sty: '' },
      floors: [C.newFloor(), C.newFloor()], under: null, memo: ''
    };
  };
  C.newFloor = () => ({ rooms: [], opens: [], items: [], walls: [], texts: [], dims: [], notes: [], pens: [] });
  // 工事内容の書き込み
  C.NOTES = { del: { n: '撤去', c: '#d92d20' }, add: { n: '新設', c: '#1769d2' }, chg: { n: '交換', c: '#d97000' }, fix: { n: '補修', c: '#15803d' }, memo: { n: 'メモ', c: '#7a3fb0' } };
  C.noteText = o => (o.kind === 'memo' ? '' : C.NOTES[o.kind].n + '：') + o.s;
  // 書き込みの枠。mn＝文字の最小の大きさ（mm）
  C.noteBox = (o, mn) => { const z = Math.max(o.size || 200, mn || 0), ls = []; for (const s of C.noteText(o).split('\n')) { let l = '', w = 0; for (const c of s) { const v = c.charCodeAt(0) < 256 ? .56 : 1; if (w + v > 15) { ls.push([l, w]); l = ''; w = 0; } l += c; w += v; } ls.push([l, w]); } const w = Math.max(1, ...ls.map(q => q[1])) * z + z * .9, h = ls.length * z * 1.35 + z * .5; return { x0: o.x - w / 2, y0: o.y - h / 2, x1: o.x + w / 2, y1: o.y + h / 2, z, ls: ls.map(q => q[0]) }; };

  // ---- 基本の図形 ----
  C.rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  C.bbox = function (p) {
    let a = 1e12, b = 1e12, c = -1e12, d = -1e12;
    for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); }
    return [a, b, c, d];
  };
  C.area = function (p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  };
  C.inside = function (p, x, y) {
    let r = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i], b = p[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) r = !r;
    }
    return r;
  };
  C.segDist = function (x, y, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l)) : 0;
    return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
  };
  C.isRect = p => p.length === 4 && p.every((a, i) => { const b = p[(i + 1) % 4]; return Math.abs(a[0] - b[0]) < .5 || Math.abs(a[1] - b[1]) < .5; });
  C.topRoom = function (rooms, x, y) {
    for (let i = rooms.length - 1; i >= 0; i--) if (C.inside(rooms[i].p, x, y)) return rooms[i];
    return null;
  };

  // 多角形から、上に重なる多角形を引いた残りを台形に分ける
  C.traps = function (poly, subs) {
    const bb = C.bbox(poly);
    subs = (subs || []).filter(s => { const b = C.bbox(s); return b[0] < bb[2] && b[2] > bb[0] && b[1] < bb[3] && b[3] > bb[1]; });
    const all = [poly].concat(subs), ed = all.map(p => p.map((a, i) => [a, p[(i + 1) % p.length]]));
    let ys = []; all.forEach(p => p.forEach(q => ys.push(q[1])));
    for (let i = 0; i < ed.length; i++) for (let j = i + 1; j < ed.length; j++) for (const e of ed[i]) for (const f of ed[j]) {
      const ax = e[1][0] - e[0][0], ay = e[1][1] - e[0][1], bx = f[1][0] - f[0][0], by = f[1][1] - f[0][1], d = ax * by - ay * bx;
      if (Math.abs(d) < 1e-6) continue;
      const t = ((f[0][0] - e[0][0]) * by - (f[0][1] - e[0][1]) * bx) / d, u = ((f[0][0] - e[0][0]) * ay - (f[0][1] - e[0][1]) * ax) / d;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) ys.push(e[0][1] + t * ay);
    }
    ys = ys.filter(y => y >= bb[1] - .01 && y <= bb[3] + .01).sort((a, b) => a - b).filter((y, i, a) => !i || y - a[i - 1] > .05);
    const xat = (e, y) => { const a = e[0], b = e[1]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); };
    const spans = (es, y) => {
      const r = es.filter(e => (e[0][1] > y) !== (e[1][1] > y)).map(e => ({ e, x: xat(e, y) })).sort((a, b) => a.x - b.x), o = [];
      for (let i = 0; i + 1 < r.length; i += 2) o.push([r[i], r[i + 1]]);
      return o;
    };
    const out = [];
    for (let i = 0; i + 1 < ys.length; i++) {
      const y0 = ys[i], y1 = ys[i + 1], ym = (y0 + y1) / 2;
      let iv = spans(ed[0], ym);
      for (let s = 1; s < ed.length; s++) for (const c of spans(ed[s], ym)) {
        const nx = [];
        for (const v of iv) {
          if (c[1].x <= v[0].x || c[0].x >= v[1].x) { nx.push(v); continue; }
          if (c[0].x > v[0].x + .01) nx.push([v[0], c[0]]);
          if (c[1].x < v[1].x - .01) nx.push([c[1], v[1]]);
        }
        iv = nx;
      }
      for (const v of iv) out.push([[xat(v[0].e, y0), y0], [xat(v[1].e, y0), y0], [xat(v[1].e, y1), y1], [xat(v[0].e, y1), y1]]);
    }
    return out;
  };

  // ---- 壁を部屋の形から自動で作る ----
  C.T_EXT = 160; C.T_INT = 120;
  C.derive = function (P, k) {
    const F = P.floors[k], rooms = F.rooms, lines = new Map(), edges = [];
    for (const r of rooms) for (let i = 0; i < r.p.length; i++) {
      const a = r.p[i], b = r.p[(i + 1) % r.p.length];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); if (l < 1) continue;
      dx /= l; dy /= l;
      if (dx < -1e-4 || (Math.abs(dx) <= 1e-4 && dy < 0)) { dx = -dx; dy = -dy; }
      if (Math.abs(dx) < 1e-4) { dx = 0; dy = 1; } if (Math.abs(dy) < 1e-4) { dx = 1; dy = 0; }
      const nx = -dy, ny = dx, off = a[0] * nx + a[1] * ny, ta = a[0] * dx + a[1] * dy, tb = b[0] * dx + b[1] * dy;
      const e = { dx, dy, nx, ny, off, t0: Math.min(ta, tb), t1: Math.max(ta, tb), a, b };
      edges.push(e);
      const ka = Math.round(Math.atan2(dy, dx) * 2000); let key = null;
      for (const q of [0, -1, 1]) { const t = ka + '/' + (Math.round(off) + q); if (lines.has(t)) { key = t; break; } }
      if (!key) { key = ka + '/' + Math.round(off); lines.set(key, []); }
      lines.get(key).push(e);
    }
    const walls = [], rails = [];
    for (const es of lines.values()) {
      const L = es[0]; let ts = [];
      es.forEach(e => ts.push(e.t0, e.t1));
      for (const f of edges) {
        const da = f.a[0] * L.nx + f.a[1] * L.ny - L.off, db = f.b[0] * L.nx + f.b[1] * L.ny - L.off;
        if (Math.abs(da - db) < 1 || Math.min(da, db) > .5 || Math.max(da, db) < -.5) continue;
        const u = da / (da - db); ts.push((f.a[0] + (f.b[0] - f.a[0]) * u) * L.dx + (f.a[1] + (f.b[1] - f.a[1]) * u) * L.dy);
      }
      ts = ts.sort((a, b) => a - b).filter((t, i, a) => !i || t - a[i - 1] > .6);
      let cur = null;
      for (let i = 0; i + 1 < ts.length; i++) {
        const t0 = ts[i], t1 = ts[i + 1], tm = (t0 + t1) / 2;
        if (!es.some(e => e.t0 < tm && e.t1 > tm)) { cur = null; continue; }
        const mx = L.nx * L.off + L.dx * tm, my = L.ny * L.off + L.dy * tm;
        const a = C.topRoom(rooms, mx + L.nx * 4, my + L.ny * 4), b = C.topRoom(rooms, mx - L.nx * 4, my - L.ny * 4);
        let kind = null;
        if (a !== b) {
          const ia = C.isIn(a), ib = C.isIn(b);
          if (ia && ib) kind = 'int'; else if (ia || ib) kind = 'ext';
          else { const o = a || b; if (!(a && b) && C.ROOMS[o.type] && C.ROOMS[o.type].rail) kind = 'rail'; }
        }
        if (!kind) { cur = null; continue; }
        if (!cur || cur.kind !== kind) {
          cur = { kind, dx: L.dx, dy: L.dy, nx: L.nx, ny: L.ny, x1: L.nx * L.off + L.dx * t0, y1: L.ny * L.off + L.dy * t0, t0, T: kind === 'ext' ? C.T_EXT : kind === 'int' ? C.T_INT : 100, pieces: [] };
          (kind === 'rail' ? rails : walls).push(cur);
        }
        cur.pieces.push({ s0: t0 - cur.t0, s1: t1 - cur.t0, a, b });
        cur.len = t1 - cur.t0; cur.x2 = cur.x1 + L.dx * cur.len; cur.y2 = cur.y1 + L.dy * cur.len;
      }
    }
    for (const m of F.walls) {
      let x1 = m.x1, y1 = m.y1, x2 = m.x2, y2 = m.y2;
      if (x2 < x1 - .1 || (Math.abs(x1 - x2) < .1 && y2 < y1)) { [x1, x2] = [x2, x1];[y1, y2] = [y2, y1]; }
      const len = Math.hypot(x2 - x1, y2 - y1); if (len < 1) continue;
      const dx = (x2 - x1) / len, dy = (y2 - y1) / len, nx = -dy, ny = dx, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const a = C.topRoom(rooms, mx + nx * 90, my + ny * 90), b = C.topRoom(rooms, mx - nx * 90, my - ny * 90);
      walls.push({ kind: 'free', id: m.id, h: m.h || 0, dx, dy, nx, ny, x1, y1, x2, y2, len, T: m.t || C.T_INT, pieces: [{ s0: 0, s1: len, a, b }] });
    }
    for (const w of walls) { w.opens = []; w.ext0 = w.ext1 = w.kind === 'free' ? 0 : w.kind === 'ext' ? w.T / 2 : w.T / 2 - 2; }
    const opens = [];
    for (const o of F.opens) {
      let best = null, bd = 40;
      for (const w of walls) {
        if (o.a != null && Math.abs(Math.sin(o.a - Math.atan2(w.dy, w.dx))) > .05) continue;
        const s = (o.x - w.x1) * w.dx + (o.y - w.y1) * w.dy, d = Math.abs((o.x - w.x1) * w.nx + (o.y - w.y1) * w.ny);
        if (d < bd && s > -1 && s < w.len + 1) { bd = d; best = { w, s }; }
      }
      const q = { o, wall: best && best.w, s: best ? best.s : 0 };
      if (best) {
        q.s0 = Math.max(0, best.s - o.w / 2); q.s1 = Math.min(best.w.len, best.s + o.w / 2);
        best.w.opens.push(q);
        if (o.type === 'nuki') { if (q.s0 < 2) best.w.ext0 = 0; if (q.s1 > best.w.len - 2) best.w.ext1 = 0; }
      }
      opens.push(q);
    }
    walls.forEach(w => w.opens.sort((a, b) => a.s0 - b.s0)); const cleared = C.stairOpen ? C.stairOpen(P, k, walls) : [];
    const info = new Map();
    rooms.forEach((r, i) => {
      const tr = C.traps(r.p, rooms.slice(i + 1).map(q => q.p));
      info.set(r.id, { traps: tr, area: tr.reduce((s, t) => s + C.area(t), 0), label: C.labelPos(r, tr) });
    });
    return { walls, rails, opens, info, cleared };
  };
  // 名前を置く場所：見えている範囲のいちばん広いところ
  C.labelPos = function (r, traps) {
    if (!traps.length) { const b = C.bbox(r.p); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
    const whole = traps.reduce((s, t) => s + C.area(t), 0), b = C.bbox(r.p);
    if (C.isRect(r.p) && Math.abs(whole - C.area(r.p)) < 10) return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    let best = traps[0], ba = 0;
    for (const t of traps) { const a = C.area(t), q = C.bbox(t), m = Math.min(q[2] - q[0], (q[3] - q[1]) * 2); if (a * m > ba) { ba = a * m; best = t; } }
    return [(best[0][0] + best[1][0] + best[2][0] + best[3][0]) / 4, (best[0][1] + best[2][1]) / 2];
  };

  // 壁の実体がある区間（建具で抜けた所を除く）
  C.solid = function (w) {
    const out = []; let s = -w.ext0;
    for (const q of w.opens) { if (q.o.under >= 1000) continue; if (q.s0 > s + 1) out.push([s, q.s0]); s = Math.max(s, q.s1); }
    if (w.len + w.ext1 > s + 1 && !(w.opens.length && w.ext1 && s >= w.len && w.opens[w.opens.length - 1].o.type === 'nuki')) out.push([s, w.len + w.ext1]);
    return out;
  };

  // ---- 畳の敷き方（祝儀敷き） ---- 単位はモジュール
  C.tatami = function (r, M) {
    if (!C.isRect(r.p)) return [];
    const b = C.bbox(r.p), W = (b[2] - b[0]) / M, H = (b[3] - b[1]) / M, near = (a, c) => Math.abs(a - c) < .06;
    const LAY = {
      '3x2': [[0, 0, 1, 2], [1, 0, 2, 1], [1, 1, 2, 1]],
      '3x3': [[0, 0, 2, 1], [2, 0, 1, 2], [1, 2, 2, 1], [0, 1, 1, 2], [1, 1, 1, 1]],
      '4x3': [[0, 0, 1, 2], [1, 0, 2, 1], [1, 1, 2, 1], [3, 0, 1, 2], [0, 2, 2, 1], [2, 2, 2, 1]],
      '4x4': [[0, 0, 2, 1], [2, 0, 2, 1], [3, 1, 1, 2], [2, 3, 2, 1], [0, 3, 2, 1], [0, 1, 1, 2], [1, 1, 2, 1], [1, 2, 2, 1]]
    };
    let out = [];
    for (const key in LAY) {
      const [a, c] = key.split('x').map(Number);
      if (near(W, a) && near(H, c)) out = LAY[key];
      else if (near(W, c) && near(H, a)) out = LAY[key].map(m => [m[1], m[0], m[3], m[2]]);
      if (out.length) break;
    }
    if (!out.length) {
      const hor = W >= H, A = hor ? W : H, B = hor ? H : W; out = [];
      for (let j = 0, v = 0; j < B - .05; j++, v++) for (let i = v % 2 ? -1 : 0; i < A - .05; i += 2) {
        const x0 = Math.max(0, i), x1 = Math.min(A, i + 2), y1 = Math.min(B, j + 1); if (x1 - x0 < .05) continue;
        out.push(hor ? [x0, j, x1 - x0, y1 - j] : [j, x0, y1 - j, x1 - x0]);
      }
    }
    return out.map(m => [b[0] + m[0] * M, b[1] + m[1] * M, m[2] * M, m[3] * M]);
  };

  // ---- 集計 ----
  C.summary = function (P) {
    const M2 = P.module * P.module * 2 / 1e6, fl = [], opens = {}, polys = []; let total = 0;
    P.floors.forEach((F, k) => {
      const D = C.derive(P, k), rs = []; let a = 0, out = 0;
      for (const r of F.rooms) {
        const ar = D.info.get(r.id).area / 1e6, k2 = (C.ROOMS[r.type] || {}).k;
        let peri = 0, wall = 0;
        for (const w of D.walls) for (const p of w.pieces) for (const side of ['a', 'b']) if (p[side] === r) {
          let len = p.s1 - p.s0, op = 0;
          const h = w.h || r.ch || P.ceil; let skirt = len;
          for (const q of w.opens) {
            const c = Math.min(p.s1, q.s1) - Math.max(p.s0, q.s0); if (c <= 0) continue;
            op += c * Math.max(0, Math.min(h, q.o.sill + q.o.h) - Math.max(0, q.o.sill));
            if (q.o.sill <= 0) skirt -= c;
          }
          peri += skirt; wall += len * h - op;
        }
        rs.push({ r, area: ar, jo: ar / M2, kind: k2 || 'in', peri: peri / 1000, wall: Math.max(0, wall) / 1e6 });
        if (k2 === 'out') out += ar; else if (k2 !== 'void') a += ar;
        if (k2 !== 'out') polys.push(r.p);
      }
      total += a; fl.push({ rooms: rs, area: a, out });
      for (const q of D.opens) {
        const o = q.o; if (o.type === 'nuki' || !q.wall) continue;
        const key = [o.type, o.w, o.h, o.sill, o.n || '', C.hasInn(o) ? C.innName(o) : ''].join('/');
        (opens[key] = opens[key] || { o, n: 0, by: {} }).n++; opens[key].by[k] = (opens[key].by[k] || 0) + 1;
      }
    });
    let foot = 0; polys.forEach((p, i) => C.traps(p, polys.slice(i + 1)).forEach(t => foot += C.area(t) / 1e6));
    return { floors: fl, total, foot, opens: Object.values(opens).sort((a, b) => Object.keys(C.OPENS).indexOf(a.o.type) - Object.keys(C.OPENS).indexOf(b.o.type) || b.o.w - a.o.w) };
  };
  C.extent = function (P, k) {
    let b = [1e12, 1e12, -1e12, -1e12]; const add = p => { const q = C.bbox(p); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; };
    P.floors.forEach((F, i) => {
      if (k != null && i !== k) return;
      F.rooms.forEach(r => add(r.p));
      F.items.forEach(t => { const r = Math.abs(Math.sin(t.r * Math.PI / 180)) > .7, w = (r ? t.d : t.w) / 2, d = (r ? t.w : t.d) / 2; add([[t.x - w, t.y - d], [t.x + w, t.y + d]]); });
      F.walls.forEach(w => add([[w.x1, w.y1], [w.x2, w.y2]]));
      (F.notes || []).forEach(o => { const q = C.noteBox(o); add([[q.x0, q.y0], [q.x1, q.y1]]); if (o.tx != null) add([[o.tx, o.ty]]); }); (F.pens || []).forEach(o => add(o.p));
    });
    return b[0] > b[2] ? null : b;
  };

  // ---- 屋根用：床のある升目と、その中に入る長方形 ----
  C.cells = function (P) {
    let xs = [], ys = [];
    P.floors.forEach(F => F.rooms.forEach(r => r.p.forEach(q => { xs.push(q[0]); ys.push(q[1]); })));
    const u = a => a.sort((p, q) => p - q).filter((v, i, z) => !i || v - z[i - 1] > 1);
    xs = u(xs); ys = u(ys);
    const at = P.floors.map(F => ys.slice(1).map((_, j) => xs.slice(1).map((_, i) => {
      const r = C.topRoom(F.rooms, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2); return !r ? 0 : C.isOut(r) ? 2 : 1;
    })));
    const roofs = P.floors.map((_, k) => at[k].map((row, j) => row.map((v, i) => v === 1 && !(at[k + 1] && at[k + 1][j][i]))));
    return { xs, ys, at, roofs };
  };
  C.maxRects = function (g) {
    const H = g.length, W = H ? g[0].length : 0, S = Array.from({ length: H + 1 }, () => new Array(W + 1).fill(0)), out = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) S[j + 1][i + 1] = S[j][i + 1] + S[j + 1][i] - S[j][i] + (g[j][i] ? 1 : 0);
    const full = (a, b, c, d) => a >= 0 && b >= 0 && c <= W && d <= H && S[d][c] - S[b][c] - S[d][a] + S[b][a] === (c - a) * (d - b);
    for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) if (g[b][a]) for (let d = b + 1; d <= H; d++) for (let c = a + 1; c <= W; c++) {
      if (!full(a, b, c, d)) break;
      if (!full(a - 1, b, c, d) && !full(a, b - 1, c, d) && !full(a, b, c + 1, d) && !full(a, b, c, d + 1)) out.push([a, b, c, d]);
    }
    return out;
  };
  // 重ならない長方形に分ける（大きい順）
  C.split = function (g, xs, ys, fat) {
    g = g.map(r => r.slice()); const out = [], A = r => { const w = xs[r[2]] - xs[r[0]], h = ys[r[3]] - ys[r[1]]; return w * h * (fat ? Math.min(w, h) : 1); };
    for (let n = 0; n < 60; n++) {
      const m = C.maxRects(g); if (!m.length) break;
      m.sort((a, b) => A(b) - A(a)); const r = m[0]; out.push(r);
      for (let j = r[1]; j < r[3]; j++) for (let i = r[0]; i < r[2]; i++) g[j][i] = false;
    }
    return out;
  };

  // ---- 最上階の屋根 ----
  // 屋根の高さ＝「軒」の辺からの距離×勾配の、いちばん低いもの。「けらば」の辺は高さに関わらない。
  // 全部が軒なら寄棟、向かい合う2辺がけらばなら切妻になる。L字などは、入る長方形ごとに作って高い方を見せる
  const cutBy = (p, f) => { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], u = f(a), v = f(b); if (u >= 0) o.push(a); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const t = u / (u - v); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
  C.roofTop = function (P, G) {
    G = G || C.cells(P); let k = P.floors.length - 1; while (k > 0 && !G.at[k].some(r => r.includes(1))) k--;
    const g = G.roofs[k]; if (!g || !g.some(r => r.some(v => v))) return null;
    const { xs, ys } = G, R = P.roof, p = R.pitch / 10, mm = r => [xs[r[0]], ys[r[1]], xs[r[2]], ys[r[3]]], sp = C.split(g, xs, ys, 1), own = {}, edges = [];
    const inn = (i, j) => !!(g[j] && g[j][i]), N = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
    const side = (r, s) => { const o = []; if (s === 'n' || s === 's') for (let i = r[0]; i < r[2]; i++) o.push([i, s === 'n' ? r[1] : r[3] - 1]); else for (let j = r[1]; j < r[3]; j++) o.push([s === 'w' ? r[0] : r[2] - 1, j]); return o.filter(c => !inn(c[0] + N[s][0], c[1] + N[s][1])); };
    const seg = (c, s) => s === 'n' ? [xs[c[0]], ys[c[1]], xs[c[0] + 1], ys[c[1]]] : s === 's' ? [xs[c[0]], ys[c[1] + 1], xs[c[0] + 1], ys[c[1] + 1]] : s === 'w' ? [xs[c[0]], ys[c[1]], xs[c[0]], ys[c[1] + 1]] : [xs[c[0] + 1], ys[c[1]], xs[c[0] + 1], ys[c[1] + 1]];
    sp.forEach((r, n) => { for (const s of 'nsew') { let last = null; for (const c of side(r, s)) { own[c + s] = n + s; const q = seg(c, s); if (last && last.x2 === q[0] && last.y2 === q[1]) { last.x2 = q[2]; last.y2 = q[3]; } else edges.push(last = { key: n + s, side: s, x1: q[0], y1: q[1], x2: q[2], y2: q[3] }); } } });
    // 切妻を選んだときに、けらばになる辺
    const auto = {}, done = [];
    sp.forEach((c, n) => {
      const r = mm(c); let host = null, sd = '', bl = 0;
      for (const h of done) { const ox = Math.min(r[2], h.r[2]) - Math.max(r[0], h.r[0]), oy = Math.min(r[3], h.r[3]) - Math.max(r[1], h.r[1]); for (const q of [[Math.abs(r[1] - h.r[3]) < 1 ? ox : 0, 'n'], [Math.abs(r[3] - h.r[1]) < 1 ? ox : 0, 's'], [Math.abs(r[0] - h.r[2]) < 1 ? oy : 0, 'w'], [Math.abs(r[2] - h.r[0]) < 1 ? oy : 0, 'e']]) if (q[0] > bl + 1) { bl = q[0]; sd = q[1]; host = h; } }
      const W = r[2] - r[0], H = r[3] - r[1], ns = sd === 'n' || sd === 's'; let dir;
      if (!host) { dir = n || !['x', 'y'].includes(R.dir) ? (W >= H ? 'x' : 'y') : R.dir; for (const s of dir === 'x' ? 'we' : 'ns') auto[n + s] = 1; }
      else if (ns && host.dir === 'x' && bl > host.r[3] - host.r[1] + H) { dir = 'x'; auto[n + 'w'] = auto[n + 'e'] = 1; }
      else if (!ns && host.dir === 'y' && bl > host.r[2] - host.r[0] + W) { dir = 'y'; auto[n + 'n'] = auto[n + 's'] = 1; }
      else { dir = ns ? 'y' : 'x'; auto[n + { n: 's', s: 'n', w: 'e', e: 'w' }[sd]] = 1; }
      done.push({ r, dir });
    });
    const gab = R.type === 'kiri' ? auto : R.type === 'free' ? R.gab || {} : {}, all = sp.map(mm), bb = C.bbox(all.flatMap(r => [[r[0], r[1]], [r[2], r[3]]]));
    const DS = { n: r => [0, 1, -r[1]], s: r => [0, -1, r[3]], w: r => [1, 0, -r[0]], e: r => [-1, 0, r[2]] }, val = (d, q) => d[0] * q[0] + d[1] * q[1] + d[2], rects = [];
    const grow = (r, f) => C.rect(r[0] - f('w'), r[1] - f('n'), r[2] - r[0] + f('w') + f('e'), r[3] - r[1] + f('n') + f('s'));
    if (R.type === 'kata' || R.type === 'riku') {
      const low = 'nsew'.includes(R.dir) ? R.dir : 's', flat = R.type === 'riku';
      sp.forEach((c, n) => { const r = all[n]; rects.push({ r, gs: [], faces: [{ side: flat ? '' : low, pl: flat ? [0, 0, 0] : DS[low](bb).map(v => v * p), poly: grow(r, s => side(c, s).length ? (flat ? 90 : R.eave) : 0) }] }); });
    } else {
      let m = C.maxRects(g); const sh = r => { r = mm(r); return Math.min(r[2] - r[0], r[3] - r[1]); }, ms = Math.max(...m.map(sh));
      m = m.filter(r => sh(r) > Math.min(1000, ms - 1) || sp.some(s => s.join() === r.join()));
      for (const c of m) {
        const r = mm(c); let gs = [...'nsew'].filter(s => { const q = side(c, s); return q.length && q.every(a => gab[own[a + s]]); }); if (gs.length === 4) gs = [];
        const ev = [...'nsew'].filter(s => !gs.includes(s)), full = grow(r, s => gs.includes(s) ? (R.kera == null ? R.eave : R.kera) : R.eave), faces = [];
        for (const s of ev) { const d = DS[s](r); let q = full; for (const t of ev) if (t !== s) { const e = DS[t](r); q = cutBy(q, a => val(e, a) - val(d, a)); } if (q.length > 2 && C.area(q) > 100) faces.push({ side: s, pl: d.map(v => v * p), poly: q }); }
        rects.push({ r, gs, ev, faces });
      }
    }
    return { k, edges, gab, auto, rects, p, z: (f, q) => val(f.pl, q) };
  };
  // 真上から見えている屋根の面だけにする（屋根伏図用）
  C.roofPieces = function (T) {
    const fs = T.rects.flatMap((r, i) => r.faces.map(f => ({ side: f.side, pl: f.pl, poly: f.poly, i }))), out = [];
    fs.forEach((a, n) => {
      let ps = [a.poly];
      fs.forEach((b, m) => {
        if (a.i === b.i) return; const d = [0, 1, 2].map(i => b.pl[i] - a.pl[i]), flat = Math.abs(d[0]) + Math.abs(d[1]) < 1e-9; if (flat && (d[2] < -.5 || (d[2] < .5 && m > n))) return;
        let c = b.poly; if (!flat) c = cutBy(c, q => d[0] * q[0] + d[1] * q[1] + d[2] - .01); if (c.length < 3 || C.area(c) < 50) return;
        let sg = 0; for (let i = 0; i < c.length; i++) { const q = c[i], r = c[(i + 1) % c.length]; sg += q[0] * r[1] - r[0] * q[1]; }
        const nx = []; for (let q of ps) { for (let i = 0; i < c.length && q.length > 2; i++) { const u = c[i], v = c[(i + 1) % c.length], f = w => ((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])) * Math.sign(sg); const o = cutBy(q, w => -f(w)); if (o.length > 2 && C.area(o) > 50) nx.push(o); q = cutBy(q, f); } }
        ps = nx;
      });
      ps.forEach(poly => out.push({ side: a.side, pl: a.pl, poly }));
    });
    return out;
  };

  // 図面全体を右に90°回す（原点まわり＝マス目はずれない）。hs=下図の id→縦横比（高さ÷幅）、ren=回した後の下図の id
  C.turn = function (P, hs, ren) {
    const Z = v => Math.round(v * 1000) / 1000 || 0, R = (x, y) => [Z(-y), Z(x)], one = Q => {
      const old = Q.floors.map((F, i) => C.derive(Q, i).opens.map(q => { const w = q.wall, o = q.o, a = w ? w : { dx: Math.cos(o.a || 0), dy: Math.sin(o.a || 0), nx: 0, ny: 0 }, s = o.fu ? -1 : 1, t = o.fv ? -1 : 1; return [o, [-a.dy * s, a.dx * s], [-a.ny * t, a.nx * t]]; })), T0 = C.roofTop(Q);
      const marks = T0 ? T0.edges.filter(e => T0.gab[e.key]).map(e => ({ s: { n: 'e', e: 's', s: 'w', w: 'n' }[e.side], m: R((e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2) })) : [], ax = T0 && (T0.auto['0w'] || T0.auto['0e']) ? 'x' : 'y';
      for (const F of Q.floors) {
        for (const r of F.rooms.concat(F.pens || [])) r.p = r.p.map(q => R(q[0], q[1]));
        for (const o of F.opens.concat(F.items, F.texts, F.notes || [])) { [o.x, o.y] = R(o.x, o.y); if (o.tx != null) [o.tx, o.ty] = R(o.tx, o.ty); }
        for (const r of F.rooms) if (r.aw) r.aw.s = { n: 'e', e: 's', s: 'w', w: 'n' }[r.aw.s];
        for (const o of F.items) o.r = (o.r + 90) % 360;
        for (const o of F.walls.concat(F.dims)) { [o.x1, o.y1] = R(o.x1, o.y1); [o.x2, o.y2] = R(o.x2, o.y2); }
        for (const o of F.opens) o.a = Math.atan2(Math.cos(o.a || 0), -Math.sin(o.a || 0));
        const u = F.under; if (u) { const h = u.w * (hs[u.id] || 1); F.under = Object.assign({}, u, { id: ren[u.id] || u.id, x: Z(-(u.y + h)), y: u.x, w: h }); }
      }
      // 建具の吊元と開く側は、壁の向きの数え方が変わっても同じ見た目になるように付け直す
      old.forEach((l, i) => { const m = new Map(C.derive(Q, i).opens.map(q => [q.o, q.wall])); for (const [o, u, n] of l) { const w = m.get(o); if (!w) continue; o.a = Math.atan2(w.dy, w.dx); o.fu = u[0] * w.dx + u[1] * w.dy < 0 ? 1 : 0; o.fv = n[0] * w.nx + n[1] * w.ny < 0 ? 1 : 0; } });
      const f = Q.roof; f.dir = f.type === 'kata' && !'nsew'.includes(f.dir) ? 'w' : { n: 'e', e: 's', s: 'w', w: 'n', x: 'y', y: 'x' }[f.dir] || f.dir;
      if (T0 && f.type === 'free') { const T = C.roofTop(Q); f.gab = {}; if (T) T.edges.forEach(e => { if (marks.some(m => m.s === e.side && C.segDist(m.m[0], m.m[1], e.x1, e.y1, e.x2, e.y2) < 2)) f.gab[e.key] = 1; }); }
      else if (T0 && f.type === 'kiri') { const T = C.roofTop(Q), b = ax === 'x' ? 'y' : 'x'; if (T && (T.auto['0w'] || T.auto['0e'] ? 'x' : 'y') !== b) f.dir = b; }
    };
    one(P); if (P.reno) one(Object.assign({}, P, P.reno.other, { reno: null })); P.north = (P.north + 90) % 360; return P;
  };

  // 太陽の向き（緯度38.8度＝栗駒あたり）。平面図の x,y と高さ z
  C.sun = function (north, season, hour) {
    const R = Math.PI / 180, ph = 38.8 * R, de = ({ summer: 23.4, mid: 0, winter: -23.4 })[season] * R, h = (hour - 12) * 15 * R;
    const alt = Math.asin(Math.sin(ph) * Math.sin(de) + Math.cos(ph) * Math.cos(de) * Math.cos(h));
    const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(ph) - Math.tan(de) * Math.cos(ph)), n = north * R;
    const S = [-Math.sin(n), Math.cos(n)], W = [-Math.cos(n), -Math.sin(n)], c = Math.cos(alt);
    return { x: (S[0] * Math.cos(az) + W[0] * Math.sin(az)) * c, y: (S[1] * Math.cos(az) + W[1] * Math.sin(az)) * c, z: Math.sin(alt), alt: alt / R };
  };
  root.CORE = C;
})(typeof window !== 'undefined' ? window : globalThis);
