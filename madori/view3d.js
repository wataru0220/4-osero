// ===== 立体表示（WebGL2。外部ライブラリなし） =====
(function (root) {
  'use strict';
  const C = root.CORE, V = {}, MM = .001;
  const MAT = { plain: 0, wood: 1, tatami: 2, tile: 3, siding: 4, roof: 5, grass: 6, boards: 7, concrete: 8, brick: 9, grain: 10, deck: 11, carpet: 12 };
  const FLOOR = V.FLOOR = { wood: ['#c79d6b', 1], pine: ['#d8ab6c', 1], gray: ['#a59d92', 1], terra: ['#c27d58', 3], stone: ['#dcd6cb', 3], dark: ['#7a5234', 1], white: ['#ddd0b8', 1], tatami: ['#b9bf82', 2], tile: ['#d3d5d4', 3], cf: ['#e3e4df', 3], carpet: ['#a9a294', 12], concrete: ['#bdbcb6', 8], deck: ['#a77c50', 11] };
  const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  // --- 面を集める入れ物 ---（図面の x,y,z(高さ) mm で受け取り、WebGL の x,y(高さ),z m にする）
  function Mesh() { this.v = []; this.g = []; }
  Mesh.prototype.tri = function (a, b, c, col, m, glass) {
    const A = [a[0] * MM, a[2] * MM, a[1] * MM], B = [b[0] * MM, b[2] * MM, b[1] * MM], D = [c[0] * MM, c[2] * MM, c[1] * MM];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9) return;
    if (this.map && this.map[col]) col = this.map[col]; const k = typeof col === 'string' ? hex(col) : col, o = glass ? this.g : this.v;
    for (const p of [A, B, D]) o.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, k[0], k[1], k[2], m || 0);
  };
  Mesh.prototype.quad = function (a, b, c, d, col, m, gl) { this.tri(a, b, c, col, m, gl); this.tri(a, c, d, col, m, gl); };
  // T: 平面上の座標変換。cols={a:+v側, b:-v側, e:端, t:上下} でも1色でもよい
  Mesh.prototype.box = function (T, x0, y0, z0, x1, y1, z1, col, m, gl) {
    if (z1 - z0 < .5 || Math.abs(x1 - x0) < .5) return;
    const P = (x, y, z) => { const p = T(x, y); return [p[0], p[1], z]; }, c = col.a ? col : { a: [col, m], b: [col, m], e: [col, m], t: [col, m] };
    this.quad(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1), c.a[0], c.a[1], gl); this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), c.b[0], c.b[1], gl);
    this.quad(P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1), c.e[0], c.e[1], gl); this.quad(P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1), c.e[0], c.e[1], gl);
    this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), c.t[0], c.t[1], gl); this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), c.t[0], c.t[1], gl);
  };
  Mesh.prototype.prism = function (p, z0, z1, col, m) { // 段。へこんだ形も塗れるよう、上と下は台形に分ける
    p.forEach((a, i) => { const b = p[(i + 1) % p.length]; this.quad([...a, z0], [...b, z0], [...b, z1], [...a, z1], '#f1ede4'); }); for (const t of C.traps(p, [])) { this.quad(...t.map(q => [q[0], q[1], z1]), col, m); this.quad(...t.map(q => [q[0], q[1], z0]), '#f1ede4'); }
  };
  Mesh.prototype.item = function (it, z0) {
    const d = root.PARTS.LIST[it.type]; if (!d) return;
    const T = root.PARTS.toWorld(it), P = (x, y, z) => { const p = T(x, y); return [p[0], p[1], z + z0]; }; z0 += it.z != null ? it.z : d.z > 2100 && this.ceil ? this.ceil - 2400 + d.z : (d.z || 0);
    for (const s of d.d3(it.w, it.d, it.h, it)) {
      if (s[0] === 'b') this.box(T, s[1], s[2], s[3] + z0, s[1] + s[4], s[2] + s[5], s[3] + z0 + s[6], s[7], s[8]);
      else if (s[0] === 't') { const [, x, y, z, w, e, h, ix, iy, c] = s, a = [P(x, y, z), P(x + w, y, z), P(x + w, y + e, z), P(x, y + e, z)], b = [P(x + ix, y + iy, z + h), P(x + w - ix, y + iy, z + h), P(x + w - ix, y + e - iy, z + h), P(x + ix, y + e - iy, z + h)]; for (let i = 0; i < 4; i++) this.quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], c); this.quad(b[0], b[1], b[2], b[3], c); }
      else if (s[0] === 'p') { const p = s[1], a = p.map(q => P(q[0], q[1], s[2])), b = p.map(q => P(q[0], q[1], s[3])); for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; this.quad(a[i], a[j], b[j], b[i], '#f1ede4'); } for (let i = 1; i + 1 < p.length; i++) { this.tri(b[0], b[i], b[i + 1], s[4], s[5]); this.tri(a[0], a[i], a[i + 1], '#f1ede4'); } }
      else if (s[0] === 'c') { const n = 16, [, x, y, z, r, h, c, r2] = s, q = (i, R, zz) => P(x + Math.cos(i / n * 6.2832) * R, y + Math.sin(i / n * 6.2832) * R, zz); for (let i = 0; i < n; i++) { this.quad(q(i, r, z), q(i + 1, r, z), q(i + 1, r2, z + h), q(i, r2, z + h), c); this.tri(P(x, y, z + h), q(i, r2, z + h), q(i + 1, r2, z + h), c); this.tri(P(x, y, z), q(i, r, z), q(i + 1, r, z), c); } }
      else if (s[0] === 'w') { const n = 16, [, x, y, z, r, w, c] = s, q = (i, xx) => P(xx, y + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r); for (let i = 0; i < n; i++) { this.quad(q(i, x), q(i + 1, x), q(i + 1, x + w), q(i, x + w), c); this.tri(P(x, y, z), q(i, x), q(i + 1, x), '#9aa0a4'); this.tri(P(x + w, y, z), q(i, x + w), q(i + 1, x + w), '#9aa0a4'); } }
      else if (s[0] === 's') { const n = 12, m = 8, [, x, y, z, r, c, sy] = s, q = (i, j) => { const a = i / n * 6.2832, b = j / m * 3.1416, k = r * (1 + .07 * Math.sin(i % n * 5.1 + j * 3.3)); return P(x + Math.cos(a) * Math.sin(b) * k, y + Math.sin(a) * Math.sin(b) * k, z + Math.cos(b) * k * sy); }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) this.quad(q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1), c, 6); }
    }
  };

  // --- 1枚の建具 ---
  function opening(M, q, z0, P, cut) {
    const o = q.o, w = q.wall, d = C.OPENS[o.type]; if (o.type === 'nuki') return;
    const fv = o.fv ? -1 : 1, T = (s, v) => [w.x1 + w.dx * s + w.nx * v, w.y1 + w.dy * s + w.ny * v], top = Math.min(z0 + o.sill + o.h, cut), bot = z0 + o.sill, a = q.s0, b = q.s1, L = b - a;
    if (top - bot < 30) return;
    const sash = P.look.sash, inner = o.color || P.look.inDoor, fr = d.glass ? sash : d.ent ? sash : inner, t = w.T / 2 + 12, f = d.glass || d.ent ? 40 : 28, m = d.glass || d.ent ? 0 : 10;
    M.box(T, a, -t, bot, a + f, t, top, fr, m); M.box(T, b - f, -t, bot, b, t, top, fr, m); if (top === z0 + o.sill + o.h) M.box(T, a + f, -t, top - f, b - f, t, top, fr, m);
    if (o.sill > 0) M.box(T, a + f, -t, bot, b - f, t, bot + f, fr, m);
    if (d.sym === 'open') return;
    const zb = bot + (o.sill > 0 ? f : 5), zt = Math.min(top, z0 + o.sill + o.h - f), A = a + f, B = b - f, W = B - A, pane = (s0, s1, v, c) => {
      const g = 42;
      if (d.glass) {
        M.box(T, s0, v - 14, zb, s0 + g, v + 14, zt, c); M.box(T, s1 - g, v - 14, zb, s1, v + 14, zt, c); M.box(T, s0 + g, v - 14, zb, s1 - g, v + 14, zb + g, c); M.box(T, s0 + g, v - 14, zt - g, s1 - g, v + 14, zt, c);
        M.quad([...T(s0 + g, v), zb + g], [...T(s1 - g, v), zb + g], [...T(s1 - g, v), zt - g], [...T(s0 + g, v), zt - g], '#a8c8d6', 0, 1);
      } else if (d.paper) {
        M.box(T, s0, v - 12, zb, s1, v + 12, zt, d.paper === 1 ? '#efe6cf' : '#fbf8ee'); const k = '#5a4130';
        M.box(T, s0, v - 15, zb, s0 + 25, v + 15, zt, k); M.box(T, s1 - 25, v - 15, zb, s1, v + 15, zt, k); M.box(T, s0, v - 15, zt - 25, s1, v + 15, zt, k); M.box(T, s0, v - 15, zb, s1, v + 15, zb + 25, k);
        if (d.paper === 2) { for (let i = 1; i < 4; i++) M.box(T, s0 + (s1 - s0) * i / 4 - 5, v - 14, zb, s0 + (s1 - s0) * i / 4 + 5, v + 14, zt, '#b08a5e'); for (let i = 1; i < 7; i++) M.box(T, s0, v - 14, zb + (zt - zb) * i / 7 - 5, s1, v + 14, zb + (zt - zb) * i / 7 + 5, '#b08a5e'); }
        else if (zt - zb > 900) M.box(T, s0 + 50, v - 16, zb + 850, s0 + 110, v + 16, zb + 910, k);
      } else {
        const dc = d.ent ? (o.color || P.look.door) : inner; M.box(T, s0, v - 17, zb, s1, v + 17, zt, dc, 10);
        if (d.ent && d.sym === 'slide') for (let i = 1; i < 6; i++) { const s = s0 + (s1 - s0) * i / 6; M.box(T, s - 22, v - 20, zb + 150, s + 22, v + 20, zt - 80, '#c9d6da'); }
      }
    };
    const knob = (s, v) => { if (zt - zb > 1000) M.box(T, s - 12, v - 60, zb + 950, s + 12, v + 60, zb + (d.ent ? 1350 : 1080), '#b8bcc0'); };
    if (d.sym === 'slide') { const n = o.n || d.panes, pw = W / n; for (let i = 0; i < n; i++) { const up = n === 4 ? (i === 1 || i === 2) : i % 2; pane(A + pw * i - (i ? 20 : 0), A + pw * (i + 1) + (i < n - 1 ? 20 : 0), up ? 20 : -20, sash); } }
    else if (d.sym === 'shut') { for (let z = zb; z < zt; z += 90) M.box(T, A, -12, z, B, 12, Math.min(zt, z + 84), '#a9afb3'); }
    else if (d.sym === 'double') { pane(A, (A + B) / 2 - 2, 0, sash); pane((A + B) / 2 + 2, B, 0, sash); knob((A + B) / 2 - 50, 0); knob((A + B) / 2 + 50, 0); }
    else if (d.sym === 'oyako') { const k = Math.min(900, L * .74) - f, s = o.fu ? B - k : A + k; pane(A, s - 2, 0, sash); pane(s + 2, B, 0, sash); knob(s + (o.fu ? 60 : -60), 0); }
    else if (d.sym === 'fold') { const n = 2 * (o.n || (L > 1100 ? 2 : 1)); for (let i = 0; i < n; i++) pane(A + W / n * i + 2, A + W / n * (i + 1) - 2, 0, sash); }
    else { pane(A, B, 0, sash); if (!d.glass) knob(o.fu ? A + 60 : B - 60, 0); }
    if (C.hasInn(o)) { const v = C.inSide(q) * (t + 28), c = '#f3f1ea'; M.box(T, a, v - 34, bot, a + f, v + 34, top, c); M.box(T, b - f, v - 34, bot, b, v + 34, top, c); M.box(T, a + f, v - 34, top - f, b - f, v + 34, top, c); M.box(T, a + f, v - 34, bot, b - f, v + 34, bot + 30, c); const k = C.innKind(o), n = k === 's4' ? 4 : 2; if (k[0] === 's') for (let i = 0; i < n; i++) { const r = n === 4 ? (i === 1 || i === 2) : i % 2; pane(A + W / n * i - (i ? 20 : 0), A + W / n * (i + 1) + (i < n - 1 ? 20 : 0), v + (r ? 14 : -14), c); } else pane(A, B, v, c); }
    if (d.ent && d.sym === 'swing' && !o.type.startsWith('kat') && zt - zb > 1500) M.box(T, (A + B) / 2 + 150, -20, zb + 400, (A + B) / 2 + 210, 20, zt - 250, '#cfe0e6');
  }

  // --- 屋根 ---
  function roofs(M, P, G, z) {
    const R = P.roof, p = R.pitch / 10, e = R.eave, col = R.color, wc = [P.look.ext, MAT[P.look.extMat] || 0], h2 = C.T_EXT / 2, I = (x, y) => [x, y];
    const soff = '#e9e6de', fas = '#dcd8ce', n = P.floors.length; let last = n - 1; while (last > 0 && !G.at[last].some(r => r.includes(1))) last--;
    for (let k = 0; k <= last; k++) {
      const g = G.roofs[k]; if (!g.some(r => r.some(v => v))) continue;
      const H = z[k] + (k === last || true ? P.ceil + 250 : 0), X = i => G.xs[i], Y = j => G.ys[j], top = k === last;
      const slab = (a, b, c, d, t) => { // a,b=軒側 c,d=棟側（上面）
        const dn = q => [q[0], q[1], q[2] - t]; M.quad(a, b, c, d, col, 5); M.quad(dn(a), dn(b), dn(c), dn(d), soff); M.quad(a, b, dn(b), dn(a), fas); M.quad(b, c, dn(c), dn(b), fas); M.quad(d, a, dn(a), dn(d), fas); M.quad(c, d, dn(d), dn(c), fas);
      };
      if (top && R.type !== 'riku' && R.type !== 'kata') {
        const TP = C.roofTop(P, G), th = 150;
        for (const r of TP.rects) {
          for (const f of r.faces) {
            const up = f.poly.map(q => [q[0], q[1], H + TP.z(f, q) + th]), dn = up.map(q => [q[0], q[1], q[2] - th]);
            for (let i = 1; i + 1 < up.length; i++) { M.tri(up[0], up[i], up[i + 1], col, 5); M.tri(dn[0], dn[i], dn[i + 1], soff); }
            up.forEach((q, i) => { const j = (i + 1) % up.length; M.quad(q, up[j], dn[j], dn[i], fas); });
          }
          // けらば側の三角の壁
          for (const s of r.gs) {
            const ns = s === 'n' || s === 's', [x0, y0, x1, y1] = r.r, A = ns ? x0 : y0, B = ns ? x1 : y1, W = B - A, at = { n: y0 - h2, s: y1 + h2, w: x0 - h2, e: x1 + h2 }[s], D2 = ns ? y1 - y0 : x1 - x0;
            const ht = u => p * Math.min(...r.ev.map(t => ns ? (t === 'w' ? u : t === 'e' ? W - u : D2) : (t === 'n' ? u : t === 's' ? W - u : D2))), us = [-h2, W / 2, D2, W - D2, W + h2].filter(u => u >= -h2 && u <= W + h2).sort((a, b) => a - b), pt = (u, zz) => ns ? [A + u, at, zz] : [at, A + u, zz];
            for (let i = 0; i + 1 < us.length; i++) if (us[i + 1] - us[i] > 1) M.quad(pt(us[i], H - 40), pt(us[i + 1], H - 40), pt(us[i + 1], H + ht(us[i + 1]) + 20), pt(us[i], H + ht(us[i]) + 20), wc[0], wc[1]);
          }
        }
      } else if (top && R.type === 'riku') {
        for (const r of C.split(g, G.xs, G.ys)) M.box(I, X(r[0]) - h2 - 15, Y(r[1]) - h2 - 15, H - 250, X(r[2]) + h2 + 15, Y(r[3]) + h2 + 15, H + 250, { a: wc, b: wc, e: wc, t: ['#9da2a5', 8] });
      } else {
        // 片流れ（最上階）と下屋
        const sp = C.split(g, G.xs, G.ys), all = sp.map(r => [X(r[0]), Y(r[1]), X(r[2]), Y(r[3])]), bb = [Math.min(...all.map(r => r[0])), Math.min(...all.map(r => r[1])), Math.max(...all.map(r => r[2])), Math.max(...all.map(r => r[3]))];
        sp.forEach((r, n) => {
          const q = all[n], up = (x, y) => { if (top) return false; for (let j = 0; j + 1 < G.ys.length; j++) for (let i = 0; i + 1 < G.xs.length; i++) if (x > G.xs[i] && x < G.xs[i + 1] && y > G.ys[j] && y < G.ys[j + 1]) return G.at[k + 1][j][i] > 0; return false; };
          const same = (x, y) => { for (let j = 0; j + 1 < G.ys.length; j++) for (let i = 0; i + 1 < G.xs.length; i++) if (x > G.xs[i] && x < G.xs[i + 1] && y > G.ys[j] && y < G.ys[j + 1]) return g[j][i]; return false; };
          const cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2, N = { n: [cx, q[1] - 5], s: [cx, q[3] + 5], w: [q[0] - 5, cy], e: [q[2] + 5, cy] }, adj = {}, sm = {}; for (const s in N) { adj[s] = up(...N[s]); sm[s] = same(...N[s]); }
          let low, sl = p, ref = q;
          if (top) { low = { auto: 's', x: 's', y: 'e' }[R.dir] || R.dir; ref = bb; }
          else { const opp = { n: 's', s: 'n', w: 'e', e: 'w' }, c = Object.keys(adj).filter(s => adj[s]).sort((a, b) => ('ns'.includes(b) ? q[2] - q[0] : q[3] - q[1]) - ('ns'.includes(a) ? q[2] - q[0] : q[3] - q[1])); low = c.length ? opp[c[0]] : 's'; const len = 'ns'.includes(low) ? q[3] - q[1] : q[2] - q[0]; sl = Math.min(p, 900 / len); }
          const hz = (x, y) => H + sl * (low === 's' ? ref[3] - y : low === 'n' ? y - ref[1] : low === 'e' ? ref[2] - x : x - ref[0]);
          const ov = s => adj[s] ? h2 + 2 - C.T_EXT : sm[s] ? 0 : e, x0 = q[0] - ov('w'), x1 = q[2] + ov('e'), y0 = q[1] - ov('n'), y1 = q[3] + ov('s'), at = (x, y) => [x, y, hz(x, y) + 150];
          const a = at(x0, y0), b = at(x1, y0), c = at(x1, y1), d = at(x0, y1);
          if (low === 's') slab(d, c, b, a, 150); else if (low === 'n') slab(a, b, c, d, 150); else if (low === 'e') slab(b, c, d, a, 150); else slab(a, d, c, b, 150);
          const F = (xa, ya, xb, yb) => M.quad([xa, ya, H - 40], [xb, yb, H - 40], [xb, yb, hz(xb, yb) + 20], [xa, ya, hz(xa, ya) + 20], wc[0], wc[1]), w0 = q[0] - h2, w1 = q[2] + h2, v0 = q[1] - h2, v1 = q[3] + h2;
          if (!sm.n && !adj.n) F(w0, v0, w1, v0); if (!sm.s && !adj.s) F(w0, v1, w1, v1); if (!sm.w && !adj.w) F(w0, v0, w0, v1); if (!sm.e && !adj.e) F(w1, v0, w1, v1);
        });
      }
    }
  }

  // 上の階の部屋の境で壁を区切る（上に部屋がある所とない所で高さが違うため）
  function cutUp(w, U) {
    if (!U || w.kind !== 'ext') return w.pieces; const ts = [];
    for (const r of U.rooms) r.p.forEach((a, i) => { const b = r.p[(i + 1) % r.p.length], f = q => (q[0] - w.x1) * w.nx + (q[1] - w.y1) * w.ny, g = q => (q[0] - w.x1) * w.dx + (q[1] - w.y1) * w.dy, da = f(a), db = f(b); if (Math.abs(da - db) < 1) { if (Math.abs(da) < 300) ts.push(g(a), g(b)); } else if (Math.min(da, db) < 1 && Math.max(da, db) > -1) ts.push(g(a) + (g(b) - g(a)) * da / (da - db)); });
    const out = []; for (const p of w.pieces) { let s = p.s0; for (const t of ts.filter(t => t > p.s0 + 1 && t < p.s1 - 1).sort((a, b) => a - b)) if (t - s > 1) { out.push({ s0: s, s1: t, a: p.a, b: p.b }); s = t; } out.push({ s0: s, s1: p.s1, a: p.a, b: p.b }); }
    return out;
  }
  // --- 家全体を面にする --- mode: 'all' or 階の番号、low=壁を低く
  V.build = function (P, mode, low) {
    const M = new Mesh(), all = mode === 'all', I = (x, y) => [x, y], ext = [P.look.ext, MAT[P.look.extMat] || 0], n = P.floors.length, G = C.cells(P);
    const z = P.floors.map((_, k) => all ? P.base + P.floorH * k : P.base), DD = P.floors.map((_, k) => C.derive(P, k));
    const sty = r => root.STYLE ? root.STYLE.of(P, r) : null;
    const roomAt = (k, x, y) => P.floors[k] ? C.topRoom(P.floors[k].rooms, x, y) : null;
    for (let k = 0; k < n; k++) {
      if (!all && k !== mode) continue;
      const F = P.floors[k], D = DD[k], z0 = z[k], cut = all ? 1e9 : z0 + (low ? 1100 : P.ceil);
      const hole = r => { const t = C.ROOMS[r.type]; return t.k === 'void' || (r.type === 'kaidan' && k > 0); }, tall = r => r && all && k + 1 < n && (r.type === 'kaidan' || r.type === 'fukinuke' ? true : (() => { const c = D.info.get(r.id).label, u = roomAt(k + 1, c[0], c[1]); return !!u && u.type === 'fukinuke'; })());
      const dig = C.holes(P, k), lift = all ? C.stairs(P, k).map(s => s.cut(P.ceil - 2000)).filter(Boolean) : [], less = (r, t, h) => h.length ? C.traps(r.p, F.rooms.slice(F.rooms.indexOf(r) + 1).map(q => q.p).concat(h)) : t;
      for (const r of F.rooms) {
        const d = C.ROOMS[r.type], inf = D.info.get(r.id), fl = r.floor || d.floor, fm = FLOOR[fl], zf = z0 - (k === 0 || d.k === 'out' ? d.drop || 0 : 0);
        if (fm && !hole(r)) {
          for (const t of less(r, inf.traps, dig)) { const q = t.map(p => [p[0], p[1], zf]); M.quad(q[0], q[1], q[2], q[3], fm[0], fm[1]); }
          if (fl === 'tatami' && Math.abs(inf.area - C.area(r.p)) < 100) C.tatami(r, P.module).forEach(m => { const hz = m[2] >= m[3], b = 28, c = '#3f5140'; const s = (x, y, w, h) => M.quad([x, y, zf + 3], [x + w, y, zf + 3], [x + w, y + h, zf + 3], [x, y + h, zf + 3], c); if (hz) { s(m[0], m[1], m[2], b); s(m[0], m[1] + m[3] - b, m[2], b); } else { s(m[0], m[1], b, m[3]); s(m[0] + m[2] - b, m[1], b, m[3]); } });
        }
        if (d.k === 'out') { // 屋外の床の側面
          const zb = k === 0 ? 0 : z0 - 300; for (let i = 0; i < r.p.length; i++) { const a = r.p[i], b = r.p[(i + 1) % r.p.length]; M.quad([...a, zb], [...b, zb], [...b, zf], [...a, zf], k ? P.look.ext : r.type === 'deck' ? '#8a6540' : '#b9b8b2', k ? 0 : 8); }
          if (k > 0) for (const t of inf.traps) { const q = t.map(p => [p[0], p[1], zb]); M.quad(q[0], q[1], q[2], q[3], '#e9e6de'); }
          if (r.type === 'porch' && all) { const c = inf.label, u = roomAt(k + 1, c[0], c[1]); if (!u) { const b = C.bbox(r.p); M.box(I, b[0] - 100, b[1] - 100, z0 + P.ceil + 60, b[2] + 100, b[3] + 100, z0 + P.ceil + 200, { a: ['#dcd8ce', 0], b: ['#dcd8ce', 0], e: ['#dcd8ce', 0], t: [P.roof.color, 0] }); } }
        } else if (all && !tall(r)) for (const t of less(r, inf.traps, lift)) { const q = t.map(p => [p[0], p[1], z0 + Math.min(r.ch || P.ceil, P.floorH - 20)]), y = sty(r); M.quad(q[0], q[1], q[2], q[3], y ? y.ceil : '#fbfaf6', 13); }
      }
      for (const w of D.walls) {
        const T = (s, v) => [w.x1 + w.dx * s + w.nx * v, w.y1 + w.dy * s + w.ny * v], h = w.T / 2, face = (r, g) => !C.isIn(r) ? ext : r.aw && g && root.STYLE && root.STYLE.dir(w, g) === r.aw.s ? [r.aw.c, MAT[r.aw.m] || 0] : [r.wall || P.look.wall, 0], isE = w.kind === 'ext';
        cutUp(w, all && P.floors[k + 1]).forEach((p, i, ps) => {
          const s0 = i ? p.s0 : p.s0 - w.ext0, s1 = i === ps.length - 1 ? p.s1 + w.ext1 : p.s1, mid = (p.s0 + p.s1) / 2;
          const q = T(mid, C.isIn(p.a) ? 200 : -200), u = all && roomAt(k + 1, q[0], q[1]);
          let top = isE ? (u && !C.isOut(u) ? P.floorH : u ? P.floorH - 50 : P.ceil + 250) : tall(p.a) || tall(p.b) ? P.floorH : P.ceil; if (w.h) top = w.h;
          const zt = Math.min(z0 + top, cut), zb = z0 - (k === 0 ? 150 : isE && all ? 60 : 0), col = { a: face(p.a, -1), b: face(p.b, 1), e: isE ? ext : face(p.a), t: [all ? '#efece4' : '#565b61', 0] };
          let s = s0;
          const seg = (a, b, x, y) => { if (b - a > .5 && y - x > .5) M.box(T, a, -h, x, b, h, y, col); };
          for (const o of w.opens) {
            const a = Math.max(s0, o.s0), b = o.s1 >= w.len - 1 ? Math.min(s1, o.s1) : Math.min(s1, o.s1); if (b - a < .5) continue;
            seg(s, a, zb, zt); s = Math.max(s, b);
            if (o.o.type === 'nuki' && !o.o.auto) continue;
            if (o.o.auto) { if (o.o.under) seg(a, b, zb, Math.min(zt, z0 + o.o.under)); if (!o.o.clear) seg(a, b, z0 + P.ceil, zt); continue; }
            seg(a, b, zb, Math.min(zt, z0 + o.o.sill)); seg(a, b, z0 + o.o.sill + o.o.h, zt);
          }
          const nukiEnd = w.opens.some(o => o.o.type === 'nuki' && !o.o.under && o.s1 >= w.len - 2); if (!(nukiEnd && s >= w.len - 2)) seg(s, s1, zb, zt);
          if (k === 0 && isE) M.box(T, s0, -h + 15, 0, s1, h - 15, zb, '#b4b3ad', 8);
        });
      }
      for (const w of D.rails) { const T = (s, v) => [w.x1 + w.dx * s + w.nx * v, w.y1 + w.dy * s + w.ny * v]; M.box(T, -50, -50, z0 - 300, w.len + 50, 50, Math.min(cut, z0 + 1000), P.look.ext, ext[1]); M.box(T, -60, -65, Math.min(cut, z0 + 1000), w.len + 60, 65, Math.min(cut, z0 + 1000) + 40, P.look.sash); }
      D.opens.forEach(q => { if (q.wall) opening(M, q, z0, P, cut); });
      const put = (it, kk) => {
        const d = root.PARTS.LIST[it.type]; if (!d) return; if (!all && d.g === '電気' && (it.z != null ? it.z : d.z || 0) > 1500) return;
        const r = roomAt(kk, it.x, it.y), base = z[k] - (kk < k ? P.floorH : 0), t = r && C.ROOMS[r.type];
        M.map = r && C.isIn(r) && root.STYLE ? root.STYLE.furn(sty(r)) : null;
        M.ceil = Math.min(r && r.ch || P.ceil, P.floorH - 20); M.item(d.stair ? Object.assign({}, it, { h: P.floorH }) : it, !r && kk === 0 ? (all || k === 0 ? 0 : -9999) : base - (t && (kk === 0 || t.k === 'out') ? t.drop || 0 : 0)); M.map = null;
      };
      const climb = kk => C.stairs(P, kk).forEach(s => { if (!s.room) { return; } const b = z[k] - (kk < k ? P.floorH : 0); for (const t of s.t) M.prism(t.p, b + Math.max(0, t.top - 260), b + t.top, '#b98a57', 10); });
      climb(k);
      // 階段の上の、天井と上の階の床の間をふさぐ
      if (all) for (const s of C.stairs(P, k)) { const h = s.cut(P.ceil - 2000); if (!h) continue; h.forEach((a, i) => { const b = h[(i + 1) % h.length], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[1] - a[1]) / l * 60, uy = -(b[0] - a[0]) / l * 60, o = C.inside(h, x + ux, y + uy) ? [x - ux, y - uy] : [x + ux, y + uy], r = C.topRoom(F.rooms, o[0], o[1]); if (r && !tall(r) && C.isIn(r)) M.quad([a[0], a[1], z0 + Math.min(r.ch || P.ceil, P.floorH - 20)], [b[0], b[1], z0 + Math.min(r.ch || P.ceil, P.floorH - 20)], [b[0], b[1], z0 + P.floorH], [a[0], a[1], z0 + P.floorH], '#f1ede4'); }); }
      F.items.forEach(it => put(it, k));
      if (!all && k > 0) { const c = new Mesh(), o = M.v; M.v = c.v; climb(k - 1); M.v = o; for (let i = 0; i < c.v.length; i += 30) if (Math.max(c.v[i + 1], c.v[i + 11], c.v[i + 21]) > P.base * MM - 1.4) for (let j = 0; j < 30; j++) o.push(c.v[i + j]); }
      if (!all && k > 0) P.floors[k - 1].items.forEach(it => { if ((root.PARTS.LIST[it.type] || {}).stair) { const c = new Mesh(), o = M.v; M.v = c.v; put(it, k - 1); M.v = o; for (let i = 0; i < c.v.length; i += 30) { if (Math.max(c.v[i + 1], c.v[i + 11], c.v[i + 21]) > P.base * MM - 1.4) for (let j = 0; j < 30; j++) o.push(c.v[i + j]); } } });
    }
    if (all) roofs(M, P, G, z);
    const b = C.extent(P) || [0, 0, 8000, 6000], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, gz = all || mode === 0 ? 0 : P.base - 1500;
    const gr = new Mesh(); gr.quad([cx - 4e5, cy - 4e5, gz], [cx + 4e5, cy - 4e5, gz], [cx + 4e5, cy + 4e5, gz], [cx - 4e5, cy + 4e5, gz], all || mode === 0 ? '#8fa871' : '#dfe3e6', all || mode === 0 ? 6 : 0);
    return { v: new Float32Array(M.v), g: new Float32Array(M.g), ground: new Float32Array(gr.v), c: [cx * MM, cy * MM], r: Math.max(5, Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 * MM), box: b, H: z[n - 1] * MM, z };
  };

  // --- 行列 ---
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const persp = (f, a, n, r) => { const t = 1 / Math.tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); };
  const orth = (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
  const look = (e, t, up) => { let z = [e[0] - t[0], e[1] - t[1], e[2] - t[2]]; let l = Math.hypot(...z); z = z.map(v => v / l); let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; l = Math.hypot(...x) || 1; x = x.map(v => v / l); const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], d = a => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]); };

  const VS = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec3 c;layout(location=3) in float m;
