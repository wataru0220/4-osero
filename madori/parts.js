// ===== 部品（家具・設備・階段・外構）: 平面記号と立体を同じ定義から作る =====
// 部品の中の座標：x=左→右 0..w、y=奥(壁側)→手前 0..d、z=床から上。単位 mm
// 立体：b 箱 / c 円柱(r2で円すい台) / p 多角柱 / t 上がすぼむ箱 / s 球 / w 車輪
// 平面：r 四角 / c 円 / e だ円 / l 線 / pl 折れ線 / tx 文字
(function (root) {
  'use strict';
  const B = (x, y, z, w, d, h, c, m) => ['b', x, y, z, w, d, h, c, m || 0], Cy = (x, y, z, r, h, c, r2) => ['c', x, y, z, r, h, c, r2 == null ? r : r2];
  const WH = '#f4f4f2', GR = '#c9ccce', DK = '#3b3e42', WD = '#b98a57', WD2 = '#8a5f38', ST = '#aeb4b8', FAB = '#8f9a86', LINEN = '#f1eee6', G = 10;
  const legs = (w, d, h, c, t) => [[40, 40], [w - 40 - t, 40], [40, d - 40 - t], [w - 40 - t, d - 40 - t]].map(p => B(p[0], p[1], 0, t, t, h, c, G));
  const chair = (x, y, back, c) => { // back: 背もたれの向き n/s/e/w
    const s = 420, o = [B(x, y, 400, s, s, 50, c, G)];
    [[0, 0], [s - 35, 0], [0, s - 35], [s - 35, s - 35]].forEach(p => o.push(B(x + p[0], y + p[1], 0, 35, 35, 400, c, G)));
    o.push(back === 'n' ? B(x, y, 450, s, 35, 380, c, G) : back === 's' ? B(x, y + s - 35, 450, s, 35, 380, c, G) : back === 'w' ? B(x, y, 450, 35, s, 380, c, G) : B(x + s - 35, y, 450, 35, s, 380, c, G));
    return o;
  };
  const diningSet = n => ({
    d3: (w, d) => {
      const td = d - 700, o = [B(0, 350, 700, w, td, 35, WD, G)].concat(legs(w, td, 700, WD, 60).map(q => { q = q.slice(); q[2] += 350; return q; }));
      for (let i = 0; i < n; i++) { const x = w / n * (i + .5) - 210; o.push(...chair(x, 60, 'n', WD2), ...chair(x, d - 480, 's', WD2)); }
      return o;
    },
    d2: (w, d) => { const o = []; for (let i = 0; i < n; i++) { const x = w / n * (i + .5) - 210; o.push(['r', x, 60, 420, 420, 60], ['r', x, d - 480, 420, 420, 60]); } o.push(['r', 0, 350, w, d - 700, 30]); return o; }
  });
  const sofa = c => ({
    d3: (w, d, h) => { const n = Math.max(2, Math.round(w / 750)), o = [B(0, 0, 80, w, d, 240, c), B(0, 0, 320, w, 220, h - 320, c), B(0, 220, 320, 160, d - 220, 240, c), B(w - 160, 220, 320, 160, d - 220, 240, c)], q = (w - 320) / n; for (let i = 0; i < n; i++) o.push(B(160 + q * i + 8, 220, 320, q - 16, d - 230, 110, '#a3ad99')); return o; },
    d2: (w, d) => { const n = Math.max(2, Math.round(w / 750)), q = (w - 320) / n, o = [['r', 0, 0, w, d, 80], ['l', 160, 220, w - 160, 220], ['l', 160, 220, 160, d], ['l', w - 160, 220, w - 160, d]]; for (let i = 1; i < n; i++) o.push(['l', 160 + q * i, 220, 160 + q * i, d]); return o; }
  });
  const bed = n => ({
    d3: (w, d, h) => { const o = [B(0, 0, 0, w, 50, h + 350, WD2, G), B(0, 50, 80, w, d - 50, 180, WD2, G), B(20, 60, 260, w - 40, d - 80, 180, LINEN), B(10, 650, 300, w - 20, d - 660, 165, '#9fb2c4')], q = w / n; for (let i = 0; i < n; i++) o.push(B(q * i + q * .15, 110, 440, q * .7, 380, 100, '#ffffff')); return o; },
    d2: (w, d) => { const o = [['r', 0, 0, w, d, 20], ['l', 0, 650, w, 650], ['l', 0, 780, w, 780]], q = w / n; for (let i = 0; i < n; i++) o.push(['r', q * i + q * .15, 110, q * .7, 380, 60]); return o; }
  });
  const counter = (x, y, w, d, h) => [B(x, y + 30, 80, w, d - 50, h - 120, WH), B(x, y + 60, 0, w, d - 100, 80, DK), B(x, y, h - 40, w, d, 40, ST)];
  const hob = (x, y) => [B(x, y, 0, 600, 450, 8, DK)];
  const cabinet = (c, doors) => ({
    d3: (w, d, h) => { const n = doors || Math.max(1, Math.round(w / 450)), o = [B(0, 0, 0, w, d - 20, h, c, G)]; for (let i = 0; i < n; i++) { o.push(B(w / n * i + 4, d - 20, 40, w / n - 8, 20, h - 60, c, G), B(w / n * (i + .5) + (i % 2 ? -1 : 1) * w / n * .38, d, h * .5, 12, 18, 120, DK)); } return o; },
    d2: (w, d) => [['r', 0, 0, w, d], ['l', 0, 0, w, d], ['l', w, 0, 0, d]]
  });
  // 階段：1段ずつの踏み板の形（手前の左から上る）
  const winder = (px, py, s, q) => { // (px,py)=内側の角、q=0:左回りの1つめ 1:2つめ
    const t = Math.tan(Math.PI / 6) * s, P = (a, b) => q === 0 ? [px - a, py - b] : [px + b, py - a];
    return [[P(0, 0), P(s, 0), P(s, t)], [P(0, 0), P(s, t), P(s, s), P(t, s)], [P(0, 0), P(t, s), P(0, s)]];
  };
  const TREADS = {
    stI: (w, d) => { const o = []; for (let i = 0; i < 13; i++) { const y = d - d / 13 * (i + 1); o.push([[0, y], [w, y], [w, y + d / 13], [0, y + d / 13]]); } return o; },
    stL: (w, d) => {
      const b = Math.min(w, d) / (w > d * 1.2 || d > w * 1.2 ? 1 : 2), B0 = Math.min(b, 910), la = d - B0, lb = w - B0, na = Math.max(0, Math.round(10 * la / (la + lb || 1))), nb = 10 - na, o = [];
      for (let i = 0; i < na; i++) { const t = la / na, y = d - t * (i + 1); o.push([[0, y], [B0, y], [B0, y + t], [0, y + t]]); }
      o.push(...winder(B0, B0, B0, 0));
      for (let i = 0; i < nb; i++) { const t = lb / nb, x = B0 + t * i; o.push([[x, 0], [x + t, 0], [x + t, B0], [x, B0]]); }
      return o;
    },
    stU: (w, d) => {
      const b = w / 2, L = d - b, o = [];
      for (let i = 0; i < 4; i++) { const t = L / 4, y = d - t * (i + 1); o.push([[0, y], [b, y], [b, y + t], [0, y + t]]); }
      o.push(...winder(b, b, b, 0), ...winder(b, b, b, 1));
      for (let i = 0; i < 3; i++) { const t = L / 3, y = b + t * i; o.push([[b, y], [w, y], [w, y + t], [b, y + t]]); }
      return o;
    }
  };
  const stair = id => ({
    d3: (w, d, h, it) => { const n = it ? root.CORE.itemSteps(it) : 14, z = i => h / n * (i + 1); return n === 14 ? TREADS[id](w, d).map((p, i) => ['p', p, Math.max(0, z(i) - 260), z(i), WD, G]) : root.CORE.itemTreads(id, w, d, n).flatMap((t, i) => root.CORE.traps(t.p, []).map(p => ['p', p, Math.max(0, z(i) - 260), z(i), WD, G])); },
    d2: (w, d, it) => {
      const n = it ? root.CORE.itemSteps(it) : 14, N = n === 14 ? null : root.CORE.itemTreads(id, w, d, n), T = N ? N.map(t => t.p) : TREADS[id](w, d), o = T.map(p => ['pg', p]), c = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
      const m = N ? N.map(t => t.c) : T.map(c); o.push(['pl', m]); const a = m[m.length - 1], z = m[m.length - 2] || [a[0], a[1] + 1], l = Math.hypot(a[0] - z[0], a[1] - z[1]) || 1, ux = (a[0] - z[0]) / l, uy = (a[1] - z[1]) / l;
      o.push(['pl', [[a[0] - ux * 110 - uy * 70, a[1] - uy * 110 + ux * 70], a, [a[0] - ux * 110 + uy * 70, a[1] - uy * 110 - ux * 70]]], ['c', m[0][0], m[0][1], 35]);
      return o;
    }
  });
  const box2 = (w, d) => [['r', 0, 0, w, d]];

  const L = {
    // --- 水回り ---
    kitchenI: { n: 'キッチン I型', g: '水回り', w: 2550, d: 650, h: 850, back: 1,
      d3: (w, d, h) => counter(0, 0, w, d, h).concat([B(w * .55, 110, h - 15, 750, 420, 18, '#d7dcdf'), B(w * .55 + 360, 50, h, 30, 30, 260, ST), B(150, 100, h, 600, 450, 8, DK), B(0, 0, 1500, w, 370, 700, WH), B(100, 0, 1420, 700, 600, 80, ST)]),
      d2: (w, d) => [['r', 0, 0, w, d], ['r', w * .55, 110, 750, 420, 60], ['r', 150, 100, 600, 450], ['c', 300, 320, 90], ['c', 600, 320, 90], ['c', 450, 190, 60]] },
    kitchenL: { n: 'キッチン L型', g: '水回り', w: 2550, d: 1650, h: 850, back: 1,
      d3: (w, d, h) => counter(0, 0, w, 650, h).concat(counter(0, 650, 650, d - 650, h), [B(w * .5, 110, h - 15, 750, 420, 18, '#d7dcdf'), B(100, 850, h, 450, 600, 8, DK), B(0, 0, 1500, w, 370, 700, WH)]),
      d2: (w, d) => [['pg', [[0, 0], [w, 0], [w, 650], [650, 650], [650, d], [0, d]]], ['r', w * .5, 110, 750, 420, 60], ['r', 100, 850, 450, 600], ['c', 320, 1000, 90], ['c', 320, 1300, 90]] },
    taimen: { n: '対面キッチン', g: '水回り', w: 2550, d: 900, h: 850,
      d3: (w, d, h) => [B(0, 0, 0, w, 120, 1050, '#f7f4ee'), B(-30, -130, 1050, w + 60, 300, 35, WD, G)].concat(counter(0, 120, w, d - 120, h), [B(w * .5, 260, h - 15, 750, 420, 18, '#d7dcdf'), B(w * .5 + 360, 190, h, 30, 30, 260, ST), B(180, 270, h, 600, 450, 8, DK), B(180, 250, 1650, 600, 500, 60, ST), B(360, 380, 1710, 260, 260, 690, ST)]),
      d2: (w, d) => [['r', 0, 0, w, d], ['l', 0, 120, w, 120], ['r', w * .5, 260, 750, 420, 60], ['r', 180, 270, 600, 450], ['c', 330, 490, 90], ['c', 630, 490, 90], ['c', 480, 350, 60]] },
    fridge: { n: '冷蔵庫', g: '水回り', w: 685, d: 700, h: 1830, back: 1,
      d3: (w, d, h) => [B(0, 0, 0, w, d - 40, h, '#dfe2e4'), B(4, d - 40, 750, w / 2 - 8, 40, h - 760, '#eceeef'), B(w / 2 + 4, d - 40, 750, w / 2 - 8, 40, h - 760, '#eceeef'), B(4, d - 40, 30, w - 8, 40, 340, '#eceeef'), B(4, d - 40, 385, w - 8, 40, 350, '#eceeef')],
      d2: (w, d) => [['r', 0, 0, w, d, 30], ['l', 0, d - 60, w, d - 60], ['tx', '冷', w / 2, d / 2 - 20]] },
    cup: Object.assign({ n: '食器棚', g: '水回り', w: 1200, d: 450, h: 2000, back: 1 }, cabinet(WH)),
    senmen: { n: '洗面化粧台', g: '水回り', w: 750, d: 500, h: 800, back: 1,
      d3: (w, d, h) => [B(0, 0, 0, w, d - 30, h - 100, WH), B(0, 0, h - 100, w, d, 100, '#ffffff'), B(w * .15, 110, h - 4, w * .7, d - 170, 8, '#cfdbe0'), B(w / 2 - 15, 50, h, 30, 30, 180, ST), B(0, 0, h + 250, w, 120, 850, WH), B(30, 120, h + 280, w - 60, 6, 790, '#b9d0da')],
      d2: (w, d) => [['r', 0, 0, w, d], ['e', w / 2, d * .56, w * .33, d * .3], ['c', w / 2, 80, 25]] },
    washer: { n: '洗濯機', g: '水回り', w: 640, d: 640, h: 1000, back: 1,
      d3: (w, d, h) => [B(0, 0, 0, w, d, 50, '#e6e8ea'), B(30, 30, 50, w - 60, d - 60, h - 50, WH), Cy(w / 2, d / 2 + 20, h, 200, 12, '#9fb0b8')],
      d2: (w, d) => [['r', 0, 0, w, d, 40], ['r', 30, 30, w - 60, d - 60, 40], ['c', w / 2, d / 2, 210]] },
    ub: { n: 'ユニットバス', g: '水回り', w: 1640, d: 1640, h: 2100,
      d3: (w, d) => [B(0, 0, 0, w, d, 30, '#dfe5e8', 3), B(0, 0, 30, w, 80, 520, '#ffffff'), B(0, 720, 30, w, 80, 520, '#ffffff'), B(0, 80, 30, 90, 640, 520, '#ffffff'), B(w - 90, 80, 30, 90, 640, 520, '#ffffff'), B(90, 80, 30, w - 180, 640, 380, '#a9d3e4'), B(0, 950, 700, 200, 500, 40, GR), B(0, 1100, 950, 20, 350, 900, '#b9d0da')],
      d2: (w, d) => [['r', 0, 0, w, d, 30], ['r', 40, 40, w - 80, 740, 40], ['r', 120, 120, w - 240, 580, 180], ['r', 40, 950, 180, 480, 20], ['c', 300, 1190, 30]] },
    toilet: { n: 'トイレ', g: '水回り', w: 420, d: 750, h: 850, back: 1,
      d3: (w, d, h) => [B(20, 0, 350, w - 40, 190, h - 350, WH), B(w * .25, 120, 0, w * .5, d - 330, 360, WH), Cy(w / 2, d - 240, 180, 130, 200, WH, 195), B(w * .07, 190, 360, w * .86, d - 430, 50, WH), Cy(w / 2, d - 240, 370, 195, 42, '#fafafa')],
      d2: (w, d) => [['r', 20, 0, w - 40, 190, 30], ['e', w / 2, d * .6, w * .46, d * .38], ['e', w / 2, d * .62, w * .28, d * .25]] },
    tearai: { n: '手洗い器', g: '水回り', w: 500, d: 250, h: 800, back: 1,
      d3: (w, d, h) => [B(0, 0, 0, w, d - 20, h - 80, WH), B(0, 0, h - 80, w, d, 80, '#fff'), B(w * .25, 60, h - 4, w * .5, d - 100, 8, '#cfdbe0')],
      d2: (w, d) => [['r', 0, 0, w, d], ['e', w / 2, d / 2, w * .25, d * .3]] },
    // --- 家具 ---
    dining4: Object.assign({ n: 'ダイニング4人', g: '家具', w: 1350, d: 1550, h: 735 }, diningSet(2)),
    dining6: Object.assign({ n: 'ダイニング6人', g: '家具', w: 1800, d: 1600, h: 735 }, diningSet(3)),
    sofa2: Object.assign({ n: 'ソファ2人', g: '家具', w: 1500, d: 850, h: 800, back: 1 }, sofa(FAB)),
    sofa3: Object.assign({ n: 'ソファ3人', g: '家具', w: 2100, d: 880, h: 800, back: 1 }, sofa(FAB)),
    ltable: { n: 'リビングテーブル', g: '家具', w: 1100, d: 550, h: 400, d3: (w, d, h) => [B(0, 0, h - 35, w, d, 35, WD, G)].concat(legs(w, d, h - 35, WD2, 50)), d2: (w, d) => [['r', 0, 0, w, d, 40]] },
    tv: { n: 'テレビ・台', g: '家具', w: 1800, d: 420, h: 450, back: 1, d3: (w, d, h) => [B(0, 0, 60, w, d, h - 60, WD2, G), B(w / 2 - 620, 160, h + 70, 1240, 45, 720, '#1d1f22'), B(w / 2 - 200, 100, h, 400, 200, 15, DK), B(w / 2 - 40, 170, h, 80, 30, 80, DK)], d2: (w, d) => [['r', 0, 0, w, d], ['r', w / 2 - 620, 160, 1240, 60]] },
    bedS: Object.assign({ n: 'ベッド シングル', g: '家具', w: 1000, d: 2050, h: 450, back: 1 }, bed(1)),
    bedD: Object.assign({ n: 'ベッド ダブル', g: '家具', w: 1450, d: 2050, h: 450, back: 1 }, bed(2)),
    desk: { n: '机・いす', g: '家具', w: 1100, d: 1050, h: 720, back: 1, d3: (w, d, h) => [B(0, 0, h - 30, w, 600, 30, WD, G), B(0, 0, 0, 30, 580, h - 30, WD, G), B(w - 380, 20, 0, 380, 560, h - 30, WD, G)].concat(chair(w / 2 - 300, 580, 's', WD2)), d2: (w) => [['r', w / 2 - 300, 580, 420, 420, 60], ['r', 0, 0, w, 600]] },
    shelf: { n: '本棚', g: '家具', w: 900, d: 300, h: 1800, back: 1,
      d3: (w, d, h) => { const o = [B(0, 0, 0, w, 15, h, WD, G), B(0, 0, 0, 25, d, h, WD, G), B(w - 25, 0, 0, 25, d, h, WD, G)], cs = ['#a0463c', '#3e6480', '#d0b060', '#5b7b57', '#7b6a8c', '#e0ddd2']; for (let i = 0; i < 6; i++) { const z = (h - 25) / 5 * i; o.push(B(0, 0, z, w, d, 25, WD, G)); if (i < 5) for (let j = 0; j < 5; j++) o.push(B(40 + j * (w - 90) / 5, 30, z + 25, (w - 90) / 5 - 14, d - 90, 190 + (i * 7 + j * 31) % 70, cs[(i * 2 + j) % 6])); } return o; },
      d2: (w, d) => [['r', 0, 0, w, d], ['l', 0, 0, w, d]] },
    tansu: Object.assign({ n: 'タンス・棚', g: '家具', w: 1050, d: 450, h: 1400, back: 1 }, cabinet(WD)),
    hanger: { n: 'ハンガーパイプ', g: '家具', w: 1700, d: 550, h: 1900, back: 1,
      d3: (w, d, h) => { const o = [B(0, 0, h - 60, w, d, 25, WD, G), B(0, d / 2 - 15, h - 160, w, 30, 30, ST)], cs = ['#5b6b80', '#b7a68e', '#8c4a45', '#e6e2d8', '#4d5a4c']; for (let x = 80, i = 0; x < w - 120; x += 90, i++) o.push(B(x, 60, h - 1060 + i % 3 * 120, 55, d - 120, 880 - i % 3 * 120, cs[i % 5])); return o; },
      d2: (w, d) => { const o = [['r', 0, 0, w, d], ['l', 0, d / 2, w, d / 2]]; for (let x = 120; x < w - 60; x += 180) o.push(['l', x, 60, x + 40, d - 60]); return o; } },
    getabako: Object.assign({ n: '下駄箱', g: '家具', w: 1600, d: 380, h: 900, back: 1 }, cabinet(WD)),
    zataku: { n: '座卓', g: '家具', w: 1200, d: 800, h: 340, d3: (w, d, h) => [B(0, 0, h - 45, w, d, 45, WD2, G)].concat(legs(w, d, h - 45, WD2, 70), [B(w / 2 - 275, d + 60, 0, 550, 550, 60, '#a04a42'), B(w / 2 - 275, -610, 0, 550, 550, 60, '#a04a42')]), d2: (w, d) => [['r', 0, 0, w, d, 40], ['r', w / 2 - 275, d + 60, 550, 550, 60], ['r', w / 2 - 275, -610, 550, 550, 60]] },
    piano: { n: 'ピアノ', g: '家具', w: 1500, d: 1100, h: 1250, back: 1, d3: (w, d, h) => [B(0, 0, 0, w, 380, h, '#17181a'), B(0, 380, 600, w, 250, 150, '#17181a'), B(60, 390, 750, w - 120, 150, 12, '#fff'), B(0, 380, 0, 60, 240, 600, '#17181a'), B(w - 60, 380, 0, 60, 240, 600, '#17181a'), B(w / 2 - 300, 760, 0, 600, 320, 480, '#2a2b2e')], d2: (w) => [['r', 0, 0, w, 630], ['l', 0, 380, w, 380], ['r', w / 2 - 300, 760, 600, 320, 30]] },
    butsudan: Object.assign({ n: '仏壇', g: '家具', w: 650, d: 550, h: 1650, back: 1 }, cabinet('#4a2c1d', 2)),
    // --- 階段・柱 ---
    stI: Object.assign({ n: '階段 まっすぐ', g: '階段・柱', w: 910, d: 2730, h: 2900, stair: 1 }, stair('stI')),
    stL: Object.assign({ n: '階段 L字', g: '階段・柱', w: 1820, d: 2730, h: 2900, stair: 1 }, stair('stL')),
    stU: Object.assign({ n: '階段 折り返し', g: '階段・柱', w: 1820, d: 1820, h: 2900, stair: 1 }, stair('stU')),
    post: { n: '柱', g: '階段・柱', w: 120, d: 120, h: 2420, d3: (w, d, h) => [B(0, 0, 0, w, d, h, WD, G)], d2: (w, d) => [['r', 0, 0, w, d], ['l', 0, 0, w, d], ['l', w, 0, 0, d]] },
    tesuri: { n: '手すり', g: '階段・柱', w: 1820, d: 60, h: 1000, d3: (w, d, h) => { const o = [B(0, 0, h - 40, w, d, 40, WD, G)]; for (let x = 0; x <= w - 30; x += Math.max(60, (w - 30) / Math.max(1, Math.round(w / 120)))) o.push(B(x, 15, 0, 30, 30, h - 40, WD, G)); return o; }, d2: box2 },
    // --- 電気 ---
    light: { n: '天井照明', g: '電気', w: 500, d: 500, h: 110, z: 2290, d3: (w) => [Cy(w / 2, w / 2, 0, w / 2, 110, '#fffbe8')], d2: (w) => [['c', w / 2, w / 2, w / 2], ['l', w * .15, w * .15, w * .85, w * .85], ['l', w * .85, w * .15, w * .15, w * .85]] },
    down: { n: 'ダウンライト', g: '電気', w: 150, d: 150, h: 10, z: 2388, d3: (w) => [Cy(w / 2, w / 2, 0, w / 2, 10, '#fffbe8')], d2: (w) => [['c', w / 2, w / 2, w / 2], ['c', w / 2, w / 2, w / 5]] },
    aircon: { n: 'エアコン', g: '電気', w: 800, d: 240, h: 290, z: 2040, back: 1, d3: (w, d, h) => [B(0, 0, 0, w, d, h, WH), B(40, d, 20, w - 80, 4, 50, GR)], d2: (w, d) => [['r', 0, 0, w, d], ['tx', 'AC', w / 2, d / 2]] },
    outlet: { n: 'コンセント', g: '電気', w: 160, d: 160, h: 120, z: 250, back: 1, d3: (w) => [B(w / 2 - 35, 0, 0, 70, 12, 120, '#fff')], d2: (w) => [['c', w / 2, w / 2, w / 2], ['l', w * .35, w * .05, w * .35, w * .95], ['l', w * .65, w * .05, w * .65, w * .95]] },
    sw: { n: 'スイッチ', g: '電気', w: 120, d: 120, h: 120, z: 1140, back: 1, d3: (w) => [B(w / 2 - 35, 0, 0, 70, 12, 120, '#fff')], d2: (w) => [['c', w / 2, w / 2, w / 2.6], ['l', w / 2, w / 2, w * 1.1, -w * .1]] },
    // --- 外まわり ---
    car: { n: '自動車', g: '外まわり', w: 1750, d: 4400, h: 1500, out: 1,
      d3: (w, d) => [['t', 0, 0, 300, w, d, 520, 60, 60, '#5d7f9e'], ['t', 90, d * .2, 820, w - 180, d * .58, 560, 130, 420, '#2c343b'], B(210, d * .32, 1375, w - 420, d * .36, 20, '#5d7f9e'), B(120, -5, 560, 300, 30, 120, '#fff6d8'), B(w - 420, -5, 560, 300, 30, 120, '#fff6d8'), ['w', 0, d * .18, 310, 310, 210, '#1d1e20'], ['w', w - 210, d * .18, 310, 310, 210, '#1d1e20'], ['w', 0, d * .8, 310, 310, 210, '#1d1e20'], ['w', w - 210, d * .8, 310, 310, 210, '#1d1e20']],
      d2: (w, d) => [['r', 0, 0, w, d, 350], ['r', 150, d * .28, w - 300, d * .42, 160], ['l', 150, d * .28, 60, d * .18], ['l', w - 150, d * .28, w - 60, d * .18]] },
    carport: { n: 'カーポート', g: '外まわり', w: 3000, d: 5000, h: 2400, out: 1, d3: (w, d, h) => [B(0, 0, h - 90, w, d, 50, '#b9c6cc'), B(0, 500, 0, 120, 120, h - 90, ST), B(0, d - 620, 0, 120, 120, h - 90, ST), B(0, 500, h - 180, w, 120, 90, ST), B(0, d - 620, h - 180, w, 120, 90, ST)], d2: (w, d) => [['r', 0, 0, w, d], ['l', 0, 0, w, d], ['l', w, 0, 0, d], ['r', 0, 500, 120, 120], ['r', 0, d - 620, 120, 120]] },
    tree: { n: '樹木', g: '外まわり', w: 2200, d: 2200, h: 4200, out: 1, d3: (w, d, h) => [Cy(w / 2, d / 2, 0, 90, h * .5, '#6e5238', 60), ['s', w / 2, d / 2, h * .62, w * .42, '#5f8a4a', 1.05], ['s', w * .34, d * .4, h * .52, w * .27, '#547d42', 1], ['s', w * .68, d * .6, h * .5, w * .27, '#6b9753', 1], ['s', w * .55, d * .42, h * .84, w * .25, '#6b9753', 1]], d2: (w) => { const o = [['c', w / 2, w / 2, 70]], n = 10; for (let i = 0; i < n; i++) { const a = i / n * 6.283; o.push(['c', w / 2 + Math.cos(a) * w * .34, w / 2 + Math.sin(a) * w * .34, w * .14]); } return o; } },
    shrub: { n: '植え込み', g: '外まわり', w: 700, d: 700, h: 700, out: 1, d3: (w, d, h) => [['s', w / 2, d / 2, h * .42, w * .48, '#5f8a4a', .95]], d2: (w) => [['c', w / 2, w / 2, w / 2], ['c', w * .4, w * .45, w * .2], ['c', w * .62, w * .58, w * .18]] },
    fence: { n: '塀・フェンス', g: '外まわり', w: 3640, d: 120, h: 1200, out: 1, d3: (w, d, h) => { const o = [B(0, 0, 0, w, d, h * .4, '#cfccc4', 8)]; for (let i = 0; i < 4; i++) o.push(B(0, d * .3, h * .45 + i * h * .14, w, d * .3, h * .1, WD2, G)); for (let x = 0; x <= w - 60; x += Math.max(600, (w - 60) / Math.max(1, Math.round(w / 1800)))) o.push(B(x, d * .2, h * .4, 60, 60, h * .6, DK)); return o; }, d2: box2 },
    steps: { n: '外の階段', g: '外まわり', w: 1820, d: 600, h: 330, out: 1, d3: (w, d, h) => [B(0, 0, 0, w, d, h / 2, '#c9c6be', 3), B(0, 0, h / 2, w, d / 2, h / 2, '#c9c6be', 3)], d2: (w, d) => [['r', 0, 0, w, d], ['l', 0, d / 2, w, d / 2]] },
    shed: { n: '物置', g: '外まわり', w: 1800, d: 900, h: 2000, out: 1, d3: (w, d, h) => [B(0, 0, 0, w, d, h - 80, '#8f9a8c'), B(-40, -40, h - 80, w + 80, d + 80, 80, '#5d655b'), B(30, d, 60, w / 2 - 40, 15, h - 200, '#a7b1a3'), B(w / 2 + 10, d, 60, w / 2 - 40, 15, h - 200, '#a7b1a3')], d2: (w, d) => [['r', 0, 0, w, d], ['l', 0, 0, w, d], ['tx', '物置', w / 2, d / 2]] },
    paving: { n: '土間コンクリート', g: '外まわり', w: 3000, d: 5000, h: 30, out: 1, low: 1, d3: (w, d, h) => [B(0, 0, 0, w, d, h, '#c4c3bd', 8)], d2: box2 }
  };
  // 部品の中の座標 → 図面の座標
  const toWorld = function (it) {
    const a = it.r * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), f = it.f ? -1 : 1;
    return (x, y) => { const u = (x - it.w / 2) * f, v = y - it.d / 2; return [it.x + u * c - v * s, it.y + u * s + v * c]; };
  };
  root.PARTS = { LIST: L, toWorld };
})(typeof window !== 'undefined' ? window : globalThis);
