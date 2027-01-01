// ===== 茶の湯みち：おもてなし茶会 =====
// 指で抹茶をすくい、お湯をそそぎ、茶筅をふってお茶を点て、動物のお客さまに出す遊び。
// 一服ごとに4つの見どころ（抹茶の量・お湯の量・泡・正面の向き）を ◎2／○1／×0 で見る。×はミスになり、ほかの遊びと同じく3回で失格。
// 流派でちがうところ（data.js の点前の手順と同じ）
//   抹茶の「ふつう」…表千家＝一杓半、裏千家＝二杓　／　泡…裏千家＝表面全体、表千家＝三日月形に泡のない所を残す
// お湯は70mlくらい（data.js の REFERENCES：京都府茶業研究所・丸久小山園）。
// お客さまの「いたずら」（GUESTS の trick）
//   paw ねこの手が泡をさわる ／ hop 茶碗がはねる ／ sleepy 時間が短い ／ rain 雨つぶが泡を消す ／ spin 茶碗がかってに回る
//   night 茶筅のまわりだけ明るい ／ gentle 速くふるとこぼれる
// 絵は art.js（guest・ckScoop・ckPour・ckBowl）、音は bgm.js の SE。画面のかたちは index.html の .ck…

function makeChakai(H) {
  const { app, L, SEP, MAX_MISS, esc, render, head, say, lives, stars, sc, bucket, persist, confetti } = H;
  const $ = (s) => app.querySelector(s);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {} };
  const hold = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (_) {} };   // 指が舞台の外へ出ても、動きを受けとる
  const guestOf = (id) => GUESTS.find((g) => g.id === id) || GUESTS[0];
  const MARK = ['×', '○', '◎'];
  const OPEN_OYOSE = 3;   // ★をもらったお客さまがこの人数になると、大寄せの茶会がひらく

  // 抹茶の量は「半杓」を1として数える
  const standard = () => (sc().id === 'omote' ? 3 : 4);
  const KANJI = ['', '半杓', '一杓', '一杓半', '二杓', '二杓半', '三杓'];
  const plural = I18N.ja ? null : new Intl.PluralRules(I18N.code);   // 1 scoop / 2 scoops のように形が変わる言語のため
  const amount = (n) => (I18N.ja ? KANJI[n] : L(plural.select(n / 2) === 'one' ? '{n}杓（単数）' : '{n}杓', { n: (n / 2).toLocaleString(I18N.code) }));

  // 画面を離れると番号が変わり、動いている処理（お湯・茶筅・時計）は live() が false になって止まる
  let run = 0, pouring = null;
  const hush = () => { if (pouring) { pouring.stop(); pouring = null; } };
  function begin() { const my = ++run; hush(); H.onLeave(() => { run++; hush(); }); return () => my === run; }

  // ---------- 画面のかたち ----------
  // c：いまの一服 { g: お客さま, taste, line, marks: [], miss, nth: 大寄せの何人目か（0＝ふつうの茶会）, live }
  const STEP_ICON = ['natsume', 'hishaku', 'chasen', 'chawan'];
  const dots = (c) => STEP_ICON.map((id, i) => `<i class="ck-dot${i === c.marks.length ? ' now' : ''}">${ART.icon(id, sc().id)}${c.marks[i] === undefined ? '' : `<b class="m${c.marks[i]}">${MARK[c.marks[i]]}</b>`}</i>`).join('');
  const face = (c, mood) => { const el = $('#ck-face'); if (el) el.innerHTML = ART.guest(c.g.id, mood); };
  const tip = (html) => render(`<span class="mc">${ART.mascot('happy')}</span><span>${html}</span>`, $('#ck-tip'));
  function hud(c) { $('#ck-dots').innerHTML = dots(c); $('#ck-lives').innerHTML = lives(c.miss); }
  function frame(c) {
    render(head(c.nth ? L('大寄せの茶会') : L('おもてなし茶会')) + `
      <div class="ck">
        <div class="ck-top"><span class="ck-face" id="ck-face"></span><span class="ck-line">${c.nth ? `<b>${L('{n}番目のお客さま', { n: c.nth })}</b>` : ''}${esc(L(c.line))}</span></div>
        <div class="ck-hud"><span id="ck-dots"></span><span id="ck-lives"></span></div>
        <div class="ck-stage" id="ck-stage"></div>
        <div class="ck-tip" id="ck-tip"></div>
        <button class="btn primary" id="ck-ok" hidden></button>
      </div>`);
    app.querySelector('h2').className = 'mini';
    $('#ck-stage').oncontextmenu = () => false;   // 長押し（お湯をそそぐ）で、端末のメニューが出ないように
    face(c, 'normal'); hud(c);
  }
  // 下のボタン。label を渡すと出て、押されたら解決する
  function button(label) {
    return new Promise((done) => { const b = $('#ck-ok'); render(label, b); b.hidden = false; b.onclick = () => { b.hidden = true; b.onclick = null; SE.tap(); done(); }; });
  }
  // 見どころの結果を、舞台の上に大きく出す
  async function judge(c, mark, text) {
    c.marks.push(mark);
    if (!mark) c.miss++;
    const s = document.createElement('div');
    s.className = `ck-mark m${mark}`;
    $('#ck-stage').appendChild(s);
    render(`<b>${MARK[mark]}</b>${text ? `<span>${text}</span>` : ''}`, s);
    if (mark === 2) SE.great(); else if (mark) SE.ok(c.marks.length * 2); else { SE.ng(); buzz(60); }
    face(c, mark === 2 ? 'joy' : mark ? 'normal' : 'sad'); hud(c);
    await wait(mark ? 1150 : 1900);
  }

  // ---------- ① 抹茶をすくう ----------
  // 棗をタップするか、茶杓を茶碗まで引っぱる。1回で半杓
  async function scoop(c) {
    const stage = $('#ck-stage'), want = standard() + c.taste;
    stage.innerHTML = ART.ckScoop() + '<div class="ck-read" id="ck-read"></div>';
    tip(`${L('棗をタップ！ 1回で、半杓すくえるよ。')}<span class="ck-dose">${L('うすめ {a}・ふつう {b}・こいめ {c}', { a: `<b>${amount(standard() - 1)}</b>`, b: `<b>${amount(standard())}</b>`, c: `<b>${amount(standard() + 1)}</b>` })}</span>`);
    const el = (id) => stage.querySelector(id), spoon = el('#sc-spoon'), heap = el('#sc-heap'), dust = el('#sc-dust');
    const REST = [56, 40], OVER = [188, 46];
    const put = (p, rot, ms) => { spoon.style.transition = ms ? `transform ${ms}ms ease-in-out` : 'none'; spoon.style.transform = `translate(${p[0]}px,${p[1]}px) rotate(${rot || 0}deg)`; };
    const pt = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 300, (e.clientY - r.top) / r.height * 300]; };
    put(REST);
    let n = 0, busy = false, more = 0, drag = null, open = true, pressed = null;
    const load = () => { heap.setAttribute('opacity', 1); SE.scoop(); el('#sc-mound').setAttribute('transform', `translate(84,156) scale(1,${(1 - (n + 1) * .07).toFixed(2)}) translate(-84,-156)`); };
    async function drop() {   // 茶碗の上で傾け、ふちで軽く打って粉を落とす
      put(OVER, -16, 100); await wait(110);
      if (!c.live() || !open) return;
      heap.setAttribute('opacity', 0); SE.tok(); n++;
      el('#sc-pile').setAttribute('transform', `translate(216,172) scale(${(.3 + n * .14).toFixed(2)})`);
      dust.innerHTML = [...Array(9)].map((_, i) => `<circle cx="${204 + i * 4}" cy="${150 + i % 3 * 5}" r="${1.4 + i % 3 * .6}" fill="#9cc545"><animate attributeName="cy" to="${176 + i % 4 * 4}" dur=".3s" fill="freeze"/><animate attributeName="opacity" to="0" dur=".45s" fill="freeze"/></circle>`).join('');
      dust.querySelectorAll('animate').forEach((a) => a.beginElement && a.beginElement());
      render(amount(n), el('#ck-read'));
      if (n === 1) pressed = button(L('これでよし'));
      await wait(90); put(REST, 0, 150); await wait(160);
    }
    async function pump() {
      if (busy) return;
      busy = true;
      while (more > 0 && n < 6 && open && c.live()) { more--; load(); await wait(80); put(OVER, 0, 190); await wait(190); await drop(); }
      more = 0; busy = false;
    }
    stage.onpointerdown = (e) => {
      if (!open || n >= 6) return;
      if (busy) { more = Math.min(more + 1, 2); return; }
      drag = { at: pt(e), moved: 0 }; hold(stage, e); load();
    };
    stage.onpointermove = (e) => {
      if (!drag) return;
      const p = pt(e);
      drag.moved = Math.max(drag.moved, Math.hypot(p[0] - drag.at[0], p[1] - drag.at[1])); drag.last = p;
      if (drag.moved > 12) put([p[0] - 24, p[1] - 118]);
    };
    stage.onpointerup = stage.onpointercancel = async () => {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.moved <= 12) { heap.setAttribute('opacity', 0); more++; pump(); return; }   // タップ：茶杓がひとりで運ぶ
      if (d.last[0] > 140) { busy = true; await drop(); busy = false; if (more) pump(); } else { heap.setAttribute('opacity', 0); put(REST, 0, 200); }
    };
    while (!pressed) { await wait(60); if (!c.live()) return; }
    await pressed;
    open = false;
    if (!c.live()) return;
    const off = Math.abs(n - want);
    c.amount = n;
    await judge(c, off === 0 ? 2 : off === 1 ? 1 : 0, off ? L('好みは{n}だったよ', { n: amount(want) }) : amount(n));
  }

  // ---------- ② お湯をそそぐ ----------
  // 舞台を押している間そそぐ。離したあとも、しずくが少し落ちる
  async function pour(c) {
    const stage = $('#ck-stage'), mo = MONTHS[new Date().getMonth() + 1];
    stage.innerHTML = ART.ckPour(mo.ro) + '<div class="ck-read" id="ck-read"></div>';
    tip(L('押している間、お湯が出るよ。線のところ（70mlくらい）で、指をはなそう。'));
    const el = (id) => stage.querySelector(id), fast = 1 + c.hard * .5;
    let ml = 0, held = 0, down = false, rate = 0, last = performance.now(), idle = 0;
    el('#po-powder').style.transformOrigin = '160px 240px';
    const press = (e) => { if (e.cancelable) e.preventDefault(); if (down) return; down = true; held = 0; hush(); pouring = SE.pour(); };
    const release = () => { if (!down) return; down = false; hush(); };
    stage.onpointerdown = (e) => { hold(stage, e); press(e); };
    stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = release;
    await new Promise((done) => {
      (function tick(now) {
        if (!c.live()) { release(); return done(); }
        const dt = Math.min(.05, (now - last) / 1000); last = now;
        if (down) { held += dt; rate = (14 + 42 * Math.min(1, held / .9)) * fast; } else rate = Math.max(0, rate - 260 * dt);
        ml = Math.min(125, ml + rate * dt);
        const y = ART.ckY(ml);
        el('#po-water').style.transform = `translateY(${(-ml * .75).toFixed(1)}px)`;
        el('#po-powder').style.transform = `scaleY(${clamp(1 - ml / 45, 0, 1).toFixed(2)})`;
        el('#po-ladle').style.transform = `rotate(${(-40 * clamp(rate / 40, 0, 1)).toFixed(1)}deg)`;
        el('#po-stream').setAttribute('d', `M146,54 L146,${Math.min(y + 2, 240).toFixed(1)}`);
        el('#po-stream').setAttribute('stroke-width', rate > 1 ? (2 + rate * .15).toFixed(1) : 0);
        if (pouring) pouring.set(ml / 110);
        if (ml > 0) el('#ck-read').textContent = `${Math.round(ml)}ml`;
        if (ml >= 125) { release(); rate = 0; return done(); }
        if (!down && rate === 0 && ml > 0) {
          if (ml >= 52) return done();
          if (!idle) { idle = 1; tip(L('もう少し！')); }
        } else idle = 0;
        requestAnimationFrame(tick);
      })(last);
    });
    stage.onpointerdown = null;
    if (!c.live()) return;
    const off = Math.abs(ml - 70);
    c.ml = Math.round(ml);
    await judge(c, off <= 4.5 ? 2 : off <= 11 ? 1 : 0, off <= 11 ? `${c.ml}ml` : (ml > 70 ? L('お湯が多すぎたね') : L('お湯が少なかったね')));
  }

  // ---------- ③ 茶筅で点てる ----------
  // 茶碗の中を64×64のマスに分け、茶筅が速く通った所ほど泡がふえる。座標は茶碗の中心が 0、ふちが 1
  const R = .36;                                                                  // 茶筅の太さ
  const inMoon = (x, y) => Math.hypot(x, y - 1.25) - 1.9;                          // 正なら三日月の中（茶碗の向こう側）
  const MOON = 'M52,104.7 A108,108 0 0 1 248,104.7 A205.2,205.2 0 0 0 52,104.7 Z';   // 同じ三日月を 300×300 の絵で
  function makeFoam(cv, moon) {
    const N = 64, A = new Float32Array(N * N), kind = new Uint8Array(N * N), U = (i) => (i + .5) / N * 2 - 1;
    const M = 128, off = document.createElement('canvas'); off.width = off.height = M;
    const ox = off.getContext('2d'), img = ox.createImageData(M, M), cx = cv.getContext('2d');
    const grain = Float32Array.from({ length: M * M }, () => Math.random() - .5);
    const soft = grain.map((_, i) => (grain[i] + grain[(i + 1) % grain.length] + grain[(i + M) % grain.length] + grain[(i + M + 1) % grain.length]) / 2);
    const total = [0, 0, 0];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = U(i), y = U(j);
      if (x * x + y * y >= .97) continue;
      const m = moon ? inMoon(x, y) : -1, k = m > 0 ? 2 : m > -.16 && moon ? 0 : 1;   // 三日月のきわは、どちらでもよい
      kind[j * N + i] = k; total[k]++;
    }
    const bub = Array.from({ length: 190 }, () => { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * .96; return { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 2 + Math.random() * 5.5 }; });
    const cell = (x, y) => { const i = Math.floor((x + 1) / 2 * N), j = Math.floor((y + 1) / 2 * N); return i < 0 || j < 0 || i >= N || j >= N ? 0 : A[j * N + i]; };
    return {
      cell,
      // (x, y) のまわりの泡を k だけふやす（へらすときは負）
      add(x, y, r, k) {
        const lo = (v) => Math.max(0, Math.floor((v - r + 1) / 2 * N)), hi = (v) => Math.min(N - 1, Math.ceil((v + r + 1) / 2 * N));
        for (let j = lo(y); j <= hi(y); j++) for (let i = lo(x); i <= hi(x); i++) {
          const d = ((U(i) - x) ** 2 + (U(j) - y) ** 2) / (r * r);
          if (d < 1) A[j * N + i] = clamp(A[j * N + i] + k * (1 - d * d), 0, 1);
        }
      },
      // 泡のできぐあい（0〜1）。cov＝点てる所、moon＝三日月の所（ここは泡になってほしくない）
      stat() {
        let a = 0, b = 0;
        for (let i = 0; i < A.length; i++) { if (kind[i] === 1) a += Math.min(1, A[i] / .72); else if (kind[i] === 2) b += Math.min(1, A[i] / .72); }
        return { cov: a / total[1], moon: total[2] ? b / total[2] : 0 };
      },
      // 仕上げ：「の」の字を書くにつれて、立った泡がこまかくそろう
      settle(k) { for (let i = 0; i < A.length; i++) if (kind[i] === 1 && A[i] > .12) A[i] += (.95 - A[i]) * k; },
      paint() {
        const W = cv.width, d = img.data;
        for (let j = 0, p = 0, q = 0; j < M; j++) for (let i = 0; i < M; i++, p += 4, q++) {
          const x = (i + .5) / M * 2 - 1, y = (j + .5) / M * 2 - 1, rr = x * x + y * y;
          if (rr > 1.02) { d[p + 3] = 0; continue; }
          const u = clamp((i - .5) / 2, 0, N - 1.001), v = clamp((j - .5) / 2, 0, N - 1.001), iu = u | 0, iv = v | 0, fu = u - iu, fv = v - iv, o = iv * N + iu;
          const a = (A[o] * (1 - fu) + A[o + 1] * fu) * (1 - fv) + (A[o + N] * (1 - fu) + A[o + N + 1] * fu) * fv;
          let k = clamp((a + soft[q] * .34 - .2) / .5, 0, 1); k = k * k * (3 - 2 * k);
          const dark = 1 - rr * .32, g = grain[q] * 9;
          d[p] = (82 * dark) * (1 - k) + (196 + a * 20 + g) * k; d[p + 1] = (122 * dark) * (1 - k) + (216 + a * 14 + g) * k; d[p + 2] = (38 * dark) * (1 - k) + (122 + a * 34 + g) * k; d[p + 3] = 255;
        }
        ox.putImageData(img, 0, 0);
        cx.clearRect(0, 0, W, W);
        cx.save(); cx.beginPath(); cx.arc(W / 2, W / 2, W / 2, 0, 7); cx.clip();
        cx.imageSmoothingEnabled = true; cx.drawImage(off, 0, 0, W, W);
        // 泡の粒：はじめは大きく、点てるほどこまかくなって消える
        bub.forEach((b) => {
          const a = cell(b.x, b.y);
          if (a < .07 || a > .82) return;
          const r = b.r * (1.35 - a) * W / 300, px = (b.x + 1) / 2 * W, py = (b.y + 1) / 2 * W;
          cx.globalAlpha = Math.min(1, (a - .07) * 6) * (1 - a * .8);
          cx.fillStyle = '#dbe8a4'; cx.strokeStyle = '#7f9f3e'; cx.lineWidth = W / 320;
          cx.beginPath(); cx.arc(px, py, r, 0, 7); cx.fill(); cx.stroke();
          cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(px - r * .35, py - r * .35, r * .28, 0, 7); cx.fill();
        });
        cx.globalAlpha = 1;
        const sh = cx.createRadialGradient(W / 2, W / 2, W * .36, W / 2, W / 2, W * .5);   // ふちの影
        sh.addColorStop(0, 'rgba(20,24,8,0)'); sh.addColorStop(1, 'rgba(20,24,8,.5)');
        cx.fillStyle = sh; cx.fillRect(0, 0, W, W); cx.restore();
      },
    };
  }

  // 上から見た茶碗を舞台に置く。点てるときは正面が手前（亭主のほう）なので、180度回しておく
  function setBowl(c, cls) {
    const stage = $('#ck-stage');
    if (!c.cv) { c.cv = document.createElement('canvas'); c.cv.width = c.cv.height = Math.round(230 * Math.min(2, window.devicePixelRatio || 1)); c.foam = makeFoam(c.cv, sc().id === 'omote'); c.foam.paint(); }
    stage.innerHTML = `<div class="ck-bowl ${cls || ''}" id="ck-bowl"><div class="ck-ring" id="ck-ring">${ART.ckBowl()}</div></div>`;
    $('#ck-bowl').appendChild(c.cv);
    turnTo(c, 180);
    return stage;
  }
  function turnTo(c, deg) { c.deg = deg; $('#ck-ring').style.transform = `rotate(${deg}deg)`; c.cv.style.transform = `rotate(${deg - 180}deg)`; }

  async function whisk(c) {
    const omote = sc().id === 'omote', trick = c.g.trick;
    const stage = setBowl(c, trick === 'hop' ? 'small' : ''), bowl = $('#ck-bowl');
    bowl.insertAdjacentHTML('beforeend', omote ? `<svg class="ck-moon" viewBox="0 0 300 300" aria-hidden="true"><path d="${MOON}" fill="#f6c84b22" stroke="#f6e7a0" stroke-width="2.4" stroke-dasharray="7 6"/></svg>` : '');
    stage.insertAdjacentHTML('beforeend', `<div class="ck-dark" id="ck-dark"${trick === 'night' ? '' : ' hidden'}></div><div class="ck-chasen" id="ck-chasen">${ART.chasen(sc().chasenKey)}</div>
      <div class="ck-bars"><span class="bar1"><i id="ck-foam"></i></span><span class="bar2"><i id="ck-time"></i></span></div>`);
    tip(omote ? L('指で茶筅を、前後にシャカシャカ！ 泡はひかえめにして、三日月のところは残そう。') : L('指で茶筅を、前後にシャカシャカ！ 表面ぜんぶを、こまかい泡でおおおう。'));
    const GAIN = omote ? .056 : .044;   // 一度なでたときの泡のふえ方（三日月を残すほうは、ふれる所がせまいので少し多め）
    const T = (trick === 'sleepy' ? 11 : 17) * (1 - c.hard * .3), GOAL = (omote ? .93 : .955) - (trick === 'rain' ? .04 : 0), V_MAX = trick === 'gentle' ? 4.6 : 9.5;
    const ch = $('#ck-chasen'), dark = $('#ck-dark');
    let box, px = 0, now0 = 0, left = T, started = false, over = false, spills = 0, heat = 0, slow = 0, odd = false, dir = 0, tilt = 0, hopX = 0, hopY = 0;
    let pos = [0, 0], prev = null, paw = null, pawAt = 2.2, drop = .6, chosen = null, warned = 0;
    const size = () => { box = stage.getBoundingClientRect(); px = bowl.offsetWidth * .36; };   // px：茶碗の内側の半径（ピクセル）
    size();
    const mid = () => [box.width / 2 + hopX, bowl.offsetTop + bowl.offsetHeight / 2 + hopY];
    const place = () => { const m = mid(), x = m[0] + pos[0] * px, y = m[1] + pos[1] * px; ch.style.transform = `translate(${x}px,${y}px) rotate(${tilt.toFixed(1)}deg)`; dark.style.setProperty('--x', `${x}px`); dark.style.setProperty('--y', `${y - 20}px`); };
    place();
    // 茶筅を (x, y) へ動かす。速さ（茶碗の直径 ÷ 秒）で泡の立ちかたが決まる
    function stroke(x, y, t) {
      const r = Math.hypot(x, y); if (r > .98) { x *= .98 / r; y *= .98 / r; }
      if (prev && t > prev.t) {
        const dx = x - pos[0], dy = y - pos[1], len = Math.hypot(dx, dy), v = len / 2 / ((t - prev.t) / 1000), pw = clamp((v - .5) / 1.4, 0, 1);
        if (pw > 0) {
          const n = Math.ceil(len / (R * .4));
          for (let i = 1; i <= n; i++) c.foam.add(pos[0] + dx * i / n, pos[1] + dy * i / n, R, GAIN * pw * (len / n) / (R * .4));
        }
        slow = v < .7 ? slow : 0;
        const axis = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy);
        if (axis && axis !== dir && v > .8) { dir = axis; odd = !odd; SE.shaka(odd, clamp(v / 6, .2, 1)); buzz(5); }
        tilt += (clamp(dx * 60, -16, 16) - tilt) * .35;
        if (v > V_MAX) { heat += (v - V_MAX) * (t - prev.t) / 1000 * .9; if (heat > 1) { heat = 0; spill(); } } else heat = Math.max(0, heat - (t - prev.t) / 900);
        if (paw && paw.on && Math.hypot(x - paw.x, y - paw.y) < .34) shoo();
      }
      pos = [x, y]; prev = { t };
    }
    function spill() {
      spills++; SE.splash(); buzz(25);
      const m = mid(), a0 = Math.random() * 6;
      for (let i = 0; i < 7; i++) { const a = a0 + i * .9, s = document.createElement('i'); s.className = 'ck-spill'; const k = px * (1.3 + Math.random() * .3); s.style.left = `${m[0] + Math.cos(a) * k}px`; s.style.top = `${m[1] + Math.sin(a) * k}px`; s.style.width = s.style.height = `${5 + Math.random() * 8}px`; stage.appendChild(s); }
      if (spills <= 3) tip(L('こぼれちゃう！ もう少しやさしく。'));
    }
    function shoo() { if (!paw || !paw.on) return; paw.on = false; SE.meow(); paw.el.classList.remove('in'); const e = paw.el; paw = null; pawAt = T - left + 1.6 + Math.random(); setTimeout(() => e.remove(), 400); }
    const at = (e) => { const m = mid(), lift = e.pointerType === 'touch' ? 26 : 0; return [(e.clientX - box.left - m[0]) / px, (e.clientY - box.top - lift - m[1]) / px]; };   // 指で隠れないよう、少し上を点てる
    stage.onpointerdown = (e) => { if (over) return; size(); hold(stage, e); started = true; prev = null; const p = at(e); stroke(p[0], p[1], e.timeStamp); stage.classList.add('on'); };
    stage.onpointermove = (e) => {
      if (!prev || over) return;
      const list = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (list.length ? list : [e]).forEach((q) => { const p = at(q); stroke(p[0], p[1], q.timeStamp); });
    };
    stage.onpointerup = stage.onpointercancel = () => { prev = null; stage.classList.remove('on'); };

    await new Promise((done) => {
      const finish = () => { over = true; done(); };
      (function tick(now) {
        if (!c.live()) return done();
        const dt = now0 ? Math.min(.05, (now - now0) / 1000) : 0; now0 = now;
        if (started) left -= dt;
        const t = T - left;
        if (trick === 'hop' && started) { hopX = Math.sin(t * 2.3) * box.width * .1; hopY = -Math.abs(Math.sin(t * 4.6)) * box.width * .05; bowl.style.transform = `translate(${hopX.toFixed(1)}px,${hopY.toFixed(1)}px)`; }
        if (trick === 'paw' && started) {
          if (!paw && left < T - pawAt && left > 1.5) {   // 横から、ねこの手がのびてくる
            const s = Math.random() < .5 ? -1 : 1, a = Math.random() * 6, q = Math.random() * .5;
            paw = { x: Math.cos(a) * q, y: Math.sin(a) * q, on: false, until: left - 2.6, el: document.createElement('div') };
            paw.el.className = `ck-paw${s < 0 ? ' l' : ''}`; paw.el.innerHTML = ART.catPaw(); stage.appendChild(paw.el);
            const m = mid(); paw.el.style.top = `${m[1] + paw.y * px}px`; paw.el.style.setProperty('--tx', `${m[0] + paw.x * px}px`);
            const me = paw; requestAnimationFrame(() => me.el.classList.add('in')); setTimeout(() => { if (paw === me) me.on = true; }, 330);
          }
          if (paw && paw.on) c.foam.add(paw.x, paw.y, .34, -1.5 * dt);
          if (paw && left < paw.until) { const e = paw.el; e.classList.remove('in'); paw = null; pawAt = T - left + 1.4 + Math.random() * 1.2; setTimeout(() => e.remove(), 400); }
        }
        if (trick === 'rain' && started && (drop -= dt) < 0) {
          drop = .5; const a = Math.random() * 7, q = Math.sqrt(Math.random()) * .85, x = Math.cos(a) * q, y = Math.sin(a) * q, m = mid();
          c.foam.add(x, y, .18, -.55); SE.rain();
          const s = document.createElement('i'); s.className = 'ck-rip'; s.style.left = `${m[0] + x * px}px`; s.style.top = `${m[1] + y * px}px`; stage.appendChild(s); setTimeout(() => s.remove(), 700);
        }
        if (trick === 'sleepy' && started && left < 3.5 && warned < 1) { warned = 1; face(c, 'doze'); }
        c.foam.paint(); place();
        const s = c.foam.stat();
        $('#ck-foam').style.width = `${clamp(s.cov / GOAL, 0, 1) * 100}%`;
        $('#ck-time').style.width = `${clamp(left / T, 0, 1) * 100}%`;
        if (started && (slow += dt) > 1.6 && left > 2) { slow = -2; tip(L('もっと手早く、シャカシャカ！')); }
        if (omote && s.moon > .22 && warned < 2) { warned = 2; tip(L('三日月のところは、泡を立てないようにね。')); }
        if (s.cov > .8 && !chosen) { chosen = button(L('これでよし')); chosen.then(finish); }
        if (over) return;
        if (left <= 0 || (s.cov >= GOAL && (!omote || s.moon < .34))) return finish();
        requestAnimationFrame(tick);
      })(performance.now());
    });
    if (!c.live()) return;
    stage.onpointerdown = stage.onpointermove = null; stage.classList.remove('on');
    $('#ck-ok').hidden = true; dark.hidden = true;
    stage.querySelectorAll('.ck-paw').forEach((e) => e.remove());
    bowl.style.transform = ''; hopX = hopY = 0;
    const s = c.foam.stat();
    let mark = s.cov >= GOAL ? 2 : s.cov >= .78 ? 1 : 0, text = `${Math.min(100, Math.round(s.cov / GOAL * 100))}%`;
    if (!mark) text = L('泡が足りなかったね');
    if (omote && s.moon > .34) { mark = Math.min(mark, s.moon > .62 ? 0 : 1); text = L('三日月が消えちゃった'); }
    if (spills >= 3) { mark = Math.min(mark, trick === 'gentle' ? 0 : 1); text = L('こぼしちゃったね'); }
    c.pct = Math.min(100, Math.round(s.cov / GOAL * 100));
    if (!c.nth && mark) await no(c, stage, ch, px, mid);
    if (!c.live()) return;
    ch.classList.add('up'); await wait(260);
    await judge(c, mark, text);
  }

  // さいごに「の」の字を書いて、まん中から茶筅を上げる（できばえには数えない。落ちついて終わるための間）
  const NO = 'M154,84 C150,130 134,176 108,190 C84,200 70,176 78,146 C90,104 132,74 172,84 C218,96 232,142 212,178 C202,196 188,206 170,212';
  async function no(c, stage, ch, px, mid) {
    const box = stage.getBoundingClientRect(), bowl = $('#ck-bowl');
    bowl.insertAdjacentHTML('beforeend', `<svg class="ck-no" viewBox="0 0 300 300" aria-hidden="true"><path d="${NO}" class="g"/><path d="${NO}" class="p" pathLength="100"/><circle r="11" class="d"/></svg>`);
    const g = bowl.querySelector('.ck-no .g'), p = bowl.querySelector('.ck-no .p'), dot = bowl.querySelector('.ck-no .d'), N = 16, len = g.getTotalLength();
    const pts = [...Array(N + 1)].map((_, i) => { const q = g.getPointAtLength(len * i / N); return [q.x, q.y]; });
    tip(L('さいごに、しずかに「の」の字を書こう。'));
    let k = 0;
    const show = () => { p.style.opacity = k ? '' : 0; p.style.strokeDashoffset = 100 - k / N * 100; const q = pts[Math.min(k, N)]; dot.setAttribute('cx', q[0]); dot.setAttribute('cy', q[1]); };
    const go = (x, y) => { const m = mid(); ch.style.transform = `translate(${m[0] + (x - 150) / 108 * px}px,${m[1] + (y - 150) / 108 * px}px)`; };
    show(); go(pts[0][0], pts[0][1]);
    await new Promise((done) => {
      const t = setTimeout(done, 9000);
      stage.onpointerdown = stage.onpointermove = (e) => {
        if (e.type === 'pointerdown') hold(stage, e); else if (!e.buttons) return;
        const m = mid(), lift = e.pointerType === 'touch' ? 26 : 0, x = (e.clientX - box.left - m[0]) / px * 108 + 150, y = (e.clientY - box.top - lift - m[1]) / px * 108 + 150;
        go(x, y);
        for (let j = Math.min(N, k + 3); j > k || (j === 0 && k === 0); j--) if (Math.hypot(pts[j][0] - x, pts[j][1] - y) < 30) { k = Math.max(j, k + 1); SE.turn(); c.foam.settle(.16); c.foam.paint(); break; }
        show();
        if (k >= N) { clearTimeout(t); done(); }
      };
    });
    stage.onpointerdown = stage.onpointermove = null;
    const svg = bowl.querySelector('.ck-no'); if (svg) svg.remove();
    if (!c.live()) return;
    ch.style.transition = 'transform .3s ease-out'; go(150, 150); await wait(300); ch.style.transition = '';
  }

  // ---------- ④ 正面を向けて、お出しする ----------
  // 茶碗を指で回し、花の絵のある正面をお客さま（上）に向ける
  async function serve(c) {
    const stage = setBowl(c, 'serve'), spin = c.g.trick === 'spin';
    stage.insertAdjacentHTML('afterbegin', `<div class="ck-over" id="ck-over">${ART.guest(c.g.id)}</div>`);
    tip(L('お茶碗を指で回して、花の絵のある正面を、お客さまに向けよう。'));
    const bowl = $('#ck-bowl');
    let from = null, over = false, t0 = performance.now(), last = t0, notch = 0;
    const ang = (e) => { const r = bowl.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
    stage.onpointerdown = (e) => { hold(stage, e); from = ang(e); };
    stage.onpointermove = (e) => {
      if (from === null || over) return;
      const a = ang(e); let d = a - from; if (d > 180) d -= 360; if (d < -180) d += 360;
      from = a; turnTo(c, c.deg + d);
      const n = Math.round(c.deg / 30); if (n !== notch) { notch = n; SE.turn(); }
    };
    stage.onpointerup = stage.onpointercancel = () => { from = null; };
    if (spin) (function tick(now) {   // 術のかかった茶碗は、向きを変えながらかってに回る
      if (over || !c.live()) return;
      const dt = Math.min(.05, (now - last) / 1000), t = (now - t0) / 1000; last = now;
      if (from === null) turnTo(c, c.deg + Math.sin(t * .9) * 95 * dt + 22 * dt);
      requestAnimationFrame(tick);
    })(last);
    await button(L('お茶をどうぞ'));
    over = true;
    if (!c.live()) return;
    const off = Math.abs(((c.deg % 360) + 540) % 360 - 180);
    stage.onpointerdown = stage.onpointermove = null;
    await judge(c, off <= 12 ? 2 : off <= 30 ? 1 : 0, off > 30 ? L('正面が、お客さまのほうを向いていないよ') : '');
    if (c.live()) bowl.classList.add('away');
  }

  // 一服ぶん。とちゅうで3回目のミスになったら false
  async function oneBowl(c) {
    for (const step of [scoop, pour, whisk, serve]) { await step(c); if (!c.live()) return false; if (c.miss >= MAX_MISS) return false; }
    return true;
  }

  // ---------- お客さま帳（はじめの画面） ----------
  const met = () => GUESTS.filter((g) => bucket('guests')[g.id]);
  const nextGuest = () => GUESTS.find((g) => !bucket('guests')[g.id]);
  function list() {
    begin();
    const b = bucket('guests'), next = nextGuest(), open = met().length >= OPEN_OYOSE;
    render(head(L('おもてなし茶会')) + `
      ${say('happy', L('きょうは、あなたが亭主だよ。お客さまのことばをよく聞いて、好みに合った一服を点てよう！'))}
      <button class="btn primary ck-go" data-go="chakaiPlay:${(next || GUESTS[Math.floor(Math.random() * GUESTS.length)]).id}">${L('つぎのお客さまをむかえる')}</button>
      <h3>${L('お客さま帳')}　<span class="ck-count">${met().length}/${GUESTS.length}</span></h3>
      <div class="ck-book">${GUESTS.map((g) => b[g.id]
        ? `<button class="ck-card${b[g.id] === 3 ? ' gold' : ''}" data-go="chakaiPlay:${g.id}">${ART.guest(g.id, b[g.id] === 3 ? 'joy' : 'normal')}<b>${L(g.name).replace(/の/, '$&<wbr>')}</b><span class="stars">${stars(b[g.id])}</span></button>`
        : `<div class="ck-card yet${g === next ? ' next' : ''}">${ART.guest(g.id)}<b>？？？</b></div>`).join('')}</div>
      <h3>${L('大寄せの茶会')}</h3>
      ${open ? `<button class="btn" data-go="oyose"><b>${L('つぎつぎに来るお客さまを、ミス{n}回までに何名おもてなしできるかな？', { n: MAX_MISS })}</b><span class="d">${L('最高 {a}名', { a: bucket('oyose').best || 0 })}</span></button>`
    : `<p class="sub">${L('お客さま{n}名に★をもらうと、ひらきます。', { n: OPEN_OYOSE })}</p>`}`);
  }

  // ---------- お客さまを一人おもてなしする ----------
  async function play(id) {
    const g = guestOf(id), live = begin();
    const c = { g, taste: g.taste, line: g.hello, marks: [], miss: 0, nth: 0, hard: 0, live };
    render(head(L('おもてなし茶会')) + `
      <div class="ck-enter">
        <div class="ck-guest in">${ART.guest(g.id)}</div>
        <div class="ck-bub"><b>${L(g.name)}</b><br>${esc(L(g.hello))}</div>
        <button class="btn primary" id="ck-in">${L('どうぞ、お入りください')}</button>
      </div>`);
    SE.don(); setTimeout(() => { if (live()) SE.voice(g.voice, L(g.hello).length); }, 520);
    await new Promise((r) => { $('#ck-in').onclick = r; });
    if (!live()) return;
    SE.tap(); frame(c);
    const ok = await oneBowl(c);
    if (live()) result(c, ok);
  }

  // 点てたお茶の写真（自分の泡がそのまま残る）
  const photo = (c) => (c.cv ? `<div class="ck-photo">${ART.ckBowl()}<img src="${c.cv.toDataURL()}" alt=""></div>` : '');
  // 豆ちしき：知識クイズから一つ。流派に合うものだけ
  function trivia() {
    const q = QUIZ.filter((x) => x.s === 'all' || x.s === sc().id); const t = q[Math.floor(Math.random() * q.length)];
    return `<details class="card ck-tri"><summary>${L('お茶の豆ちしき')}：${esc(L(t.q))}</summary><p><b>${esc(L(t.c[t.a]))}</b><br>${esc(L(t.e))}</p></details>`;
  }
  async function result(c, ok) {
    const sum = c.marks.reduce((a, v) => a + v, 0);
    const star = !ok ? 0 : c.miss === 0 ? (sum >= 7 ? 3 : 2) : c.miss === 1 ? (sum >= 5 ? 2 : 1) : 1;
    const b = bucket('guests'), all = met().length;
    if (star) { b[c.g.id] = Math.max(b[c.g.id] || 0, star); persist(); }
    const done = all < GUESTS.length && met().length === GUESTS.length;   // はじめて全員をもてなした
    render(head(L('おもてなし茶会')) + `<div class="ck-enter"><div class="ck-guest" id="ck-big">${ART.guest(c.g.id, ok ? 'drink' : 'sad')}</div><div id="ck-after"></div></div>`);
    app.querySelector('h2').className = 'mini';
    if (ok) for (let i = 0; i < 3; i++) { await wait(i ? 620 : 420); if (!c.live()) return; SE.sip(i === 2); $('#ck-big').classList.toggle('sip', i % 2 === 0); }   // さいごは音を立てて吸い切る
    await wait(ok ? 700 : 300);
    if (!c.live()) return;
    $('#ck-big').classList.remove('sip');
    $('#ck-big').innerHTML = ART.guest(c.g.id, star === 3 ? 'joy' : ok ? 'normal' : 'sad');
    const line = star === 3 ? L(c.g.happy) : star === 2 ? L('けっこうなお服加減でございます。') : star ? L('ごちそうさまでした。つぎの一服も、楽しみにしているね。') : L('うーん…。また、おじゃまします。');
    const fix = (i, v) => (c.marks[i] === 2 ? '' : ` → <b class="m2">${v}</b>`);   // ぴったりでなければ、ちょうどよい量を添える
    const rows = [['natsume', L('抹茶'), c.amount ? amount(c.amount) + fix(0, amount(standard() + c.taste)) : ''], ['hishaku', L('お湯'), c.ml ? `${c.ml}ml${fix(1, '70ml')}` : ''], ['chasen', L('泡'), c.pct === undefined ? '' : `${c.pct}%`], ['chawan', L('正面'), '']];
    const next = nextGuest();
    render(`<div class="ck-bub"><b>${L(c.g.name)}</b><br>${esc(line)}</div>
      ${ok ? `<div class="big stars">${stars(star)}</div>` : H.FAIL}
      ${done ? say('joy', L('お客さま全員をおもてなしできたね！ あなたは、おもてなし名人だよ！')) : ''}
      <div class="card ck-sum">${photo(c)}<ul>${rows.slice(0, c.marks.length).map((r, i) => `<li>${ART.icon(r[0], sc().id)}<span>${r[1]} ${r[2]}</span><b class="m${c.marks[i]}">${MARK[c.marks[i]]}</b></li>`).join('')}</ul></div>
      ${ok ? trivia() : ''}
      ${ok && next ? `<button class="btn primary" data-go="chakaiPlay:${next.id}">${L('つぎのお客さまをむかえる')}</button>` : ''}
      <button class="btn${ok && next ? '' : ' primary'}" data-go="chakaiPlay:${c.g.id}">${L('もう一度')}</button>
      <button class="btn" data-go="chakai">${L('お客さま帳へ')}</button>`, $('#ck-after'));
    if (star) SE.voice(c.g.voice, line.length); else SE.fail();
    if (star === 3) { setTimeout(() => c.live() && SE.great(), 500); confetti(); }
  }

  // ---------- 大寄せの茶会：ミス3回まで、つぎつぎにもてなす ----------
  async function oyose() {
    const live = begin();
    let n = 0, miss = 0, last = null;
    const came = [];
    for (;;) {
      const g = GUESTS.filter((x) => x !== last)[Math.floor(Math.random() * (GUESTS.length - (last ? 1 : 0)))], taste = Math.floor(Math.random() * 3) - 1;
      last = g;
      const c = { g, taste, line: ORDERS[taste + 1], marks: [], miss, nth: n + 1, hard: Math.min(1, n * .08), live };
      frame(c); SE.don(); setTimeout(() => { if (live()) SE.voice(g.voice, 9); }, 350);
      const ok = await oneBowl(c);
      if (!live()) return;
      miss = c.miss;
      if (!ok) break;
      n++; came.push(g.id); face(c, 'drink'); SE.sip(true); await wait(750);
      if (!live()) return;
      face(c, 'joy'); SE.ok(n); await wait(450);
      if (!live()) return;
    }
    const b = bucket('oyose'), rec = n > (b.best || 0);
    if (rec) { b.best = n; persist(); }
    render(head(L('大寄せの茶会')) + `
      <div class="big">${n}${I18N.ja ? '<span class="unit">名</span>' : ''}</div>
      ${say(rec ? 'joy' : 'happy', L('{n}名のお客さまを、おもてなししました！', { n }) + (rec ? SEP + `<b>${L('あたらしい記録！')}</b>` : SEP + L('最高 {a}名', { a: b.best || 0 })))}
      <div class="ck-line-up">${came.slice(-12).map((id) => `<span>${ART.guest(id, 'joy')}</span>`).join('')}</div>
      <button class="btn primary" data-go="oyose">${L('もう一度')}</button>
      <button class="btn" data-go="chakai">${L('お客さま帳へ')}</button>`);
    if (rec && n) { SE.great(); confetti(); } else SE.fail();
  }

  return { list, play, oyose, met };
}
