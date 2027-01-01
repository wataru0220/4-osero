// ===== 既存の図面の取り込み：写真・画像／PDF／DXF／JWW（Jw_cad） =====
// 読み取りはすべてこの端末の中で行い、図面をどこにも送らない
// 取り込んだもの：画像 {src,w,h,t}（px）／CAD {cad:1,w,h,l,t}（mm。l=[x1,y1,x2,y2,…]、t=[[x,y,大きさ,向き,文字]…]）
(function (root) {
  'use strict';
  const C = root.CORE, I = {}, CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', PKG = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/', r1 = v => Math.round(v * 10) / 10;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  // ---- 線の集まり ----
  function Pen() {
    const l = [], t = [];
    return {
      l, t, line(a, b, c, d) { if ([a, b, c, d].every(isFinite)) l.push(a, b, c, d); },
      // だ円の弧：中心・半径・始まり・回る角・傾き・つぶれ
      arc(x, y, r, s, sw, tilt = 0, flat = 1) { const n = Math.max(4, Math.ceil(Math.abs(sw) / .2)), ct = Math.cos(tilt), st = Math.sin(tilt); let p = null; for (let i = 0; i <= n; i++) { const a = s + sw * i / n, u = Math.cos(a) * r, v = Math.sin(a) * r * flat, q = [x + u * ct - v * st, y + u * st + v * ct]; if (p) this.line(p[0], p[1], q[0], q[1]); p = q; } },
      text(x, y, h, a, s) { s = String(s).trim(); if (s && isFinite(x) && isFinite(y)) t.push([x, y, h, a, s]); }
    };
  }
  // 上向きのyを図面（下向き）に直し、左上を0にそろえ、k倍して mm にする
  function finish(p, k) {
    if (!p.l.length) throw new Error('empty'); let b = [1e15, 1e15, -1e15, -1e15]; for (let i = 0; i < p.l.length; i += 2) { const x = p.l[i], y = p.l[i + 1]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y; }
    return { cad: 1, w: r1((b[2] - b[0]) * k), h: r1((b[3] - b[1]) * k), l: p.l.map((v, i) => r1(i % 2 ? (b[3] - v) * k : (v - b[0]) * k)), t: p.t.map(q => [r1((q[0] - b[0]) * k), r1((b[3] - q[1]) * k), r1(q[2] * k), -q[3], q[4]]) };
  }

  // ---- JWW ---- 図形の前にある設定は使わず、レイヤグループごとの縮尺だけを読む
  I.jww = function (buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf), sj = new TextDecoder('shift_jis'); let p = 8;
    if (sj.decode(u8.subarray(0, 8)) !== 'JwwData.') throw new Error('not jww');
    const B = () => v.getUint8(p++), H = () => { p += 2; return v.getUint16(p - 2, true); }, D = () => { p += 4; return v.getUint32(p - 4, true); }, F = () => { p += 8; return v.getFloat64(p - 8, true); }, S = () => { let n = B(); if (n === 255) { n = H(); if (n === 65535) n = D(); } p += n; return sj.decode(u8.subarray(p - n, p)); };
    const ver = D(); S(); D(); D(); const grp = []; for (let g = 0; g < 16; g++) { D(); D(); grp.push({ no: g, den: F(), pen: Pen(), n: 0 }); D(); p += 128; }
    let i = p; const nm = 'CData'; for (; i < u8.length - 16; i++) if (u8[i] === 255 && u8[i + 1] === 255 && v.getUint16(i + 2, true) === ver && [...nm].every((c, j) => u8[i + 6 + j] === c.charCodeAt(0))) break; if (i >= u8.length - 16) throw new Error('empty'); p = i - 2;
    const cls = [null], blocks = new Map(), inserts = [];
    const head = () => { D(); const st = B(), col = H(); if (ver >= 351) H(); H(); const g = H(); H(); return { st, col, g: g & 15 }; }, sen = () => { const h = head(); return [h, F(), F(), F(), F()]; };
    const moji = () => { const h = head(), x = F(), y = F(), x2 = F(), y2 = F(); D(); F(); const hh = F(); F(); const a = F(); S(); return [h, x, y, x2, y2, hh, a * Math.PI / 180, S()]; }, ten = () => { const h = head(); F(); F(); D(); if (h.st === 100) { D(); F(); F(); } };
    const one = to => {
      const t = H(); let n; if (t === 65535) { H(); const l = H(); n = sj.decode(u8.subarray(p, p + l)); p += l; cls.push(n); } else if (t & 0x8000) n = cls[t & 0x7fff]; else throw new Error('tag'); cls.push(null);
      const put = (g, f) => { const q = to || grp[g].pen; f(q); if (!to) grp[g].n++; }, txt = m => put(m[0].g, q => q.text((m[1] + m[3]) / 2, (m[2] + m[4]) / 2 + m[5] / 2, m[5], m[6], m[7]));
      if (n === 'CDataSen') { const s = sen(); if (s[0].st !== 9) put(s[0].g, q => q.line(s[1], s[2], s[3], s[4])); }
      else if (n === 'CDataEnko') { const h = head(), a = [F(), F(), F(), F(), F(), F(), F()], all = D(); put(h.g, q => q.arc(a[0], a[1], a[2], all ? 0 : a[3], all ? 6.2832 : a[4], a[5], a[6] || 1)); }
      else if (n === 'CDataTen') ten(); else if (n === 'CDataMoji') txt(moji());
      else if (n === 'CDataSunpou') { const s = sen(); put(s[0].g, q => q.line(s[1], s[2], s[3], s[4])); txt(moji()); if (ver >= 420) { H(); sen(); sen(); for (let j = 0; j < 4; j++) ten(); } }
      else if (n === 'CDataSolid') { const h = head(); p += 64; if (h.col === 10) D(); }
      else if (n === 'CDataBlock') { const h = head(); inserts.push({ g: h.g, to, x: F(), y: F(), sx: F(), sy: F(), a: F(), id: D() }); }
      else if (n === 'CDataList') { head(); const id = D(); D(); D(); S(); const q = Pen(); blocks.set(id, q); many(q); } else throw new Error('class ' + n);
    };
    const many = to => { let c = H(); if (c === 65535) c = D(); for (let j = 0; j < c; j++) one(to); }; many(null);
    try { many(null); } catch (e) { } // ブロック（部品）の定義。読めなくても、ほかの線は使える
    for (const s of inserts) { const q = blocks.get(s.id), to = s.to || grp[s.g].pen; if (!q || q === to) continue; const ca = Math.cos(s.a), sa = Math.sin(s.a), T = (x, y) => [s.x + x * s.sx * ca - y * s.sy * sa, s.y + x * s.sx * sa + y * s.sy * ca]; const l = q.l.slice(); for (let j = 0; j < l.length; j += 4) to.line(...T(l[j], l[j + 1]), ...T(l[j + 2], l[j + 3])); if (!s.to) grp[s.g].n += l.length / 4; }
    const out = grp.filter(g => g.pen.l.length && g.den > 0).map(g => ({ name: `グループ${g.no.toString(16).toUpperCase()}（縮尺 1/${Math.round(g.den * 100) / 100}・線${g.n.toLocaleString()}本）`, n: g.n, cad: finish(g.pen, g.den) })); if (!out.length) throw new Error('empty'); return out.sort((a, b) => b.n - a.n);
  };

  // ---- DXF ----
  I.dxf = function (buf) {
    let s; try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { s = new TextDecoder('shift_jis').decode(buf); } if (/^AutoCAD Binary DXF/.test(s)) throw new Error('binary');
    const L = s.split(/\r\n|\n|\r/), E = []; let e = null, sec = '', unit = 0, hv = ''; const blocks = new Map(); let blk = null, main = [];
    for (let i = 0; i + 1 < L.length; i += 2) {
      const c = parseInt(L[i], 10), v = L[i + 1]; if (isNaN(c)) { if (L[i].trim() === '') { i--; continue; } throw new Error('not dxf'); }
      if (c === 0) { const t = v.trim(); e = { t, g: [] }; if (t === 'SECTION' || t === 'ENDSEC') sec = ''; else if (t === 'BLOCK') blk = { e, list: [] }; else if (t === 'ENDBLK') { if (blk) { const n = blk.e.g.find(q => q[0] === 2); if (n) blocks.set(n[1].trim(), blk); } blk = null; } else if (sec === 'ENTITIES') main.push(e); else if (sec === 'BLOCKS' && blk) blk.list.push(e); }
      else if (e) { if (e.t === 'SECTION' && c === 2) sec = v.trim(); if (c === 9) hv = v.trim(); if (c === 70 && hv === '$INSUNITS') unit = parseInt(v, 10); e.g.push([c, v]); }
    }
    const P = Pen(), rad = Math.PI / 180;
    const run = (list, T, k, depth) => {
      for (let i = 0; i < list.length; i++) {
        const q = list[i], n = (c, d = 0) => { const a = q.g.find(z => z[0] === c); return a ? parseFloat(a[1]) : d; }, str = c => { const a = q.g.find(z => z[0] === c); return a ? a[1] : ''; }; if (n(67) === 1 || n(60) === 1) continue;
        const ln = (a, b, c, d) => P.line(...T(a, b), ...T(c, d)), arc = (x, y, r, a0, sw, fl = 1, tl = 0) => { const m = Pen(); m.arc(x, y, r, a0, sw, tl, fl); for (let j = 0; j < m.l.length; j += 4) ln(m.l[j], m.l[j + 1], m.l[j + 2], m.l[j + 3]); };
        const poly = (v, close) => { for (let j = 0; j + (close ? 0 : 1) < v.length; j++) { const a = v[j], b = v[(j + 1) % v.length]; if (Math.abs(a[2] || 0) < .01) ln(a[0], a[1], b[0], b[1]); else { const th = 4 * Math.atan(a[2]), d = Math.hypot(b[0] - a[0], b[1] - a[1]), h = d / 2 / Math.tan(th / 2), cx = (a[0] + b[0]) / 2 - (b[1] - a[1]) / d * h, cy = (a[1] + b[1]) / 2 + (b[0] - a[0]) / d * h; if (d > 0) arc(cx, cy, Math.hypot(a[0] - cx, a[1] - cy), Math.atan2(a[1] - cy, a[0] - cx), th); } } };
        if (q.t === 'LINE') ln(n(10), n(20), n(11), n(21)); else if (q.t === 'CIRCLE') arc(n(10), n(20), n(40), 0, 6.2832); else if (q.t === 'ARC') { let w = n(51) - n(50); while (w <= 0) w += 360; arc(n(10), n(20), n(40), n(50) * rad, w * rad); }
        else if (q.t === 'ELLIPSE') { const a = Math.hypot(n(11), n(21)); arc(n(10), n(20), a, n(41), n(42, 6.2832) - n(41), n(40, 1), Math.atan2(n(21), n(11))); }
        else if (q.t === 'LWPOLYLINE') { const v = []; for (const z of q.g) { if (z[0] === 10) v.push([parseFloat(z[1]), 0, 0]); else if (v.length && z[0] === 20) v[v.length - 1][1] = parseFloat(z[1]); else if (v.length && z[0] === 42) v[v.length - 1][2] = parseFloat(z[1]); } poly(v, n(70) & 1); }
        else if (q.t === 'POLYLINE') { const v = []; while (i + 1 < list.length && list[i + 1].t === 'VERTEX') { const z = list[++i], m = c => { const a = z.g.find(y => y[0] === c); return a ? parseFloat(a[1]) : 0; }; v.push([m(10), m(20), m(42)]); } poly(v, n(70) & 1); }
        else if (q.t === 'TEXT' || q.t === 'MTEXT') { const tx = (q.t === 'MTEXT' ? q.g.filter(z => z[0] === 3).map(z => z[1]).join('') : '') + str(1), c = tx.replace(/\\P/g, ' ').replace(/\\U\+([0-9A-F]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\[A-Za-z][^;\\]*;|[{}]|%%[a-z]/gi, ''), h = n(40, 200), a = n(50) * rad, w = [...c].reduce((m, z) => m + (z.charCodeAt(0) < 256 ? .5 : 1), 0) * h, o = T(n(10) + (q.t === 'TEXT' ? Math.cos(a) * w / 2 : 0), n(20) + (q.t === 'TEXT' ? h / 2 : 0)); P.text(o[0], o[1], h * k, a, c); }
        else if (q.t === 'INSERT' && depth < 6) { const b = blocks.get(str(2).trim()); if (!b) continue; const bx = parseFloat((b.e.g.find(z => z[0] === 10) || [0, 0])[1]), by = parseFloat((b.e.g.find(z => z[0] === 20) || [0, 0])[1]), sx = n(41, 1), sy = n(42, 1), a = n(50) * rad, X = n(10), Y = n(20); run(b.list, (x, y) => { const u = (x - bx) * sx, w = (y - by) * sy; return T(X + u * Math.cos(a) - w * Math.sin(a), Y + u * Math.sin(a) + w * Math.cos(a)); }, k * Math.abs(sy), depth + 1); }
      }
    };
    run(main, (x, y) => [x, y], 1, 0); let k = { 1: 25.4, 2: 304.8, 5: 10, 6: 1000 }[unit] || 1; const o = finish(P, k); if (!unit && Math.max(o.w, o.h) < 200) return [{ name: 'DXF', n: P.l.length / 4, cad: finish(P, 1000) }]; return [{ name: 'DXF', n: P.l.length / 4, cad: o }];
  };

  // ---- PDF ---- 読み取り部品（pdf.js・無料）は、PDFを開くときだけ読み込む
  let pj = null; const lib = () => pj || (pj = new Promise((ok, ng) => { const s = document.createElement('script'); s.src = CDN + 'pdf.min.js'; s.integrity = 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e'; s.crossOrigin = 'anonymous'; s.onload = () => { root.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js'; ok(root.pdfjsLib); }; s.onerror = () => { pj = null; ng(new Error('net')); }; document.head.append(s); }));
  I.pdf = async function (buf) { const L = await lib(), d = await L.getDocument({ data: buf, cMapUrl: PKG + 'cmaps/', cMapPacked: true, standardFontDataUrl: PKG + 'standard_fonts/', isEvalSupported: false }).promise; return { pages: d.numPages, page: n => pdfPage(d, n) }; };
  async function pdfPage(d, n) {
    const g = await d.getPage(n), v0 = g.getViewport({ scale: 1 }), z = Math.min(3400 / Math.max(v0.width, v0.height), 5), v = g.getViewport({ scale: z }), c = canvas(v.width, v.height), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await g.render({ canvasContext: x, viewport: v, intent: 'print' }).promise;
    const t = (await g.getTextContent()).items.filter(i => i.str.trim()).map(i => { const h = Math.hypot(i.transform[2], i.transform[3]), a = Math.atan2(i.transform[1], i.transform[0]), q = v.convertToViewportPoint(i.transform[4] + Math.cos(a) * i.width / 2 - Math.sin(a) * h / 2, i.transform[5] + Math.sin(a) * i.width / 2 + Math.cos(a) * h / 2); return [q[0], q[1], h * z, 0, i.str.trim()]; });
    const m = t.map(q => q[4]).join(' ').normalize('NFKC').match(/1\s*[\/:]\s*(20|30|40|50|60|75|80|100|125|150|200|250|300|500)(?!\d)/); return { c, t, mm: 25.4 / 72 / z, den: m ? +m[1] : 0 };
  }

  // ---- 画像 ----
  I.image = blob => new Promise((ok, ng) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { const r = Math.min(1, 3400 / Math.max(im.width, im.height)), c = canvas(im.width * r, im.height * r), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok({ c, t: [], mm: 0, den: 0 }); }; im.onerror = () => { URL.revokeObjectURL(u); ng(new Error('image')); }; im.src = u; });
  // 写真のゆがみを直す：四隅 q（左上から右回り）を長方形に。ratio=横/縦（0なら見た目から）
  I.warp = function (c, q, ratio) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let W = (d(q[0], q[1]) + d(q[3], q[2])) / 2, H = (d(q[0], q[3]) + d(q[1], q[2])) / 2; if (ratio) H = W / ratio; const k = Math.min(1, 2400 / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k);
    const [a, b, e, f] = q, dx1 = b[0] - e[0], dx2 = f[0] - e[0], dy1 = b[1] - e[1], dy2 = f[1] - e[1], sx = a[0] - b[0] + e[0] - f[0], sy = a[1] - b[1] + e[1] - f[1], den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den, A = b[0] - a[0] + g * b[0], B = f[0] - a[0] + h * f[0], D = b[1] - a[1] + g * b[1], E = f[1] - a[1] + h * f[1];
    const S = c.getContext('2d').getImageData(0, 0, c.width, c.height), o = canvas(W, H), ox = o.getContext('2d'), O = ox.createImageData(W, H), s = S.data, t = O.data, w = c.width;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const u = (x + .5) / W, v = (y + .5) / H, z = g * u + h * v + 1, X = Math.max(0, Math.min(w - 1.001, (A * u + B * v + a[0]) / z)), Y = Math.max(0, Math.min(c.height - 1.001, (D * u + E * v + a[1]) / z)), X0 = X | 0, Y0 = Y | 0, fx = X - X0, fy = Y - Y0, j = (Y0 * w + X0) * 4, n = X0 + 1 < w ? 4 : 0, m = Y0 + 1 < c.height ? w * 4 : 0; for (let l = 0; l < 3; l++) t[i + l] = (s[j + l] * (1 - fx) + s[j + n + l] * fx) * (1 - fy) + (s[j + m + l] * (1 - fx) + s[j + m + n + l] * fx) * fy; t[i + 3] = 255; }
    ox.putImageData(O, 0, 0); return o;
  };
  // 範囲 [x0,y0,x1,y1] だけにする
  I.cropImage = function (p, b) { const w = b[2] - b[0], h = b[3] - b[1], k = Math.min(1, 3000 / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(p.c, b[0], b[1], w, h, 0, 0, c.width, c.height); return { src: c.toDataURL('image/jpeg', .86), w: c.width, h: c.height, t: p.t.filter(q => q[0] > b[0] && q[0] < b[2] && q[1] > b[1] && q[1] < b[3]).map(q => [(q[0] - b[0]) * k, (q[1] - b[1]) * k, q[2] * k, q[3], q[4]]) }; };
  I.cropCad = function (a, b) {
    const l = [], w = b[2] - b[0], h = b[3] - b[1]; // はみ出す線は枠で切る
    for (let i = 0; i < a.l.length; i += 4) { const x = a.l[i] - b[0], y = a.l[i + 1] - b[1], dx = a.l[i + 2] - a.l[i], dy = a.l[i + 3] - a.l[i + 1]; let s = 0, e = 1; for (const [p, q] of [[-dx, x], [dx, w - x], [-dy, y], [dy, h - y]]) { if (p === 0) { if (q < 0) e = -1; } else { const r = q / p; if (p < 0) s = Math.max(s, r); else e = Math.min(e, r); } } if (s < e) l.push(r1(x + dx * s), r1(y + dy * s), r1(x + dx * e), r1(y + dy * e)); }
    return { cad: 1, w, h, l, t: a.t.filter(q => q[0] > b[0] && q[0] < b[2] && q[1] > b[1] && q[1] < b[3]).map(q => [r1(q[0] - b[0]), r1(q[1] - b[1]), q[2], q[3], q[4]]) };
  };
  // ファイルに保存した取り込み図面の形を確かめる
  I.check = function (a) { if (typeof a === 'string') return a.startsWith('data:image/') ? a : null; if (!a || typeof a !== 'object') return null; const n = v => typeof v === 'number' && isFinite(v), t = (Array.isArray(a.t) ? a.t : []).filter(q => Array.isArray(q) && q.slice(0, 4).every(n)).map(q => [q[0], q[1], q[2], q[3], String(q[4])]); if (!n(a.w) || !n(a.h) || a.w <= 0 || a.h <= 0) return null; if (a.cad) return Array.isArray(a.l) && a.l.length % 4 === 0 && a.l.every(n) ? { cad: 1, w: a.w, h: a.h, l: a.l, t } : null; return typeof a.src === 'string' && a.src.startsWith('data:image/') ? { src: a.src, w: a.w, h: a.h, t } : null; };

  // ---- 図面から部屋を拾う ---- 1px=20mm の白黒にして、壁（平行な2本の線か太い線）に囲まれた四角を探す
  const PX = 20;
  // 畳の縁や建具の枠のように、ごく細い間隔（2〜4.5cm）で並ぶ同じ長さの線は、壁ではないので除く。k=mmへの倍率
  function thin(l, k) {
    const n = l.length / 4, drop = new Uint8Array(n); for (const v of [0, 1]) {
      const b = []; for (let i = 0; i < n; i++) { const j = i * 4, d = Math.abs(l[j + v] - l[j + 2 + v]) * k, e = Math.abs(l[j + 1 - v] - l[j + 3 - v]) * k; if (d < 2 && e > 600) b.push([l[j + v] * k, Math.min(l[j + 1 - v], l[j + 3 - v]) * k, Math.max(l[j + 1 - v], l[j + 3 - v]) * k, i]); }
      b.sort((p, q) => p[0] - q[0]); b.forEach((p, i) => { for (let j = i + 1; j < b.length && b[j][0] - p[0] < 45; j++) { const q = b[j]; if (q[0] - p[0] > 20 && Math.min(p[2], q[2]) - Math.max(p[1], q[1]) > .85 * Math.max(p[2] - p[1], q[2] - q[1])) drop[p[3]] = drop[q[3]] = 1; } });
    } return drop;
  }
  I.mask = function (a, img, u) {
    const mh = u.w * a.h / a.w, W = Math.ceil(u.w / PX), H = Math.ceil(mh / PX); if (W * H > 4e7) return null; const c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(W * H), k = W / a.w; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    if (a.cad) { x.strokeStyle = '#000'; x.lineWidth = 1.3; x.beginPath(); const no = thin(a.l, u.w / a.w); for (let i = 0; i < a.l.length; i += 4) { if (no[i / 4]) continue; x.moveTo(a.l[i] * k, a.l[i + 1] * k); x.lineTo(a.l[i + 2] * k, a.l[i + 3] * k); } x.stroke(); } else { x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, W, H); }
    const s = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H); for (let i = 0; i < g.length; i++) g[i] = s[i * 4] * .3 + s[i * 4 + 1] * .59 + s[i * 4 + 2] * .11;
    const J = new Float64Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let r = 0; for (let X = 0; X < W; X++) { r += g[y * W + X]; J[(y + 1) * (W + 1) + X + 1] = J[y * (W + 1) + X + 1] + r; } }
    const R = 25; for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const a0 = Math.max(0, X - R), b0 = Math.min(W, X + R), a1 = Math.max(0, y - R), b1 = Math.min(H, y + R), m = (J[b1 * (W + 1) + b0] - J[a1 * (W + 1) + b0] - J[b1 * (W + 1) + a0] + J[a1 * (W + 1) + a0]) / ((b0 - a0) * (b1 - a1)); d[y * W + X] = g[y * W + X] < m * .88 - 6 ? 1 : 0; }
    return { W, H, d, x: u.x, y: u.y };
  };
  I.room = function (m, X, Y) {
    const cx = Math.round((X - m.x) / PX), cy = Math.round((Y - m.y) / PX); if (cx < 5 || cy < 5 || cx > m.W - 5 || cy > m.H - 5) return null;
    const at = (v, p, q) => { const x = v ? p : q, y = v ? q : p; return x >= 0 && y >= 0 && x < m.W && y < m.H && m.d[y * m.W + x]; };
    const cov = (v, p, lo, hi) => { let n = 0; for (let q = lo; q <= hi; q++) if (at(v, p, q) || at(v, p + 1, q)) n++; return n / (hi - lo + 1); };
    // v=縦の壁を探す。from から dir へ進み、最初に見つかった壁の中心と手前の面を返す
    const wall = (v, from, dir, lo, hi, need) => { const e = Math.max(1, Math.round((hi - lo) * .06)); lo += e; hi -= e; for (let i = 8; i < 500; i++) { const p = from + dir * i; if (p < 0 || p > (v ? m.W : m.H)) break; if (cov(v, p, lo, hi) < need) continue; let last = 0; for (let j = 5; j <= 13; j++) if (cov(v, p + dir * j, lo, hi) >= need * .75) last = j; if (last) return { c: p + dir * last / 2, f: p }; } return null; };
    let b = null, r = [cx - 20, cy - 20, cx + 20, cy + 20];
    for (let n = 0; n < 4; n++) { const need = n ? .5 : .7, w = [wall(1, cx, -1, r[1], r[3], need), wall(0, cy, -1, r[0], r[2], need), wall(1, cx, 1, r[1], r[3], need), wall(0, cy, 1, r[0], r[2], need)]; if (w.every(Boolean)) b = w; r = w.map((q, i) => q ? q.f : r[i]); }
    if (!b) return null; const o = [m.x + b[0].c * PX, m.y + b[1].c * PX, m.x + b[2].c * PX, m.y + b[3].c * PX]; return o[2] - o[0] < 600 || o[3] - o[1] < 600 || o[2] - o[0] > 16000 || o[3] - o[1] > 16000 ? null : o;
  };
  // 図面の文字 → 部屋の種類
  const WORDS = [['ldk', /^LDK|リビング.*ダイニング/i], ['ld', /^LD$|^LD[^K]/i], ['dk', /^DK/i], ['sic', /シューズ|SIC|土間収納/i], ['wic', /WIC|ウォークイン|ウォーク/i], ['pantry', /パントリ/], ['closet', /クローゼ|クロゼ|^CL\.?$|^CLO/i], ['oshiire', /押入|押し入/], ['monoire', /物入|収納|納戸庫/], ['nando', /納戸/], ['tokonoma', /床の間|^床$/], ['butsuma', /仏間/], ['washitsu', /和室|^座敷|客間|茶の間/], ['bed', /主寝室|寝室/], ['kids', /子供|子ども|こども/], ['study', /書斎/], ['senmen', /洗面|脱衣|洗濯/], ['bath', /浴室|^風呂|^UB|ユニットバス/i], ['toilet', /トイレ|便所|^WC$/i], ['kitchen', /キッチン|台所|厨房|^K$/], ['dining', /ダイニング/], ['shokudo', /食堂/], ['living', /リビング/], ['ima', /居間/], ['kaji', /家事|ユーティリ/], ['genkan', /玄関(?!ポ)/], ['porch', /ポーチ/], ['rouka', /廊下|ローカ/], ['engawa', /縁側|広縁/], ['hall', /ホール/], ['kaidan', /階段/], ['garage', /車庫|ガレージ/], ['doma', /土間/], ['balcony', /バルコニ|ベランダ/], ['deck', /デッキ/], ['terrace', /テラス/], ['sun', /サンルーム/], ['fukinuke', /吹抜|吹き抜/], ['room', /洋室|居室|個室|事務|休憩/]];
  I.jo = s => parseFloat((s.normalize('NFKC').replace(/\s/g, '').match(/([\d.]+)(帖|畳|J)/i) || [])[1]) || 0;
  I.word = s => { s = s.normalize('NFKC').replace(/\s/g, ''); s = s.replace(/^[（(【\[]+/, ''); const core = s.replace(/[（(【\[）)】\]].*$/, '').replace(/[\d.]+(帖|畳|J|㎡|m2).*$/i, ''); if (!core || core.length > 8 || /[=:\/]|サッシ|新設|既存|撤去|交換|スペース|洗濯機|から|用口|システム|下駄箱|建具|棚|下部|上部|床下|小屋/.test(core)) return null; s = core; const w = WORDS.find(q => q[1].test(s)); return w ? { type: w[0], name: s } : null; };
  root.IMPORT = I;
})(typeof window !== 'undefined' ? window : globalThis);
