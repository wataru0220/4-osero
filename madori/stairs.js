// ===== 階段：多角形から段を作り、上り下りの邪魔になる壁を開ける（画面に依存しない） =====
// 階段の部屋 r.st = { n:角の数, s:[辺,始,終], e:[辺,始,終], k:段数 }（s=上り口、e=上がりきり。なければ自動）、r.keep=1 で壁を残す
(function (root) {
  'use strict';
  const C = root.CORE, memo = new Map(), lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const at = (p, q, i) => lerp(p[q[0]], p[(q[0] + 1) % p.length], q[i]);
  C.segOf = (p, q) => [at(p, q, 1), at(p, q, 2)];
  // 上り口から上がりきりまでの、片側の縁（a→b を角の順にたどる）
  function side(p, a, b) {
    const n = p.length; let t = a[0] + a[1], e = b[0] + b[1]; while (e < t - 1e-9) e += n; const o = [lerp(p[a[0]], p[(a[0] + 1) % n], a[1])]; if (e - t < 1e-9) return o;
    for (let i = Math.floor(t + 1e-9) + 1; i < e - 1e-9; i++) o.push(p[i % n].slice()); o.push(lerp(p[b[0]], p[(b[0] + 1) % n], b[1])); return o;
  }
  const fine = (l, d) => { const o = [l[0]]; for (let i = 0; i + 1 < l.length; i++) { const n = Math.max(1, Math.ceil(gap(l[i], l[i + 1]) / d)); for (let j = 1; j <= n; j++) o.push(lerp(l[i], l[i + 1], j / n)); } return o; };
  // 両側の縁を、幅がいちばん狭くなる組み合わせで結ぶ。まっすぐな所は直角に、曲がり角は内側の角から扇形になる
  function rungs(p, s, e, d) {
    let L = side(p, [s[0], s[2]], [e[0], e[1]]), R = side(p, [e[0], e[2]], [s[0], s[1]]).reverse();
    if (s[0] === e[0]) { // 同じ辺から上がって戻る＝折り返し。まん中に仕切りを入れる
      const a = p[s[0]], b = p[(s[0] + 1) % p.length], l = gap(a, b), m = L.length === 1 ? L[0] : R[0], ccw = p.reduce((z, q, i) => { const r = p[(i + 1) % p.length]; return z + q[0] * r[1] - r[0] * q[1]; }, 0) > 0 ? 1 : -1, n = [-(b[1] - a[1]) / l * ccw, (b[0] - a[0]) / l * ccw]; let h = 0; while (h < 2e4 && C.inside(p, m[0] + n[0] * (h + 20), m[1] + n[1] * (h + 20))) h += 20;
      const z = Math.max(0, h - l / 2); if (z > 30) { const t = [m[0] + n[0] * z, m[1] + n[1] * z]; if (L.length === 1) L = [m, t, m.slice()]; else R = [m, t, m.slice()]; }
    }
    L = fine(L, d); R = fine(R, d); const a = L.length, b = R.length, cost = new Float64Array(a * b).fill(1e15), from = new Uint8Array(a * b); cost[0] = 0;
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = i * b + j, w = gap(L[i], R[j]), u = i ? gap(L[i], L[i - 1]) : 0, v = j ? gap(R[j], R[j - 1]) : 0; if (i && j) { const c = cost[k - b - 1] + w * (u + v); if (c < cost[k]) { cost[k] = c; from[k] = 3; } } if (i) { const c = cost[k - b] + w * u + 1e-3; if (c < cost[k]) { cost[k] = c; from[k] = 1; } } if (j) { const c = cost[k - 1] + w * v + 1e-3; if (c < cost[k]) { cost[k] = c; from[k] = 2; } } }
    const o = []; for (let i = a - 1, j = b - 1; ;) { o.push([L[i], R[j]]); const f = from[i * b + j]; if (!f) break; if (f & 1) i--; if (f & 2) j--; } o.reverse();
    let t = 0; const T = o.map((q, i) => { if (i) t += gap(lerp(q[0], q[1], .5), lerp(o[i - 1][0], o[i - 1][1], .5)); return t; }); return { o, T, len: t, wide: t ? o.reduce((z, q, i) => z + (i ? gap(q[0], q[1]) * (T[i] - T[i - 1]) : 0), 0) / t : 0 };
  }
  // 上り口と上がりきりを、形ととなりの部屋から見当をつける
  const KIND = { hall: 4, rouka: 4, genkan: 3, engawa: 2, oshiire: -5, monoire: -5, closet: -5, wic: -5, toilet: -5, bath: -5, kaidan: -3, fukinuke: -5 };
  function guess(p, lo, up) {
    const n = p.length, near = (rs, q) => { if (!rs || !rs.length) return 0; const [a, b] = C.segOf(p, q), m = lerp(a, b, .5), l = gap(a, b), x = -(b[1] - a[1]) / l * 150, y = (b[0] - a[0]) / l * 150, o = C.inside(p, m[0] + x, m[1] + y) ? [m[0] - x, m[1] - y] : [m[0] + x, m[1] + y], r = C.topRoom(rs, o[0], o[1]); return !r || C.isOut(r) ? -7 : KIND[r.type] != null ? KIND[r.type] : 1; };
    const c = []; for (let i = 0; i < n; i++) { const l = gap(p[i], p[(i + 1) % n]); if (l < 400) continue; c.push([i, 0, 1]); if (l >= 1400) c.push([i, 0, .5], [i, .5, 1]); }
    const w = c.map(q => { const l = gap(...C.segOf(p, q)); return (l < 650 ? -4 : 0) - Math.max(0, l - 1000) / 220; }), a = c.map((q, i) => w[i] + near(lo, q)), b = c.map((q, i) => w[i] + near(up, q)); let best = null;
    c.forEach((s, i) => c.forEach((e, j) => { if (i === j) return; const half = q => q[2] - q[1] < 1, same = s[0] === e[0]; if (half(s) !== half(e) || half(s) && !same || !half(s) && same) return; const v0 = a[i] + b[j] + 7; if (best && v0 <= best.v) return; const r = rungs(p, s, e, 130), v = v0 - 7 + Math.min(r.len, 2800) / 400 - Math.max(0, r.wide - 1050) / 150; if (!best || v > best.v + 1e-6) best = { v, s, e }; }));
    return best || { s: [0, 0, 1], e: [Math.floor(n / 2), 0, 1] };
  }
  const law = H => Math.ceil(H / 230 - 1e-6);
  function make(p, s, e, H, k) {
    const r = rungs(p, s, e, 45); let n = k || Math.max(law(H), Math.round(H / 207)); if (!k) while (n > law(H) && r.len / (n - 1) < 210) n--; n = Math.max(2, Math.min(40, n)); const m = n - 1, at = t => { let i = 1; while (i < r.T.length - 1 && r.T[i] < t) i++; const a = r.T[i - 1], b = r.T[i], f = b > a ? Math.max(0, Math.min(1, (t - a) / (b - a))) : 1; return [lerp(r.o[i - 1][0], r.o[i][0], f), lerp(r.o[i - 1][1], r.o[i][1], f)]; };
    const tidy = l => { const o = []; for (const q of l) if (!o.length || gap(q, o[o.length - 1]) > .5) o.push(q); while (o.length > 1 && gap(o[0], o[o.length - 1]) <= .5) o.pop(); for (let i = 0; i < o.length && o.length > 3;) { const q = o[i], a = o[(i + o.length - 1) % o.length], b = o[(i + 1) % o.length]; if (Math.abs((q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0])) <= .2 * gap(a, b)) { o.splice(i, 1); i = Math.max(0, i - 1); } else i++; } return o; };
    const cut = (t0, t1) => { const a = at(t0), b = at(t1), i = r.o.filter((_, i) => r.T[i] > t0 + .5 && r.T[i] < t1 - .5); return tidy([a[0], ...i.map(q => q[0]), b[0], b[1], ...i.map(q => q[1]).reverse(), a[1]]); };
    const t = []; for (let i = 0; i < m; i++) { const a = r.len * i / m, b = r.len * (i + 1) / m, c = at((a + b) / 2), z = at(a); t.push({ p: cut(a, b), top: H / n * (i + 1), c: lerp(c[0], c[1], .5), l: z }); }
    return { t, n, rise: H / n, run: r.len / m, wide: r.wide, H, s: C.segOf(p, s), e: C.segOf(p, e), cut: h => { const i = t.findIndex(q => q.top > h); return i < 0 ? null : cut(r.len * i / m, r.len); } };
  }
  const put = (k, f) => { if (memo.has(k)) return memo.get(k); const v = f(); if (memo.size > 300) memo.clear(); memo.set(k, v); return v; };
  // 部品の階段の形。[輪郭, 上り口, 上がりきり]
  const shape = (type, w, d) => { const b = Math.min(Math.min(w, d) / (w > d * 1.2 || d > w * 1.2 ? 1 : 2), 910); return { stI: [[[0, 0], [w, 0], [w, d], [0, d]], [2, 0, 1], [0, 0, 1]], stL: [[[0, 0], [w, 0], [w, b], [b, b], [b, d], [0, d]], [4, 0, 1], [1, 0, 1]], stU: [[[0, 0], [w, 0], [w, d], [0, d]], [2, .5, 1], [2, 0, .5]] }[type]; };
  C.itemSteps = t => t.st >= 2 && t.st <= 40 ? Math.round(t.st) : 14;
  // 段数を変えた部品の階段の段（部品の中の座標）
  C.itemTreads = (type, w, d, n) => put('t' + [type, w, d, n], () => { const q = shape(type, w, d); return make(q[0], q[1], q[2], 2900, n).t.map(t => ({ p: t.p, c: t.c })); });
  const stItems = F => F.items.filter(t => root.PARTS && (root.PARTS.LIST[t.type] || {}).stair);
  // k階から上る階段の部屋か（一番上の階の「階段」は、下からの吹き抜け）
  C.climbs = (P, k, r) => r.type === 'kaidan' && (k === 0 || !!(P.floors[k + 1] && P.floors[k + 1].rooms.length)) && !stItems(P.floors[k]).some(t => C.inside(r.p, t.x, t.y));
  C.ends = function (P, k, r) { const a = r.st && r.st.n === r.p.length ? r.st : { k: (r.st || {}).k }; if (a.s && a.e) return a; const U = P.floors[k + 1], lo = P.floors[k].rooms, up = U ? U.rooms : [], near = rs => rs.filter(q => { const a = C.bbox(q.p), b = C.bbox(r.p); return q !== r && a[0] < b[2] + 200 && a[2] > b[0] - 200 && a[1] < b[3] + 200 && a[3] > b[1] - 200; }), g = put('g' + JSON.stringify([r.p, near(lo).map(q => [q.type, q.p]), up.length, near(up).map(q => [q.type, q.p])]), () => guess(r.p, lo, up)); return { s: a.s || g.s, e: a.e || g.e, k: a.k }; };
  // k階から上る階段のすべて。{t:段, s:上り口の線, e:上がりきりの線, o:元の部屋か部品, room}
  C.stairs = function (P, k) {
    const F = P.floors[k]; if (!F) return []; const o = [];
    for (const r of F.rooms) if (C.climbs(P, k, r)) { const g = C.ends(P, k, r); o.push(Object.assign({}, put('m' + JSON.stringify([r.p, g.s, g.e, P.floorH, g.k || 0]), () => make(r.p, g.s, g.e, P.floorH, g.k)), { o: r, room: 1, p: r.p })); }
    for (const t of stItems(F)) { const T = root.PARTS.toWorld(t), q = shape(t.type, t.w, t.d), n = C.itemSteps(t); if (!q) continue; const p = q[0].map(a => T(a[0], a[1])); o.push(Object.assign({}, put('i' + JSON.stringify([p, q[1], q[2], P.floorH, n]), () => make(p, q[1], q[2], P.floorH, n)), { o: t, p })); }
    return o;
  };
  // 上の階の床に開ける穴（頭がつかえる高さになる段から先）
  C.holes = (P, k) => k > 0 ? C.stairs(P, k - 1).map(s => s.cut(P.ceil - 2000)).filter(Boolean) : [];
  // 邪魔になる壁を「壁なし」と同じ扱いで開ける。図面のデータは変えないので、階段を動かすと壁は戻る
  C.stairOpen = function (P, k, walls) {
    const hit = []; const add = (w, a, b, x) => {
      a = Math.max(0, a); b = Math.min(w.len, b); if (b - a < 60) return; if (w.kind === 'ext') return void hit.push({ w, ext: 1, st: x.st }); if (w.opens.some(q => !q.o.auto && q.s1 > a + 30 && q.s0 < b - 30)) return void hit.push({ w, door: 1, st: x.st });
      const u = x.under > 0 ? x.under : 0, o = { type: 'nuki', auto: 1, sill: u, h: 6000, clear: x.clear || 0, under: u, w: b - a }; w.opens.push({ o, wall: w, s0: a, s1: b }); if (!u) { if (a < 2) w.ext0 = 0; if (b > w.len - 2) w.ext1 = 0; } hit.push({ w, a, b, st: x.st });
    };
    const line = (st, g) => { const l = gap(g[0], g[1]); for (const w of walls) { if (Math.abs(((g[1][0] - g[0][0]) * w.ny - (g[1][1] - g[0][1]) * w.nx) / l) < .99) continue; const v = g.map(q => (q[0] - w.x1) * w.nx + (q[1] - w.y1) * w.ny); if (Math.max(Math.abs(v[0]), Math.abs(v[1])) > 130) continue; const s = g.map(q => (q[0] - w.x1) * w.dx + (q[1] - w.y1) * w.dy); add(w, Math.min(...s), Math.max(...s), { st }); } };
    const cross = (st, up) => { const bb = C.bbox(st.p); for (const w of walls) {
      if (Math.max(w.x1, w.x2) < bb[0] || Math.min(w.x1, w.x2) > bb[2] || Math.max(w.y1, w.y2) < bb[1] || Math.min(w.y1, w.y2) > bb[3]) continue; let g = null; const end = s => { if (g && g.deep) add(w, g.a, s, { st, clear: 1, under: up ? 0 : g.top - 260 }); g = null; };
      for (let i = 0, n = Math.max(1, Math.ceil(w.len / 25)); i <= n; i++) { const s = w.len * i / n, x = w.x1 + w.dx * s, y = w.y1 + w.dy * s, q = C.inside(st.p, x, y) && (st.t.find(t => C.inside(t.p, x, y)) || g && g.q); if (!q || up && q.top <= P.ceil - 2000) { end(s); continue; } if (!g) g = { a: i ? s - 25 : 0, top: 1e9 }; g.q = q; g.top = Math.min(g.top, q.top); if (!g.deep && st.p.every((a, j) => { const b = st.p[(j + 1) % st.p.length]; return C.segDist(x, y, a[0], a[1], b[0], b[1]) > 130; })) g.deep = 1; } end(w.len);
    } };
    for (const s of C.stairs(P, k)) if (!s.o.keep) { line(s, s.s); cross(s, 0); }
    if (k > 0) for (const s of C.stairs(P, k - 1)) if (!s.o.keep) { line(s, s.e); cross(s, 1); }
    for (const w of walls) w.opens.sort((a, b) => a.s0 - b.s0); return hit;
  };
})(typeof window !== 'undefined' ? window : globalThis);