uniform mat4 uVP,uL;out vec3 P,N,K;flat out float Q;out vec4 S;
void main(){P=p;N=n;K=c;Q=m;S=uL*vec4(p,1.);gl_Position=uVP*vec4(p,1.);}`;
  const FS = `#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 P,N,K;flat in float Q;in vec4 S;out vec4 o;
uniform vec3 uEye,uSun,uDir,uHz;uniform float uSunI,uA,uSh,uFog,uTx;uniform sampler2DShadow uMap;
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
float h2(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float ln(float x,float p,float w){float a=fwidth(x),d=abs(fract(x/p-.5)-.5)*p;return (1.-smoothstep(w*.5,w*.5+a*1.2,d))*(1.-smoothstep(.25,.7,a/p));}
void main(){
 vec3 n=normalize(N),v=uDir.x>8.?normalize(uEye-P):uDir;if(dot(n,v)<0.)n=-n;
 vec3 c=pow(K,vec3(2.2));int q=int(Q+.5);float H=abs(n.x)>abs(n.z)?P.z:P.x;
 if(uTx>.5){
 if(q==1||q==11){float w=q==1?.15:.145;float r=floor(P.z/w);float e=h1(r+3.);float x=P.x+e*1.8;float s=floor(x/1.8);c*=.84+.28*h2(vec2(r,s));c*=.94+.12*ns(vec2(P.x*3.,P.z*70.));c*=1.-.45*max(ln(P.z,w,q==1?.003:.01),q==1?ln(x,1.8,.003):0.);}
 else if(q==2){c*=.93+.1*ns(vec2(P.x*60.,P.z*60.));}
 else if(q==3){vec2 u=abs(n.y)>.5?P.xz:vec2(H,P.y);c*=1.-.22*max(ln(u.x,.3,.006),ln(u.y,.3,.006));c*=.97+.05*h2(floor(u/.3));}
 else if(q==4){float r=floor(P.y/.455);c*=1.-.3*ln(P.y,.1517,.008);c*=1.-.18*ln(H,3.03,.008);c*=.97+.05*ns(vec2(H*9.,P.y*30.));}
 else if(q==5){float u=P.y/max(.2,sqrt(1.-n.y*n.y));float r=floor(u/.2);c*=.86+.24*h2(vec2(r,floor((H+mod(r,2.)*.3)/.6)));c*=1.-.45*ln(u,.2,.014);c*=1.-.25*ln(H+mod(r,2.)*.3,.6,.008);}
 else if(q==6){c*=.78+.3*ns(P.xz*2.2)+.16*ns(P.xz*17.+P.y*9.);}
 else if(q==7){c*=.85+.25*h1(floor(H/.12));c*=.92+.14*ns(vec2(H*60.,P.y*2.));c*=1.-.5*ln(H,.12,.007);}
 else if(q==8){vec2 u=abs(n.y)>.5?P.xz:vec2(H,P.y);c*=.92+.12*ns(u*6.)+.04*ns(u*50.);}
 else if(q==9){float r=floor(P.y/.07);c*=.85+.28*h2(vec2(r,floor((H+mod(r,2.)*.115)/.23)));c=mix(c,vec3(.55),.7*max(ln(P.y,.07,.008),ln(H+mod(r,2.)*.115,.23,.008)));}
 else if(q==10){float a=abs(n.y)>.5?ns(vec2(P.x*4.,P.z*45.)):ns(vec2(H*45.,P.y*4.));c*=.88+.2*a;}
 else if(q==13){c*=1.55;} // 天井は下からの照り返しの分だけ明るく
 else if(q==12){c*=.88+.2*ns(P.xz*120.);}}
 float d=max(dot(n,uSun),0.),sh=1.;
 if(uSh>.5&&d>0.){vec3 s=S.xyz*.5+.5;float b=.0006+.0016*(1.-d);if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.){sh=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)sh+=texture(uMap,vec3(s.xy+vec2(i,j)/2400.,s.z-b));sh/=9.;}}
 vec3 amb=mix(vec3(.47,.44,.40),vec3(.50,.55,.62),n.y*.5+.5)+.05*n.x+.03*n.z;
 vec3 L=amb+.14*max(dot(n,v),0.)+vec3(1.,.93,.80)*uSunI*d*sh;
 c*=L;float a=uA;
 if(a<1.){float f=pow(1.-abs(dot(n,v)),3.);c=mix(c,vec3(.75,.85,.95),.4+.4*f);a=mix(a,.75,f);}
 c=c/(1.+c*.18)*1.12;float fg=uFog*smoothstep(50.,220.,length(P.xz-uEye.xz));c=pow(c,vec3(1./2.2));c=mix(c,uHz,fg);o=vec4(c,a);}`;
  const SVS = `#version 300 es
