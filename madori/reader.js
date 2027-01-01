// ===== マドリックス：図面の画像を、AIを使わずにこの端末の中で読む =====
// 太い壁の線・床の色の境目・開口の線・ドアの弧から部屋と建具を見つけ、部屋名と寸法は文字認識（Tesseract.js・無料）で読む。画像はどこにも送らない
// 結果はAIの答えと同じ形（位置は0〜1000の目盛り）。mmの計算と図面づくりは redraw.js が行う
(function (root) {
  'use strict';
  const I = root.IMPORT, L = {}, med = a => { a = a.slice().sort((p, q) => p - q); return a.length ? a[a.length >> 1] : 0; }, AX = ['x', 'y'];
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  // ---------- 画像 → 明るさ・色・黒い線の長さ ----------
  function load(c0) {
    const k = Math.max(.1, Math.min(3, 1500 / Math.max(c0.width, c0.height))), c = canvas(c0.width * k, c0.height * k), W = c.width, H = c.height, x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.drawImage(c0, 0, 0, W, H);
    const s = x.getImageData(0, 0, W, H).data, n = W * H, G = new Uint8Array(n), D = new Uint8Array(n), hr = new Uint16Array(n), vr = new Uint16Array(n), J = new Float64Array((W + 1) * (H + 1));
    const hh = new Uint32Array(256); for (let i = 0; i < n * 4; i += 4) hh[(s[i] * .3 + s[i + 1] * .59 + s[i + 2] * .11) | 0]++; let wp = 255, ac = 0; while (wp > 120 && (ac += hh[wp]) < n * .12) wp--; if (wp < 240) { const z = 250 / wp; for (let i = 0; i < n * 4; i++) if (i % 4 < 3) s[i] = Math.min(255, s[i] * z); } // 暗い写真は、紙の白さに合わせて明るくする
    for (let y = 0; y < H; y++) { let r = 0; for (let X = 0; X < W; X++) { const i = y * W + X; G[i] = s[i * 4] * .3 + s[i * 4 + 1] * .59 + s[i * 4 + 2] * .11; r += G[i]; J[(y + 1) * (W + 1) + X + 1] = J[y * (W + 1) + X + 1] + r; } }
    const Q = 45; for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const a = Math.max(0, X - Q), b = Math.min(W, X + Q), e = Math.max(0, y - Q), f = Math.min(H, y + Q), m = (J[f * (W + 1) + b] - J[e * (W + 1) + b] - J[f * (W + 1) + a] + J[e * (W + 1) + a]) / ((b - a) * (f - e)); D[y * W + X] = G[y * W + X] < Math.max(70, Math.min(125, m * .62)) ? 1 : 0; }
    for (let y = 0; y < H; y++) for (let X = 0; X < W;) { if (!D[y * W + X]) { X++; continue; } let e = X; while (e < W && D[y * W + e]) e++; for (let q = X; q < e; q++) hr[y * W + q] = e - X; X = e; }
    for (let X = 0; X < W; X++) for (let y = 0; y < H;) { if (!D[y * W + X]) { y++; continue; } let e = y; while (e < H && D[e * W + X]) e++; for (let q = y; q < e; q++) vr[q * W + X] = e - y; y = e; }
    return { c, W, H, s, G, D, hr, vr };
  }

  // ---------- 形を読む ---------- names=[{x,y,type,name,jo}]（画像のpx）
  L.shape = function (m, names, extra) { // extra=階段の端など、あらかじめ分かっている境目の線
    const { W, H, s, G, D, hr, vr } = m, TX = m.T || new Uint8Array(W * H), min = Math.min(W, H) * .03, hist = new Float64Array(80); let i;
    for (i = 0; i < W * H; i++) if (D[i]) { const w = Math.min(hr[i], vr[i]), l = Math.max(hr[i], vr[i]); if (w >= 4 && w < 70 && l > min && l > w * 4) hist[w]++; }
    let t = 0, bs = 0; for (let w = 4; w < 70; w++) { const v = hist[w - 1] + hist[w] * 1.5 + hist[w + 1]; if (v > bs) { bs = v; t = w; } } if (!t || bs < W * 2) return null;
    const lo = Math.max(3, t * .45), hi = t * 1.9, S = [W, H];
    // 壁の線の位置：太い線の中心を集める。v=1 は横の線
    const at = (v, p, q) => v ? p * W + q : q * W + p, run = [hr, vr], lines = [0, 1].map(v => {
      const h = new Float64Array(S[v] + 1); for (let q = 0; q < S[1 - v]; q++) for (let p = 0; p < S[v]; p++) { const j = at(v, p, q); if (!D[j]) continue; const w = run[v][j], l = run[1 - v][j]; if (w >= lo && w <= hi && l >= t * 2.2) h[Math.round(p + w / 2 - .5)]++; p += w - 1; }
      const out = [], r = Math.max(2, Math.round(t * .35)), g = h.map((_, p) => { let z = 0; for (let q = Math.max(0, p - r); q <= Math.min(S[v], p + r); q++) z += h[q]; return z; }); for (;;) { let b = -1, bv = t * 2.6; g.forEach((z, p) => { if (z > bv) { bv = z; b = p; } }); if (b < 0) break; let a = 0, n = 0; for (let q = Math.max(0, b - r); q <= Math.min(S[v], b + r); q++) { a += h[q] * q; n += h[q]; } out.push(a / n); for (let q = Math.max(0, Math.floor(b - t * 1.15)); q <= Math.min(S[v], b + t * 1.15); q++) g[q] = 0; } return out.sort((a, b) => a - b);
    });
    if (lines[0].length < 2 || lines[1].length < 2) return null;
    const white = [255, 255, 255], px = j => [s[j * 4], s[j * 4 + 1], s[j * 4 + 2]], diff = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
    const tone = (x0, y0, x1, y1) => { const a = [[], [], []]; let dk = 0, n = 0; const st = Math.max(1, Math.floor(Math.sqrt((x1 - x0) * (y1 - y0) / 500))); for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, y1); y += st) for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, x1); x += st) { const j = y * W + x; if (TX[j]) continue; n++; if (G[j] < 150) { dk++; continue; } const c = px(j); for (let q = 0; q < 3; q++) a[q].push(c[q]); } return { c: a[0].length ? a.map(med) : white, k: n ? dk / n : 0 }; };
    // 壁がなくても床の色が変わる所は、部屋の境目とみなす
    const ext = lines.map(l => [l[0], l[l.length - 1]]); [0, 1].forEach(v => {
      const o = 1 - v, mg = t * 14, a0 = Math.max(t * 2, ext[v][0] - mg), a1 = Math.min(S[v] - t * 2, ext[v][1] + mg), q0 = ext[o][0], q1 = ext[o][1], sc = []; for (let p = Math.round(a0); p < a1; p++) { let n = 0, b = 0; for (let q = Math.round(q0 + t); q < q1 - t; q += 2) { const A = px(at(v, Math.round(p - t), q)), B = px(at(v, Math.round(p + t), q)), i0 = at(v, Math.round(p - t), q), i1 = at(v, Math.round(p + t), q), dk = G[i0] < 150 || G[i1] < 150 || TX[i0] || TX[i1]; if (!dk && diff(A, B) > 28) { n += 2; if (n > b) b = n; } else if (!dk) n = 0; } sc.push([p, b]); } // 細い線に重なっただけの所（幅のない山・谷）を除く
      { const r = Math.max(2, Math.round(t * .3)), a = sc.map((_, i) => med(sc.slice(Math.max(0, i - r), i + r + 1).map(q => q[1]))), e = Math.round(t * .45); sc.forEach((q, i) => { q[1] = Math.min(...a.slice(Math.max(0, i - e), i + e + 1)); }); }
      for (;;) { let b = null; for (const q of sc) if (q[1] > t * 5 && (!b || q[1] > b[1])) b = q; if (!b) break; const z0 = sc.indexOf(b); let u = z0, w = z0; while (u > 0 && z0 - u < t * 3 && sc[u - 1][1] >= b[1] * .6) u--; while (w < sc.length - 1 && w - u < t * 3.2 && sc[w + 1][1] >= b[1] * .6) w++; const c = (sc[u][0] + sc[w][0]) / 2, hw = (w - u) / 2 + t; if (!lines[v].some(l => Math.abs(l - c) < t * 1.7)) lines[v].push(c); sc.forEach(q => { if (Math.abs(q[0] - c) < Math.max(hw, t * 2.2)) q[1] = 0; }); } lines[v].sort((a, b) => a - b);
    });
    if (extra) extra.forEach((l, v) => { l.forEach(p => { if (!lines[v].some(q => Math.abs(q - p) < t * 1.5)) lines[v].push(p); }); lines[v].sort((a, b) => a - b); });
    const X = [-1, ...lines[0], W + 1], Y = [-1, ...lines[1], H + 1], M = [X, Y], nx = X.length - 1, ny = Y.length - 1, N = nx * ny, id = (a, b) => b * nx + a;
    const thick = (v, p, q) => { let n = 0, z = 0; for (let e = -Math.round(t * .3); e <= t * .3; e++) { const j = Math.round(p + e); if (j < 0 || j >= S[v]) continue; z++; if (D[at(v, j, q)]) n++; } return z && n / z > .75 && run[1 - v][at(v, Math.round(Math.max(0, Math.min(S[v] - 1, p))), q)] >= t * .8; };
    // 幅の細い壁は中心からずれていることがあるので、片側だけでも太ければ壁とする
    const wallAt = (v, p, q) => { if (thick(v, p, q)) return true; let r = 0; for (let e = -Math.round(t * .6); e <= t * .6; e++) { const j = Math.round(p + e); if (j >= 0 && j < S[v] && D[at(v, j, q)] && run[1 - v][at(v, j, q)] >= t * .8) { if (++r >= Math.max(4, t * .36)) return true; } else r = 0; } return false; };
    const pair = (v, p, q) => { const f = d => { for (let e = t * .15; e <= t * .85; e++) { const j = Math.round(p + d * e); if (j >= 0 && j < S[v] && G[at(v, j, q)] < 175) return true; } return false; }; return f(-1) && f(1); };
    const edge = (v, l, j) => { // 線lの、区間jの境目の強さ
      const p = M[v][l], a = Math.max(0, M[1 - v][j] + t * .7), b = Math.min(S[1 - v] - 1, M[1 - v][j + 1] - t * .7); let n = 0, w = 0, d = 0; for (let q = Math.round(a); q < b; q++) { if (wallAt(v, p, q)) { n++; w++; } else if (!TX[at(v, Math.round(Math.max(0, Math.min(S[v] - 1, p))), q)]) { n++; if (pair(v, p, q)) d++; } } const strip = k => v ? tone(a, p + Math.min(k * t, k * t * 2.4), b, p + Math.max(k * t, k * t * 2.4)) : tone(p + Math.min(k * t, k * t * 2.4), a, p + Math.max(k * t, k * t * 2.4), b); return { w: n ? w / n : 1, d: n ? d / n : 0, c: diff(strip(-1).c, strip(1).c) };
    };
    const E = [0, 1].map(v => M[v].map((_, l) => l > 0 && l < M[v].length - 1 ? M[1 - v].slice(1).map((_, j) => edge(v, l, j)) : null)), shut = e => e.w + e.d >= .5 || e.c > 17 || e.w > .34;
    // 境目のない升目をつなぐ
    const pa = Array.from({ length: N }, (_, q) => q), find = q => { while (pa[q] !== q) q = pa[q] = pa[pa[q]]; return q; }, nb = []; for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { if (a + 1 < nx) nb.push([id(a, b), id(a + 1, b), E[0][a + 1][b]]); if (b + 1 < ny) nb.push([id(a, b), id(a, b + 1), E[1][b + 1][a]]); }
    for (const [a, b, e] of nb) if (!shut(e)) pa[find(a)] = find(b); for (let b = 0; b < ny; b++) { pa[find(id(0, b))] = find(0); pa[find(id(nx - 1, b))] = find(0); } for (let a = 0; a < nx; a++) { pa[find(a)] = find(0); pa[find(id(a, ny - 1))] = find(0); }
    const out = find(0), cell = Array.from({ length: N }, (_, q) => { const a = q % nx, b = q / nx | 0; return { q, a, b, x0: X[a], y0: Y[b], x1: X[a + 1], y1: Y[b + 1], ar: (X[a + 1] - X[a]) * (Y[b + 1] - Y[b]) }; }), grp = new Map(); cell.forEach(c => { const g = find(c.q); if (g !== out) { if (!grp.has(g)) grp.set(g, []); grp.get(g).push(c); } });
    const inC = (c, n) => n.x > c.x0 && n.x <= c.x1 && n.y > c.y0 && n.y <= c.y1, rooms = [], own = new Int32Array(N).fill(-1);
    for (const cs of grp.values()) {
      const ar = cs.reduce((z, c) => z + c.ar, 0), sd = []; if (ar < t * t * 16) continue; for (const n of names) { const c = cs.find(c => inC(c, n)); if (c && !sd.some(q => q.c === c)) sd.push({ c, n }); }
      if (!sd.length) { const bx = [Math.min(...cs.map(c => c.x0)), Math.min(...cs.map(c => c.y0)), Math.max(...cs.map(c => c.x1)), Math.max(...cs.map(c => c.y1))]; if (Math.min(bx[2] - bx[0], bx[3] - bx[1]) < t * 3) continue; rooms.push({ n: null, cs }); cs.forEach(c => own[c.q] = rooms.length - 1); continue; }
      const k0 = rooms.length; sd.forEach(q => { rooms.push({ n: q.n, cs: [q.c] }); own[q.c.q] = rooms.length - 1; }); sd.forEach((q, i) => { const z = q.n.zone; if (z) cs.forEach(c => { const x = (c.x0 + c.x1) / 2, y = (c.y0 + c.y1) / 2; if (own[c.q] < 0 && x > z.x0 && x < z.x1 && y > z.y0 && y < z.y1) { own[c.q] = k0 + i; rooms[k0 + i].cs.push(c); } }); });
      { const i = sd.findIndex(q => q.n.zone); if (i >= 0 && sd.length === 1) { const far = cs.filter(c => own[c.q] < 0); if (far.length) { const c = far.sort((a, b) => b.ar - a.ar)[0]; rooms.push({ n: { type: 'hall', name: 'ホール', jo: 0, guess: 1 }, cs: [c] }); own[c.q] = rooms.length - 1; } } } cs.forEach(c => c.k = tone(c.x0 + t, c.y0 + t, c.x1 - t, c.y1 - t)); const inn = new Set(cs.map(c => c.q)); // 1つの囲いに部屋名が2つ以上あれば、床の様子が近いほうへ分ける
      for (;;) { let best = null; for (const [a, b, e] of nb) { if (shut(e) || !inn.has(a) || !inn.has(b)) continue; for (const [u, w] of [[a, b], [b, a]]) if (own[u] >= k0 && own[w] < 0 && !(rooms[own[u]].n.zone && cs.some(c => own[c.q] >= k0 && !rooms[own[c.q]].n.zone))) { const r = rooms[own[u]], A = r.cs[0], B = cell[w], z = diff(A.k.c, B.k.c) + Math.abs(A.k.k - B.k.k) * 300 + Math.hypot(A.x0 + A.x1 - B.x0 - B.x1, A.y0 + A.y1 - B.y0 - B.y1) / (W + H) * 20; if (!best || z < best.z) best = { z, u, w }; } } if (!best) break; own[best.w] = own[best.u]; rooms[own[best.w]].cs.push(cell[best.w]); }
    }
    if (!rooms.length) return null;
    // 名前の読めない部屋の見当：外側に太い壁がない＝バルコニー、細い線が等間隔に並ぶ＝階段、小さい＝押入か物入
    const side = (r, f) => { for (const c of r.cs) for (const [v, l, j, o] of [[0, c.a, c.b, c.a ? c.q - 1 : -1], [0, c.a + 1, c.b, c.q + 1], [1, c.b, c.a, c.b ? c.q - nx : -1], [1, c.b + 1, c.a, c.q + nx]]) { const e = E[v][l] && E[v][l][j]; if (e && own[o] !== own[c.q]) f(own[o], e, v ? c.x1 - c.x0 : c.y1 - c.y0); } };
    const steps = r => { const x0 = Math.min(...r.cs.map(c => c.x0)) + t, x1 = Math.max(...r.cs.map(c => c.x1)) - t, y0 = Math.min(...r.cs.map(c => c.y0)) + t, y1 = Math.max(...r.cs.map(c => c.y1)) - t; let b = 0; for (const v of [0, 1]) { const [p0, p1, q0, q1] = v ? [y0, y1, x0, x1] : [x0, x1, y0, y1], ps = []; for (let p = Math.round(p0); p < p1; p++) { let n = 0, z = 0; for (let q = Math.round(q0); q < q1; q += 2) { z++; if (G[at(v, p, q)] < 165) n++; } if (z && n / z > .6 && (!ps.length || p - ps[ps.length - 1] > 5)) ps.push(p); } const g = ps.slice(1).map((p, i) => p - ps[i]), m = med(g); b = Math.max(b, g.filter(z => Math.abs(z - m) < m * .3).length + 1); } return b; };
    const base = [...rooms].map(r => r.cs.reduce((z, c) => z + c.ar, 0)), TY = (y, n) => ({ type: y, name: n, jo: 0, guess: 1 });
    rooms.forEach((r, i) => { let o = 0, w = 0; side(r, (q, e, l) => { if (q < 0) { o += l; w += l * e.w; } }); if (o > t * 8 && w / o < .25) { r.soft = 1; if (!r.n) r.n = TY('balcony', 'ベランダ'); } });
    if (names.length || names.done) { const big = base.slice().sort((a, b) => b - a)[0]; rooms.forEach((r, i) => { const stp = !r.n || r.n.e > .3 ? steps(r) : 0; if (stp >= 5 && !rooms.some(q => q.n && q.n.type === 'kaidan' && !q.n.e)) { r.n = TY('kaidan', '階段'); return; } if (r.n && !r.n.vague || base[i] > big * (r.n ? .2 : .12)) return; let wa = 0; side(r, q => { if (q >= 0 && rooms[q].n && rooms[q].n.type === 'washitsu') wa = 1; }); r.n = wa && base[i] > big * .06 && !r.cs.some(c => 0) && Math.max(...r.cs.map(c => c.x1)) - Math.min(...r.cs.map(c => c.x0)) + Math.max(...r.cs.map(c => c.y1)) - Math.min(...r.cs.map(c => c.y0)) > t * 17 ? TY('oshiire', '押入') : TY('monoire', '物入'); }); }
    // ---------- 建具 ---------- 部屋の境目のうち、太い線の切れている所
    const opens = [], of = q => own[q], dark = (x, y) => { x = Math.round(x); y = Math.round(y); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X2 = x + a, Y2 = y + b; if (X2 >= 0 && Y2 >= 0 && X2 < W && Y2 < H && G[Y2 * W + X2] < 150) return true; } return false; };
    const arc = (v, p, h, f, r, d) => { // 境目の線pの上の h を軸に、f の向きへ閉まる、d の側へ開く弧があるか
      let b = 0; for (const o of [0, t * .25, t * .5, t * .75]) for (const k of [.9, .95, 1, 1.05, 1.1]) { let n = 0, off = 0; for (let j = 2; j <= 16; j++) { const g = j / 18 * Math.PI / 2, a = h + f * Math.cos(g) * r * k, c = p + d * (o + Math.sin(g) * r * k); if (v ? dark(a, c) : dark(c, a)) n++; const a2 = h + f * Math.cos(g) * r * k * .72, c2 = p + d * (o + Math.sin(g) * r * k * .72); if (v ? dark(a2, c2) : dark(c2, a2)) off++; } b = Math.max(b, (n - off * .6) / 15); } return b; };
    for (const v of [0, 1]) for (let l = 1; l < M[v].length - 1; l++) {
      const p = M[v][l], K = M[1 - v]; let j = 0; while (j < K.length - 1) {
        const R = j => v ? [of(id(j, l - 1)), of(id(j, l))] : [of(id(l - 1, j)), of(id(l, j))], [a, b] = R(j); if (a === b) { j++; continue; } let e = j + 1; while (e < K.length - 1 && R(e)[0] === a && R(e)[1] === b) e++; const q0 = Math.max(1, K[j]), q1 = Math.min(S[1 - v] - 2, K[e]); let st = -1, gap = []; for (let q = Math.round(q0); q <= q1; q++) { const w = wallAt(v, p, q); if (!w && st < 0) st = q; if ((w || q + 1 > q1) && st >= 0) { gap.push([st, q]); st = -1; } } j = e;
        gap = gap.reduce((z, g) => { const k = z[z.length - 1]; if (k && g[0] - k[1] < t * .5) k[1] = g[1]; else z.push(g.slice()); return z; }, []).filter(g => g[1] - g[0] > t * 2.2); const A = a >= 0 ? rooms[a].n : null, B = b >= 0 ? rooms[b].n : null, ex = a < 0 || b < 0, ty = [A, B].map(n => n ? n.type : '');
        for (const [g0, g1] of gap) {
          const w = g1 - g0, mid = (g0 + g1) / 2; let bar = 0, n = 0; for (let q = g0 + 2; q < g1 - 2; q++) { n++; for (let z = -t * .8; z <= t * .8; z++) { const u = Math.round(p + z); if (u >= 0 && u < S[v] && G[at(v, u, q)] < 172) { bar++; break; } } } bar = n ? bar / n : 0;
          let best = { z: ty.includes('oshiire') ? 9 : .5 }; for (const d of [-1, 1]) { for (const h of [0, 1]) { const z = arc(v, p, h ? g1 : g0, h ? -1 : 1, w, d); if (z > best.z) best = { z, h, d }; } const z2 = (arc(v, p, g0, 1, w / 2, d) + arc(v, p, g1, -1, w / 2, d)) / 2; if (z2 > best.z) best = { z: z2, h: 0, d, two: 1 }; }
          if (ex && ty.some(q => /^(balcony|porch|deck|terrace)$/.test(q)) || (a < 0 ? b : a) >= 0 && ex && rooms[a < 0 ? b : a].soft) continue;
          const veranda = ty.includes('balcony') || ty.includes('veranda'); let type; if (best.h != null) type = ex || veranda ? (ty.includes('genkan') ? 'genkan' : 'katte') : best.two ? 'ryou' : 'door'; else if (ex || veranda) { if (bar < .35 && w > t * 8) continue; type = w < t * 7 ? 'koshi' : ty.some(q => /^(toilet|bath|senmen)$/.test(q)) ? 'koshi' : veranda && w > t * 10 ? 'hakidashi' : 'hiki'; } else type = bar < .4 ? 'nuki' : ty.includes('oshiire') ? 'fusuma' : w < t * 9 ? 'kata' : 'hikido';
          opens.push({ z: best.z, type, axis: AX[v], at: p / S[v] * 1000, from: g0 / S[1 - v] * 1000, to: g1 / S[1 - v] * 1000, hinge: best.h != null ? (v ? (best.h ? 'right' : 'left') : (best.h ? 'down' : 'up')) : '', swing: best.h != null ? (v ? (best.d > 0 ? 'down' : 'up') : (best.d > 0 ? 'right' : 'left')) : '' });
        }
      }
    }
    const free = (v, p, f, e) => { let n = 0, z = 0; for (let q = Math.round(f + t); q < e - t; q++) { n++; if (wallAt(v, p, q) || pair(v, p, q)) z++; } return n > 0 && z / n < .25 && !opens.some(o => o.axis === AX[v] && Math.abs(o.at / 1000 * S[v] - p) < t && Math.min(e, o.to / 1000 * S[1 - v]) - Math.max(f, o.from / 1000 * S[1 - v]) > t * 2); };
    return { t, X: lines[0], Y: lines[1], rooms, opens, W, H, free };
  };

  // ---------- 文字 ----------
  const SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; let lib = null, work = null, tick = null;
  async function ocr(c, psm, list) {
    if (!lib) lib = new Promise((ok, ng) => { const s = document.createElement('script'); s.src = SRC; s.integrity = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F'; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => { lib = null; ng(new Error('net')); }; document.head.append(s); }); await lib;
    if (!work) work = root.Tesseract.createWorker('jpn', 1, { logger: m => tick && tick(m) }).catch(e => { work = null; throw e; }); const w = await work; await w.setParameters({ tessedit_pageseg_mode: String(psm), tessedit_char_whitelist: list || '', preserve_interword_spaces: '1' }); return (await w.recognize(c, {}, { blocks: true, text: true })).data;
  }
  // 壁・長い線・色を消して、文字だけを残した白黒。v=1 は右に90°回して、縦書きの寸法を横向きにする
  function ink(m, v) {
    const { W, H, G, D, hr, vr } = m, cut = Math.max(W, H) * .034, n = W * H, B = new Uint8Array(n), K = new Uint8Array(n), run = (dx) => { const a = dx ? H : W, b = dx ? W : H; for (let p = 0; p < a; p++) for (let q = 0; q < b;) { const at = z => dx ? p * W + z : z * W + p; if (G[at(q)] >= 190) { q++; continue; } let e = q; while (e < b && G[at(e)] < 190) e++; if (e - q > cut) for (let z = q; z < e; z++) K[at(z)] = 1; q = e; } }; run(1); run(0);
    for (let i = 0; i < n; i++) { if (D[i] && Math.max(hr[i], vr[i]) > cut) K[i] = 1; B[i] = G[i] < 165 && !K[i] ? 1 : 0; }
    if (!v) return { B, K, W, H, to: (x, y) => [x, y], g: (x, y) => G[y * W + x] }; const R = new Uint8Array(n), Q = new Uint8Array(n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const j = x * H + (H - 1 - y); R[j] = B[y * W + x]; Q[j] = K[y * W + x]; } return { B: R, K: Q, W: H, H: W, to: (x, y) => [y, H - 1 - x], g: (x, y) => G[(H - 1 - x) * W + y] };
  }
  // 近くにある文字どうしをつないで、1語ずつの四角にする
  function words(k, lim) {
    const { B, W, H } = k, lab = new Int32Array(W * H), st = [], cs = []; for (let i = 0; i < W * H; i++) { if (!B[i] || lab[i]) continue; const c = { x0: W, y0: H, x1: 0, y1: 0, n: 0 }; cs.push(c); st.push(i); lab[i] = cs.length; while (st.length) { const j = st.pop(), x = j % W, y = j / W | 0; c.n++; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const X = x + p, Y = y + q; if (X >= 0 && Y >= 0 && X < W && Y < H) { const z = Y * W + X; if (B[z] && !lab[z]) { lab[z] = cs.length; st.push(z); } } } } }
    let l = cs.filter(c => c.n > 5 && c.x1 - c.x0 < lim && c.y1 - c.y0 < lim).map(c => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, h: c.y1 - c.y0 + 1 })); const hs = l.filter(c => c.h > 12 && c.x1 - c.x0 > 4).map(c => c.h); if (!hs.length) return []; const h0 = Math.max(13, med(hs)); // 1文字のおよその高さ
    for (let go = true; go;) { go = false; for (let i = 0; i < l.length; i++) for (let j = l.length - 1; j > i; j--) { const a = l[i], b = l[j], gx = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (gx < h0 * .62 && oy > -h0 * .25 && Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) < h0 * 1.9) { a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0); a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1); l.splice(j, 1); go = true; } } }
    return l.filter(c => c.y1 - c.y0 > h0 * .6 && c.x1 - c.x0 > h0 * .7).slice(0, 90);
  }
  // 切り出した語を、縦1列に並べた1枚の画像にして、まとめて読む
  async function read(k, l, list) {
    if (!l.length) return []; const Z = 44, gap = 34, w = Math.max(...l.map(c => (c.x1 - c.x0 + 9) * Z / (c.y1 - c.y0 + 9))) + 60, c = canvas(Math.min(1600, w), l.length * (Z + gap) + gap), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    l.forEach((b, i) => { const a = b.x0 - 4, e = b.y0 - 4, W = b.x1 - b.x0 + 9, H = b.y1 - b.y0 + 9, t = canvas(W, H), g = t.getContext('2d'), o = g.createImageData(W, H); for (let q = 0; q < H; q++) for (let p = 0; p < W; p++) { const X = a + p, Y = e + q, j = (q * W + p) * 4; let v = 255; if (X >= 0 && Y >= 0 && X < k.W && Y < k.H && !k.K[Y * k.W + X]) { const u = k.g(X, Y); v = u < 185 ? Math.max(0, (u - 60) * 1.6) : 255; } o.data[j] = o.data[j + 1] = o.data[j + 2] = Math.min(255, v); o.data[j + 3] = 255; } g.putImageData(o, 0, 0); x.drawImage(t, 20, gap + i * (Z + gap), W * Z / H, Z); });
    const d = await ocr(c, 6, list), out = l.map(() => ''); (d.blocks || []).forEach(b => b.paragraphs.forEach(p => p.lines.forEach(n => { const i = Math.round(((n.bbox.y0 + n.bbox.y1) / 2 - gap - Z / 2) / (Z + gap)); if (i >= 0 && i < l.length) out[i] += n.text; }))); return out.map((s, i) => ({ s: s.normalize('NFKC').replace(/\s/g, ''), x: (l[i].x0 + l[i].x1) / 2, y: (l[i].y0 + l[i].y1) / 2, w: l[i].x1 - l[i].x0, h: l[i].y1 - l[i].y0 }));
  }
  // 読んだ文字 → 部屋名。1文字くらいの読みちがいは、近い名前に直す
  const NAMES = ['LDK', 'リビング', 'ダイニング', 'キッチン', '台所', '食堂', '居間', 'LD', 'DK', '主寝室', '寝室', '洋室', '子供室', '子供部屋', '和室', '仏間', '書斎', '玄関', 'ホール', '廊下', 'ローカ', '階段', '洗面・脱衣', '洗面脱衣室', '洗面所', '洗面室', '脱衣室', '洗面', '浴室', 'トイレ', '便所', 'WC', '縁側', '広縁', '納戸', '物入', '収納', 'クローゼット', 'クロゼット', 'WIC', '押入', 'パントリー', 'シューズ', '床の間', '土間', '車庫', 'サンルーム', '吹抜', 'ポーチ', 'ベランダ', 'ベラン', 'バルコニー', 'テラス', '家事室'];
  const SAME = s => s.replace(/["'`^~“”‘’]/g, '').replace(/[一—―‐-]/g, 'ー').replace(/人/g, '入').replace(/ペ/g, 'ベ').replace(/[ロ口](?=ー[カ力])/g, 'ロ').replace(/力/g, 'カ').replace(/[・*>,.、。:\-=;]/g, '・').replace(/(\d)・(\d)/g, '$1.$2').toUpperCase();
  const dist = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 0; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  L.name = function (raw) { // → [{name,type,jo,at}]（at＝文字の中での位置 0〜1）
    const s = SAME(raw), m = s.match(/(\d+(?:\.\d+)?)\D?$/), jo = m && m.index > 1 && +m[1] >= 1 && +m[1] <= 40 ? +m[1] : 0, t = m && m.index > 1 ? s.slice(0, m.index) : s, hit = []; if (!t || /^[\d.・|\[\]]+$/.test(t)) return []; let rest = t;
    for (const n of NAMES) { const i = rest.indexOf(SAME(n)); if (i >= 0) { hit.push({ n, i, l: n.length }); rest = rest.slice(0, i) + '\u0001'.repeat(n.length) + rest.slice(i + n.length); } }
    for (const w of rest.split('\u0001').filter(w => w.replace(/[・|ー\[\]()「」]/g, '').length >= 2)) { const u = w.replace(/[|\[\]()「」]/g, ''); let b = null; for (const n of NAMES) { const e = dist(u, SAME(n)) / Math.max(u.length, n.length); if (e <= (n.length < 3 ? .5 : .5) && (!b || e < b.e)) b = { n, e }; } if (b && (b.e < .5 || !hit.length)) hit.push({ n: b.n, i: t.indexOf(w), l: w.length, e: b.e }); }
    if (!hit.length && /^.{0,1}物.$|^物.{0,1}$/.test(t)) hit.push({ n: '物入', i: 0, l: t.length, e: .2 }); else if (!hit.length && /^.?.入.?$/.test(t)) return [{ name: '物入', type: 'monoire', jo: 0, at: .5, e: .4, vague: 1 }];
    return hit.map(h => { if (h.n === 'ベラン') h.n = 'ベランダ'; if (h.n === '物入' && h.e === .5 && !/物/.test(t)) return { name: '物入', type: 'monoire', jo: 0, at: .5, e: .4, vague: 1 }; const w = I.word(h.n); return w && { name: h.n, type: w.type, jo: hit.length === 1 ? jo : 0, at: (h.i + h.l / 2) / s.length, e: h.e || 0 }; }).filter(Boolean);
  };

  // 階段：細い線が等間隔に5本以上ならぶ範囲
  function stairs(m, f) {
    const { W, H, G } = m, t = f.t, out = []; for (const r of f.rooms) for (const v of [0, 1]) { // v=0 段の線が縦（横に進む階段）
      const g = new Map(); r.cs.forEach(c => { const k = v ? c.a : c.b; if (!g.has(k)) g.set(k, []); g.get(k).push(c); }); for (const l of g.values()) {
        l.sort((a, b) => v ? a.b - b.b : a.a - b.a); const c0 = l[0], c1 = l[l.length - 1], p0 = v ? c0.y0 : c0.x0, p1 = v ? c1.y1 : c1.x1, q0 = (v ? c0.x0 : c0.y0) + t, q1 = (v ? c0.x1 : c0.y1) - t, ps = []; if (q1 - q0 < t * 3 || q1 - q0 > t * 14) continue;
        for (let p = Math.round(p0 + t * .7); p < p1 - t * .7; p++) { let n = 0, z = 0; for (let q = Math.round(q0); q < q1; q += 2) { const i = v ? p * W + q : q * W + p; if (m.T[i]) continue; z++; if (Math.min(G[i], G[v ? i - W : i - 1], G[v ? i + W : i + 1]) < 175) n++; } if (z > 4 && n / z > .7) { const e = ps[ps.length - 1]; if (e && p - e[1] < 4) e[1] = p; else ps.push([p, p]); } }
        const c = ps.map(e => (e[0] + e[1]) / 2); let b = null; for (let i = 0; i + 1 < c.length; i++) { const d = c[i + 1] - c[i]; if (d < t * .7 || d > t * 3.4) continue; let e = i + 1, miss = 0, last = c[i + 1], n = 2; for (let j = i + 2; j < c.length; j++) { const k = Math.round((c[j] - last) / d); if (k >= 1 && k <= 3 && Math.abs(c[j] - last - k * d) < d * .28) { last = c[j]; e = j; n++; miss += k - 1; } } if (n >= 5 && (!b || n > b.n)) b = { n, a: c[i] - d, b: last + d, d }; }
        if (!b) continue; const a = b.a - p0 < b.d * 1.2 ? p0 : b.a, z = p1 - b.b < b.d * 1.2 ? p1 : b.b - b.d * .5; out.push(v ? { v, a, b: z, n: b.n, x0: c0.x0, x1: c0.x1, y0: a, y1: z } : { v, a, b: z, n: b.n, x0: a, x1: z, y0: c0.y0, y1: c0.y1 });
      } } return out.sort((a, b) => b.n - a.n).slice(0, 2).filter((z, i, l) => !i || !(z.x0 < l[0].x1 && z.x1 > l[0].x0 && z.y0 < l[0].y1 && z.y1 > l[0].y0));
  }

  const fit = (E, nums, t) => { // 数字の位置が、2本の壁の線のまん中に来る組を集める
    const cand = []; nums.forEach((n, i) => { const l = E[n.a]; for (let p = 0; p < l.length; p++) for (let q = p + 1; q < l.length; q++) if (Math.abs((l[p] + l[q]) / 2 - n.p) < t * 1.3) cand.push({ i, a: n.a, p: l[p], q: l[q], mm: n.mm, s: n.mm / (l[q] - l[p]) }); });
    let best = null; for (const k of cand) { const g = cand.filter(z => Math.abs(z.s / k.s - 1) < .035), n = new Set(g.map(z => z.i)).size; if (!best || n > best.n) best = { n, g }; } return best;
  };

  // ---------- 全体 ---------- 結果は R.clean に渡せる形
  L.run = async function (c, say) {
    say('壁と部屋の形を読んでいます…'); await new Promise(q => setTimeout(q, 30)); const m = load(c), k = ink(m, 0), lim = Math.max(m.W, m.H) * .05, a = words(k, lim); m.T = new Uint8Array(m.W * m.H); for (const b of a) for (let y = Math.max(0, b.y0 - 7); y <= Math.min(m.H - 1, b.y1 + 7); y++) m.T.fill(1, y * m.W + Math.max(0, b.x0 - 7), y * m.W + Math.min(m.W, b.x1 + 8)); const first = L.shape(m, []); if (!first) return null; let names = [], nums = [], notes = [];
    try {
      tick = e => { if (e.status === 'recognizing text') say('部屋名と寸法の文字を読んでいます… ' + Math.round(e.progress * 100) + '%'); else if (/load/.test(e.status)) say('文字を読む部品を受け取っています（初回だけ）… ' + Math.round((e.progress || 0) * 100) + '%'); }; say('部屋名と寸法の文字を読んでいます…');
      const x0 = first.X[0], x1 = first.X[first.X.length - 1], y0 = first.Y[0], y1 = first.Y[first.Y.length - 1], box = first.rooms.flatMap(r => r.cs), bx = [Math.min(...box.map(b => b.x0)), Math.min(...box.map(b => b.y0)), Math.max(...box.map(b => b.x1)), Math.max(...box.map(b => b.y1))], isIn = b => { const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; return x > bx[0] && x < bx[2] && y > bx[1] && y < bx[3]; };
      const inn = await read(k, a.filter(isIn)), dh = await read(k, a.filter(b => !isIn(b)), '0123456789,'), kv = ink(m, 1), vv = words(kv, lim).filter(b => { const p = kv.to((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); return p[0] < bx[0] || p[0] > bx[2]; }), dv = await read(kv, vv, '0123456789,');
      for (const w of inn) for (const n of L.name(w.s)) names.push({ x: w.x + (n.at - .5) * w.w, y: w.y, name: n.name, type: n.type, jo: n.jo, e: n.e, vague: n.vague });
      const N = s => { const v = +s.replace(/\D/g, ''); return v >= 300 && v <= 30000 && v % 5 === 0 ? v : 0; }; for (const d of dh) if (N(d.s)) nums.push({ a: 0, p: d.x, mm: N(d.s) }); for (const d of dv) if (N(d.s)) nums.push({ a: 1, p: kv.to(d.x, d.y)[1], mm: N(d.s) });
    } catch (e) { console.warn(e); notes.push('文字を読む部品を使えなかったため、部屋名は仮です。インターネットにつないで、もう一度お試しください'); } finally { tick = null; }
    say('部屋と建具を組み立てています…'); await new Promise(q => setTimeout(q, 20)); const st = stairs(m, first), ex = [[], []], f0 = fit([0, 1].map(a => [...new Set(first.rooms.flatMap(q => q.cs.flatMap(c => a ? [c.y0, c.y1] : [c.x0, c.x1])))].sort((p, q) => p - q)), nums, first.t);
    if (f0 && f0.n > 1) { const sc = med(f0.g.map(z => z.s)); for (const z of st) { const e = nums.filter(n => n.a === z.v).flatMap(n => [n.p - n.mm / sc / 2, n.p + n.mm / sc / 2]), to = p => { const k = e.slice().sort((a, b) => Math.abs(a - p) - Math.abs(b - p))[0]; return k != null && Math.abs(k - p) < first.t * 2 ? k : p; }, L2 = first[z.v ? 'Y' : 'X'], on = p => L2.find(q => Math.abs(q - p) < first.t); z.a = on(z.a) ?? to(z.a); z.b = on(z.b) ?? to(z.b); if (z.v) { z.y0 = z.a; z.y1 = z.b; } else { z.x0 = z.a; z.x1 = z.b; } } } // 階段の端は、寸法の数字が示す位置に合わせる
    for (const z of st) { ex[z.v].push(z.a, z.b); names = names.filter(n => !(n.type === 'kaidan' || n.x > z.x0 && n.x < z.x1 && n.y > z.y0 && n.y < z.y1 && (n.e > .2 || n.vague))); } for (const z of st) { names.push({ x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2, name: '階段', type: 'kaidan', jo: 0, e: 0, zone: z }); } const r = L.shape(m, names, ex); if (!r) return null; const out = { rooms: [], dims: [], opens: r.opens, items: [], notes }, u = [v => v / m.W * 1000, v => v / m.H * 1000];
    for (const q of r.rooms) { // 升目をまとめて、できるだけ少ない四角にする
      const rows = new Map(); q.cs.forEach(c => { if (!rows.has(c.b)) rows.set(c.b, []); rows.get(c.b).push(c); }); let bs = []; for (const l of [...rows.values()].sort((a, b) => a[0].b - b[0].b)) { l.sort((a, b) => a.a - b.a); let z = null; for (const c of l) if (z && z.e === c.a) { z.e++; z.x1 = c.x1; } else { z = { s: c.a, e: c.a + 1, b: c.b, x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }; const k = z; bs.push(k); } } const got = []; for (const z of bs) { const k = got.find(g => g.s === z.s && g.e === z.e && g.b === z.b - 1); if (k) { k.b = z.b; k.y1 = z.y1; } else got.push(z); }
      const ln = q.n; out.rooms.push({ name: ln ? ln.name : '部屋', type: ln ? ln.type : 'room', jo: ln ? ln.jo : 0, guess: ln && ln.guess || ln && ln.vague, boxes: got.map(g => [u[0](g.x0), u[1](g.y0), u[0](g.x1), u[1](g.y1)]), px: got });
    }
    const un = out.rooms.filter(q => q.name === '部屋').length; names.done = 1; if (un && !notes.length) notes.push(`部屋名の読めない所が${un}か所あります。描いた後に、部屋を押して種類を選んでください`);
    const gs = out.rooms.filter(q => q.guess).map(q => q.name); if (gs.length) notes.push(`「${[...new Set(gs)].join('」「')}」のうち${gs.length}か所は、文字が読めず、大きさや形からの見当です。違うときは、描いた後に部屋を押して種類を選び直してください`);
    // 縮尺：寸法の数字と、その真上・真横にある壁の線の組み合わせから、いちばん多く合うものを選ぶ
    const E = [0, 1].map(a => { const l = [...new Set(out.rooms.flatMap(q => q.px.flatMap(g => a ? [g.y0, g.y1] : [g.x0, g.x1])))].sort((p, q) => p - q); return l; }), best = fit(E, nums, r.t);
    if (best && (best.n > 1 || nums.length === 1)) { const sc = med(best.g.map(z => z.s)), by = new Map(); best.g.forEach(z => { const b = by.get(z.i); if (!b || Math.abs(z.s - sc) < Math.abs(b.s - sc)) by.set(z.i, z); }); out.mm = sc * m.W / c.width; for (const z of by.values()) out.dims.push({ axis: AX[z.a], a: u[z.a](z.p), b: u[z.a](z.q), mm: z.mm }); }
    else if (!out.rooms.some(q => q.jo)) { // 数字が読めないときは、壁の線が455㎜の倍数に並ぶ縮尺を探す
      const d = E.flatMap(l => l.slice(1).map((v, i) => v - l[i])).filter(v => v > r.t * 2), w = Math.max(E[0][E[0].length - 1] - E[0][0], E[1][E[1].length - 1] - E[1][0]); let b = null; for (let T = 3640; T <= 18200; T += 455) { const s = T / w, e = d.reduce((z, v) => z + Math.abs(v * s / 455 - Math.round(v * s / 455)), 0) / d.length + Math.abs(r.t * s - 140) / 900; if (!b || e < b.e) b = { e, s }; } if (b) { out.mm = b.s * m.W / c.width; notes.push('寸法の数字が読めなかったため、大きさは壁の並びからの見当です。分かる長さを1か所直してください'); }
    }
    // 壁の線がなく、名前だけで分けた部屋の境目は「壁なし」にする
    const cut = new Set(); out.rooms.forEach((A, i) => out.rooms.forEach((B, j) => { if (j <= i) return; for (const g of A.px) for (const h of B.px) for (const a of [0, 1]) { const P = a ? ['y0', 'y1', 'x0', 'x1'] : ['x0', 'x1', 'y0', 'y1']; for (const [u1, u2] of [[g, h], [h, g]]) if (Math.abs(u1[P[1]] - u2[P[0]]) < 1) { const f = Math.max(u1[P[2]], u2[P[2]]), e = Math.min(u1[P[3]], u2[P[3]]); if (e - f < r.t * 2) continue; const at = u[a](u1[P[1]]), lo = u[1 - a](f), hi = u[1 - a](e); if (r.free(a, u1[P[1]], f, e)) out.opens.push({ type: 'nuki', axis: AX[a], at, from: lo, to: hi, hinge: '', swing: '' }); } } }));
    return out;
  };
  L.ocr = ocr; L.load = load; 
  root.READER = L;
})(window);