layout(location=0) in vec3 p;uniform mat4 uL;void main(){gl_Position=uL*vec4(p,1.);}`, SFS = `#version 300 es
precision mediump float;void main(){}`;
  const BVS = `#version 300 es
out vec2 u;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);u=p;gl_Position=vec4(p*2.-1.,.9999,1.);}`, BFS = `#version 300 es
precision mediump float;in vec2 u;out vec4 o;uniform vec3 a,b;uniform vec2 k;void main(){o=vec4(mix(b,a,smoothstep(k.x,k.y,u.y)),1.);}`;

  V.Renderer = function (cv) {
    const gl = cv.getContext('webgl2', { antialias: true, alpha: false }); if (!gl) return null;
    const prog = (v, f) => { const p = gl.createProgram();[[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(s => { const h = gl.createShader(s[0]); gl.shaderSource(h, s[1]); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }); gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
    const A = prog(VS, FS), B = prog(SVS, SFS), K = prog(BVS, BFS), SZ = 2400, empty = gl.createVertexArray();
    const buf = () => { const a = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b);[[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]].forEach(q => { gl.enableVertexAttribArray(q[0]); gl.vertexAttribPointer(q[0], q[1], gl.FLOAT, false, 40, q[2]); }); return { a, b, n: 0 }; };
    const S = { v: buf(), g: buf(), ground: buf() }, tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SZ, SZ, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(q => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let sc = null, sunKey = '', LM = new Float32Array(16);
    const R = { gl, get scene() { return sc; } };
    R.set = function (s) { sc = s; sunKey = ''; for (const k in S) { gl.bindBuffer(gl.ARRAY_BUFFER, S[k].b); gl.bufferData(gl.ARRAY_BUFFER, s[k], gl.STATIC_DRAW); S[k].n = s[k].length / 10; } };
    const draw = b => { if (b.n) { gl.bindVertexArray(b.a); gl.drawArrays(gl.TRIANGLES, 0, b.n); } };
    // cam:{eye,target,fov} または {ortho:[半幅,半高],eye,target}
    R.render = function (cam, sun, o) {
      o = o || {}; const w = cv.width, h = cv.height, day = sun.z > .02, sv = [sun.x, sun.z, sun.y], key = sv.map(v => v.toFixed(4)).join();
      if (key !== sunKey && day) {
        sunKey = key; const r = sc.r + 5, c = [sc.c[0], 2, sc.c[1]], e = c.map((v, i) => v + sv[i] * 60); LM = mul(orth(r, r, 1, 120), look(e, c, Math.abs(sv[1]) > .98 ? [0, 0, 1] : [0, 1, 0]));
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SZ, SZ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.useProgram(B.p); gl.uniformMatrix4fv(B.u.uL, false, LM); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); draw(S.v); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, w, h); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      const dusk = Math.min(1, Math.max(0, 1 - sun.alt / 18)), HZ = [.84 + .1 * dusk, .90 - .08 * dusk, .94 - .22 * dusk];
      if (!o.plain) { gl.depthMask(false); gl.useProgram(K.p); gl.uniform3f(K.u.a, .42 + .1 * dusk, .62 - .06 * dusk, .84 - .08 * dusk); const dy = cam.target[1] - cam.eye[1], dh = Math.hypot(cam.target[0] - cam.eye[0], cam.target[2] - cam.eye[2]) || .001, hz = .5 - dy / dh / Math.tan((cam.fov || .8) / 2) / 2; gl.uniform3fv(K.u.b, HZ); gl.uniform2f(K.u.k, hz - .02, hz + .5); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); }
      const asp = w / h, VP = mul(cam.ortho ? orth(cam.ortho[0], cam.ortho[1], .1, 300) : persp(cam.fov || .8, asp, cam.near || .15, 700), look(cam.eye, cam.target, [0, 1, 0])), u = A.u;
      gl.useProgram(A.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uL, false, LM); gl.uniform3fv(u.uEye, cam.eye);
      if (cam.ortho) { const d = [0, 1, 2].map(i => cam.eye[i] - cam.target[i]), l = Math.hypot(...d); gl.uniform3f(u.uDir, d[0] / l, d[1] / l, d[2] / l); } else gl.uniform3f(u.uDir, 9, 0, 0);
      gl.uniform3fv(u.uSun, sv); gl.uniform3fv(u.uHz, HZ); gl.uniform1f(u.uSunI, day ? Math.min(1, .25 + sun.z * 1.6) * (o.plain ? .35 : .95) : 0); gl.uniform1f(u.uSh, day && !o.plain ? 1 : 0); gl.uniform1f(u.uFog, o.plain ? 0 : 1); gl.uniform1f(u.uTx, 1); gl.uniform1f(u.uA, 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.uMap, 0);
      draw(S.v); if (!o.plain) draw(S.ground);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(u.uA, o.plain ? .6 : .3); draw(S.g); gl.depthMask(true); gl.disable(gl.BLEND);
    };
    return R;
  };
  root.VIEW3D = V;
})(window);
