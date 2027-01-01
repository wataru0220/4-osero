// ===== マドリックス：デザイン提案（コーディネイト） =====
// 1つ選ぶと、床・壁・天井・建具・家具・外まわりの色がそろって変わる。色と言葉はすべてこのファイルの STYLES にある。
(function (root) {
  'use strict';
  const C = root.CORE, S = {}, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // floor=居室の床 bf=寝室などの床(省くとfloor) wet=水回りの床 ent=玄関の床 acc=居間のアクセントの壁 bed=寝室のアクセントの壁 [色, 仕上げ]
  // wd/wd2=家具の木 fab=ソファ cus=クッション cov=ベッドカバー lamp=絵の照明の形 parts=[床, 壁・天井, ドア・窓, 照明・小物]
  const STYLES = C.STYLES = {
    simple: { n: 'シンプル', tag: '白を基調に、色数をしぼってすっきり', who: '片づいた見た目が好き、家具を後から変えたい方', roof: '#4a4f55', ext: '#f5f5f2', mat: 'plain', sash: '#3a3d40', door: '#5b6066', inDoor: '#efeeea', wall: '#fbfbf9', ceil: '#ffffff', floor: 'wood', wet: 'cf', ent: 'tile', acc: ['#d9dcdd', 'plain'], bed: ['#d5dbe0', 'plain'], wd: '#cdb08a', wd2: '#a88c69', fab: '#a9aeb1', cus: '#c6cacb', cov: '#c3cbd1', lamp: 'down', parts: ['明るいナラ色のフローリング', '白い塗り壁調クロス、1面だけ薄いグレー', '白い枠なし風のドア、黒っぽいサッシ', 'ダウンライト中心、飾りは1点だけ'], tip: '収納の扉も壁と同じ白にすると、部屋が広く見えます。' },
    natural: { n: 'ナチュラル', tag: '木とベージュの、やさしく落ち着く部屋', who: '小さなお子さまがいる、長く飽きない内装にしたい方', roof: '#7a5b46', ext: '#f3ead8', mat: 'siding', sash: '#8a7259', door: '#a8743f', inDoor: '#d2ab78', wall: '#f8f3e8', ceil: '#fdfaf3', floor: 'pine', wet: 'cf', ent: 'tile', acc: ['#dfe3c8', 'plain'], bed: ['#e8dcc4', 'plain'], wd: '#d0a063', wd2: '#b07f47', fab: '#d9ccb2', cus: '#a9b58a', cov: '#c9d1ac', lamp: 'pend', parts: ['パインやバーチなど明るい木の床', '生成りのクロス、1面だけ若草色', '木目のドア、木に近い色のサッシ', '布のかさの照明、観葉植物、麻のカーテン'], tip: '床・ドア・家具の木の色を近づけると、まとまりやすくなります。' },
    hokuo: { n: '北欧', tag: '白と明るい木に、くすんだ青や黄を少し', who: '冬も明るい部屋にしたい、小物で季節感を楽しみたい方', roof: '#3f4d5a', ext: '#dfe7ea', mat: 'boards', sash: '#f0f0ee', door: '#d9a13a', inDoor: '#f2efe8', wall: '#fbfaf7', ceil: '#ffffff', floor: 'white', wet: 'cf', ent: 'tile', acc: ['#7f9fb0', 'plain'], bed: ['#93a89b', 'plain'], wd: '#d8b98c', wd2: '#bb9866', fab: '#8fa3ad', cus: '#e0b04a', cov: '#9db4c0', lamp: 'globe', parts: ['白っぽい木の床（バーチ・白い塗装）', '白い壁、1面だけくすんだ青', '白い建具と白いサッシ', '丸いペンダント照明、柄のクッション、ラグ'], tip: '色を使うのは1面の壁と小物だけにすると、うるさくなりません。' },
    country: { n: 'カントリー調', tag: '板張りとパイン材の、あたたかい田舎家風', who: '手づくりや庭いじりが好き、木の傷みも味と思える方', roof: '#a5533a', ext: '#f4e6c6', mat: 'boards', sash: '#f4efe2', door: '#4f7a5c', inDoor: '#c48f54', wall: '#fbf3df', ceil: '#f6ead0', floor: 'pine', wet: 'terra', ent: 'terra', acc: ['#f1e8d3', 'boards'], bed: ['#a9bda0', 'boards'], wd: '#c98f4e', wd2: '#a56b35', fab: '#b9694f', cus: '#efe0bd', cov: '#c77f63', lamp: 'pend', parts: ['節のあるパインの床、水回りと玄関はテラコッタ', 'クリーム色の塗り壁、1面は白い板張り', '框（わく）のある木のドア、緑の玄関ドア', 'ほうろうのかさの照明、チェックの布、カゴ'], tip: '板張りは腰の高さまでにすると、かわいらしさを控えめにできます。' },
    french: { n: 'フレンチ', tag: '白とくすみ色の、やわらかく上品な部屋', who: 'アンティークの家具や花を飾りたい方', roof: '#6d7480', ext: '#f7f1ea', mat: 'plain', sash: '#f5f3ee', door: '#7f9cb0', inDoor: '#f1ece3', wall: '#faf5ee', ceil: '#fffdf9', floor: 'white', wet: 'stone', ent: 'stone', acc: ['#c9d3d8', 'boards'], bed: ['#e4cfcb', 'plain'], wd: '#e3d8c6', wd2: '#bfae95', fab: '#d8c3bd', cus: '#9fb3bf', cov: '#d9bcb8', lamp: 'chand', parts: ['白くかすれた木の床、水回りは石目のタイル', '白い壁にくすんだ青の板張りを1面', '飾り枠のある白いドア、水色の玄関ドア', '小さなシャンデリア、真ちゅうの取っ手、花'], tip: '金物を真ちゅう色にそろえると、ぐっと上品になります。' },
    nanou: { n: '南欧風', tag: '塗り壁とテラコッタの、明るい日ざしの家', who: '庭やテラスも楽しみたい、明るい外観が好きな方', roof: '#c2573a', ext: '#fbe7b8', mat: 'plain', sash: '#8b6b4a', door: '#2f7f78', inDoor: '#a9713f', wall: '#fdf4e2', ceil: '#fff9ec', floor: 'terra', bf: 'pine', wet: 'terra', ent: 'terra', acc: ['#eebf7d', 'plain'], bed: ['#a9cbc8', 'plain'], wd: '#b5793f', wd2: '#8c5629', fab: '#efe3c8', cus: '#2f8a86', cov: '#e0a566', lamp: 'pend', parts: ['テラコッタの床、寝室はパインの木の床', 'こて跡の残る塗り壁、1面はあんず色', '濃い木のドア、青緑の玄関ドア', '鉄の照明、絵付けタイル、素焼きの鉢'], tip: 'タイルの床は冬に冷たいので、床暖房やラグを一緒に考えると安心です。' },
    vintage: { n: 'ビンテージ', tag: '濃い木と革、深い緑。時を重ねた味わい', who: '古い家具や道具が好き、落ち着いた明るさが好みの方', roof: '#4b3a30', ext: '#d9c8a9', mat: 'boards', sash: '#3f3229', door: '#6b3f26', inDoor: '#7d5130', wall: '#f0e7d6', ceil: '#f4ecdd', floor: 'dark', wet: 'terra', ent: 'terra', acc: ['#4f6354', 'plain'], bed: ['#6b4a3c', 'boards'], wd: '#8b5a33', wd2: '#5e3a20', fab: '#96562f', cus: '#c79a4b', cov: '#77806a', lamp: 'pend', parts: ['濃いオークやウォルナットの床', '生成りの壁、1面は深い緑', '濃い木のドア、黒茶のサッシ', '真ちゅうの照明、革のソファ、古い時計'], tip: '暗くなりやすいので、天井と残りの壁は明るくし、照明を何か所かに分けます。' },
    brooklyn: { n: 'ブルックリン', tag: 'レンガと黒い鉄。工場を直して住むような部屋', who: 'かっこいい部屋が好き、配管や素材を見せたい方', roof: '#2f3336', ext: '#8f5a46', mat: 'brick', sash: '#1f2224', door: '#2b2e31', inDoor: '#3c3f42', wall: '#ecebe7', ceil: '#dcdad5', floor: 'dark', wet: 'concrete', ent: 'concrete', acc: ['#a9674f', 'brick'], bed: ['#5d6468', 'plain'], wd: '#9a6a40', wd2: '#33363a', fab: '#54585b', cus: '#a8643a', cov: '#5c6b78', lamp: 'rail', parts: ['濃い木の床、玄関と水回りはモルタル調', '白い壁、1面はレンガ（タイルや調クロスも可）', '黒い鉄枠の室内ドアと黒いサッシ', 'レール照明、裸電球、鉄の棚'], tip: '本物のレンガは重く厚みも出ます。薄いレンガタイルなら今の壁にも張りやすくなります。' },
    cafe: { n: 'カフェ風', tag: '板壁とくすみ色、黒板。くつろげる店のよう', who: '家で過ごす時間が長い、キッチンを見せたい方', roof: '#5b5048', ext: '#e9dfcf', mat: 'siding', sash: '#4a3d33', door: '#8c5a34', inDoor: '#a87546', wall: '#f6efe3', ceil: '#fbf6ec', floor: 'wood', wet: 'tile', ent: 'tile', acc: ['#b98a5c', 'boards'], bed: ['#8d9a86', 'plain'], wd: '#a97443', wd2: '#4a3a2e', fab: '#7f8a72', cus: '#d8b27c', cov: '#a3977f', lamp: 'pend', parts: ['オーク色のフローリング', 'ベージュの壁、1面は木の板張り', '木と黒い金物のドア、ガラス入りもよく合う', '低めに下げた照明、黒板、飾り棚'], tip: '食卓の照明は、卓上から70〜80cmほどの高さに下げると落ち着きます。' },
    wamodern: { n: '和モダン', tag: '和の落ち着きを、すっきりした線で', who: '和室を残したい、家族の年代が幅広いお宅', roof: '#3f444a', ext: '#ece5d8', mat: 'plain', sash: '#3b322b', door: '#6a4a33', inDoor: '#b88a5b', wall: '#f5f0e4', ceil: '#efe3cd', floor: 'wood', wet: 'stone', ent: 'stone', acc: ['#6f7f72', 'plain'], bed: ['#5b6675', 'plain'], wd: '#b48452', wd2: '#4d3a2c', fab: '#d5cdbb', cus: '#6b7d5a', cov: '#7c8a93', lamp: 'paper', parts: ['ナラやヒノキの床、玄関と水回りは石目のタイル', '珪藻土のような塗り壁、1面は利休色', '縦格子の木の建具、濃い茶のサッシ', '和紙の照明、低い家具、枝ものを1本'], tip: '家具を低くそろえると、天井が高く感じられます。' },
    kominka: { n: '古民家風', tag: 'こげ茶の柱と漆喰。昔からの家を生かす', who: '築年数のたった家、今ある柱や梁を見せたい方', roof: '#3b3e42', ext: '#f2eddf', mat: 'plain', sash: '#3a2c22', door: '#4a3222', inDoor: '#5f4029', wall: '#f7f2e4', ceil: '#8d6a48', floor: 'dark', wet: 'stone', ent: 'concrete', acc: ['#7a5638', 'boards'], bed: ['#b9a37c', 'plain'], wd: '#6f4629', wd2: '#472c1a', fab: '#3f5268', cus: '#b04a35', cov: '#4b6079', lamp: 'paper', parts: ['濃い色の無垢の床、玄関は土間', '白い漆喰風の壁、1面は焼き色の板張り', '格子戸や板戸、こげ茶の枠', '和紙や裸電球の照明、藍色の布'], tip: '天井も濃い色なので、壁は白く残して明るさを保ちます。' },
    hotel: { n: 'ホテルライク', tag: 'グレージュと濃い木、間接照明の上質な部屋', who: '生活感をおさえたい、夜にゆっくり過ごしたい方', roof: '#33363a', ext: '#b9b4ab', mat: 'tile', sash: '#2a2c2e', door: '#3a2f29', inDoor: '#5a4638', wall: '#ece7df', ceil: '#f8f6f2', floor: 'stone', bf: 'carpet', wet: 'stone', ent: 'stone', acc: ['#6a5547', 'boards'], bed: ['#8a8078', 'tile'], wd: '#6b4f3c', wd2: '#3a2c23', fab: '#b7aea2', cus: '#4b4a4c', cov: '#8d8479', lamp: 'down', parts: ['大きな石目のタイル、寝室はカーペット', 'グレージュの壁、1面は濃い木の板張り', '天井まで届く濃い木のドア、黒いサッシ', '間接照明、大きな鏡、そろいの寝具'], tip: 'コンセントやリモコンの位置を先に決めて隠すと、見た目が整います。' },
    resort: { n: 'リゾート', tag: '濃い木と籐、緑。旅先のようにゆったり', who: '植物が好き、デッキや庭とつなげて使いたい方', roof: '#5a4334', ext: '#efe3cb', mat: 'boards', sash: '#4a382b', door: '#7b4b2a', inDoor: '#8f5f38', wall: '#faf4e6', ceil: '#e6cfa8', floor: 'dark', wet: 'stone', ent: 'stone', acc: ['#3f7f7c', 'plain'], bed: ['#c4a277', 'boards'], wd: '#9c6a3c', wd2: '#6b4322', fab: '#f0e6d2', cus: '#3f8f8a', cov: '#5fa39c', lamp: 'globe', parts: ['チークのような濃い木の床、水回りは石目', '白い壁、1面は青緑、天井は明るい板張り', 'ルーバーの木のドア', '籐の照明、天井扇、大きな葉の植物'], tip: '掃き出し窓の外に同じ色のデッキを続けると、部屋が広がって見えます。' },
    std: { n: '標準の色', tag: 'はじめの色に戻します', who: '色をいったん白紙にして選び直したい方', roof: '#c2573a', ext: '#fbe7b8', mat: 'siding', sash: '#3a3d40', door: '#2f7f78', inDoor: '#c9a26d', wall: '#f7f4ee', ceil: '#fbfaf6', wd: '#b98a57', wd2: '#8a5f38', fab: '#8f9a86', cus: '#a3ad99', cov: '#9fb2c4', lamp: 'down', parts: ['部屋の種類ごとの標準の床', '白い壁、アクセントの壁なし', '標準のドアとサッシ', '標準の家具の色'], tip: '部屋ごとに変えた床と壁の色も、標準に戻ります。' }
  };
  const has = id => Object.prototype.hasOwnProperty.call(STYLES, id); S.has = has;
  const LIVE = ['ldk', 'living', 'dining', 'kitchen', 'ima', 'shokudo', 'ld', 'dk'], BED = ['bed', 'room', 'kids', 'study'];
  S.MATS = { plain: '塗り壁・クロス', boards: '板張り', brick: 'レンガ', tile: 'タイル' };
  S.of = (P, r) => STYLES[r && r.sty] || STYLES[P.look.sty] || null;
  // 家具の色の置きかえ表（parts.js の色 → コーディネイトの色）
  S.furn = s => s && s !== STYLES.std ? { '#b98a57': s.wd, '#8a5f38': s.wd2, '#8f9a86': s.fab, '#a3ad99': s.cus, '#9fb2c4': s.cov } : null;

  // アクセントにする壁：いちばん長く、窓や戸の少ない側
  S.side = function (P, k, r) {
    const D = C.derive(P, k), sc = { n: 0, e: 0, s: 0, w: 0 };
    for (const w of D.walls) for (const p of w.pieces || []) for (const q of [[p.a, -1], [p.b, 1]]) if (q[0] === r) { const s = S.dir(w, q[1]); if (!s) continue; sc[s] += p.s1 - p.s0; for (const o of w.opens) sc[s] -= 2.2 * Math.max(0, Math.min(p.s1, o.s1) - Math.max(p.s0, o.s0)); }
    return Object.keys(sc).sort((a, b) => sc[b] - sc[a])[0];
  };
  // 壁が部屋のどちら側にあるか。g=-1：部屋が壁の法線の＋側
  S.dir = (w, g) => { const x = w.nx * g, y = w.ny * g; return y < -.8 ? 'n' : y > .8 ? 's' : x < -.8 ? 'w' : x > .8 ? 'e' : ''; };

  // scope: all=家全体 in=内装だけ out=外まわりだけ f0/f1/f2=その階の内装 それ以外=部屋のid
  S.apply = function (P, id, scope) {
    const s = STYLES[id], L = P.look, whole = scope === 'all' || scope === 'in', inn = scope !== 'out'; let n = 0;
    if (scope === 'all' || scope === 'out') { P.roof.color = s.roof; L.ext = s.ext; L.extMat = s.mat; L.sash = s.sash; L.door = s.door; P.floors.forEach(f => f.opens.forEach(o => { if (C.OPENS[o.type].ent) delete o.color; })); }
    if (whole) { L.sty = id === 'std' ? '' : id; L.wall = s.wall; L.inDoor = s.inDoor; P.floors.forEach(f => f.opens.forEach(o => { const d = C.OPENS[o.type]; if (!d.ent && !d.glass) delete o.color; })); }
    if (inn) P.floors.forEach((f, k) => f.rooms.forEach(r => {
      const d = C.ROOMS[r.type]; if (!C.isIn(r) || d.k === 'void' || !(whole || scope === 'f' + k || scope === r.id)) return; n++;
      if (whole) { delete r.sty; delete r.wall; } else { r.sty = id; r.wall = s.wall; }
      dress(P, k, r, s, scope === r.id);
    }));
    return n;
  };
  // 1部屋分の床とアクセントの壁
  function dress(P, k, r, s, one) {
    const d = C.ROOMS[r.type];
    if (!['tatami', 'concrete', 'none'].includes(d.floor) && r.type !== 'bath' && r.floor !== 'tatami') { const v = d.floor === 'wood' ? (BED.includes(r.type) && s.bf || s.floor) : d.floor === 'cf' ? s.wet : s.ent; if (v && v !== d.floor) r.floor = v; else delete r.floor; }
    const a = LIVE.includes(r.type) ? s.acc : r.type === 'bed' || r.type === 'study' || BED.includes(r.type) && one ? s.bed : null; if (a) r.aw = { s: S.side(P, k, r), c: a[0], m: a[1] }; else delete r.aw;
  }
  // デザインを選んだ後に描き足した部屋にも、同じ床と壁を当てる。was＝直前の図面
  S.fresh = function (P, was) {
    const s = STYLES[P.look.sty]; if (!s) return; P.floors.forEach((f, k) => f.rooms.forEach(r => { if (!was.includes(`"${r.id}"`) && !r.floor && !r.sty && !r.aw && C.isIn(r) && C.ROOMS[r.type].k !== 'void') dress(P, k, r, s); }));
  };

  // ---------- 絵 ----------
  const sh = (c, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
  const fc = s => (root.VIEW3D.FLOOR[s.floor || 'wood'] || ['#c79d6b'])[0];
  S.art = function (s) {
    const o = [], R = (x, y, w, h, c, r) => o.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"${r ? ` rx="${r}"` : ''}/>`), P = (d, c) => o.push(`<path d="${d}" fill="${c}"/>`), L = (d, c, w) => o.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w || 1}"/>`), O = (x, y, r, c) => o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`);
    const f = fc(s), acc = s.acc || [s.wall, 'plain'], W = 320, a0 = 0, a1 = 196;
    R(0, 0, W, 190, s.wall); R(a0, 16, a1, 114, acc[0]); let d = '';
    if (acc[1] === 'boards') for (let x = 14; x < a1; x += 14) d += `M${x} 16V130`; if (acc[1] === 'brick') for (let i = 0; i < 12; i++) { const y = 16 + i * 9.5; d += `M0 ${y}H${a1}`; for (let x = i % 2 ? 10 : 20; x < a1; x += 20) d += `M${x} ${y}v9.5`; } if (d) L(d, acc[1] === 'brick' ? sh(acc[0], 1.35) : sh(acc[0], .86));
    R(0, 0, W, 16, s.ceil); L('M0 16H320', sh(s.ceil, .88), 1.5);
    R(0, 130, W, 60, f); d = ''; if (['terra', 'stone', 'tile'].includes(s.floor)) { for (let i = -3; i < 14; i++) d += `M${i * 32} 130L${160 + (i * 32 - 160) * 1.7} 190`; d += 'M0 142H320M0 161H320'; } else { for (const y of [137, 146, 158, 173]) d += `M0 ${y}H320`; d += 'M60 130v7M210 137v9M110 146v12M262 158v15M40 173v17M190 173v17'; } L(d, sh(f, .84));
    R(0, 126, W, 5, s.std ? s.wall : sh(s.wall, .95)); // 窓
    R(212, 34, 62, 62, s.sash); R(216, 38, 26, 54, '#cfe6f1'); R(245, 38, 25, 54, '#cfe6f1'); P('M216 78q14-12 26-4t28-3v21h-54z', '#a9c79a'); R(204, 30, 13, 84, sh(s.fab, 1.12)); R(269, 30, 13, 84, sh(s.fab, 1.12)); L('M200 30H286', s.wd2, 3);
    R(290, 48, 30, 82, s.inDoor); L('M290 130V48H320', sh(s.inDoor, .78), 2); O(296, 92, 2, s.sash); // ドア
    P('M56 176L92 150H232L254 176z', s.cus); P('M64 173L95 152.500H229L246 173z', sh(s.cus, 1.1)); // 敷物・ソファ
    R(38, 92, 128, 34, s.fab, 7); R(28, 104, 20, 44, sh(s.fab, .92), 6); R(156, 104, 20, 44, sh(s.fab, .92), 6); R(46, 118, 112, 26, sh(s.fab, 1.06), 4); L('M102 119V143', sh(s.fab, .86)); R(54, 100, 24, 21, s.cus, 4); R(128, 100, 24, 21, acc[0] === s.cus ? s.cov : s.cov, 4); R(34, 148, 5, 7, s.wd2); R(165, 148, 5, 7, s.wd2);
    R(112, 150, 84, 6, s.wd, 1); L('M118 156V174M190 156V174', s.wd2, 4); R(134, 142, 11, 8, '#fff', 2); // 卓
    R(262, 118, 20, 20, s.wd, 3); P('M272 118q-22-10-16-34 14 6 16 34M272 118q20-8 18-32-15 6-18 32M272 118q-6-26 2-42 9 18-2 42', '#5d8a55');
    R(62, 40, 30, 38, s.wd); R(65, 43, 24, 32, '#fbf9f3'); P('M67 72l8-14 6 8 4-5 3 11z', s.cus); R(100, 48, 20, 26, s.wd); R(103, 51, 14, 20, s.cov); // 額
    const b = '#fff0bd'; if (s.lamp === 'pend') for (const x of [134, 166]) { L(`M${x} 16V38`, s.sash, 1.5); P(`M${x - 11} 52Q${x - 9} 38 ${x} 38T${x + 11} 52z`, x === 134 ? s.door : s.door); O(x, 53, 4, b); }
    if (s.lamp === 'globe') { L('M150 16V34', s.sash, 1.5); O(150, 46, 13, '#fffaf0'); L('M137.500 43q12 5 25 0M138 50q12 5 24 0', sh('#fffaf0', .86)); } if (s.lamp === 'paper') { L('M150 16V30', s.sash, 1.5); R(135, 30, 30, 26, '#fffbee', 8); L('M135 37h30M135 43h30M135 49h30', '#e4d9bd'); }
    if (s.lamp === 'rail') { L('M104 20H180', '#1f2224', 3); for (const x of [116, 142, 168]) { L(`M${x} 20v9`, '#1f2224', 2); P(`M${x - 5} 29h10l2 9h-14z`, '#1f2224'); O(x, 39, 3, b); } }
    if (s.lamp === 'chand') { L('M150 16V34M130 42Q150 54 170 42M138 40Q150 50 162 40', '#b9975a', 2); for (const x of [130, 142, 158, 170]) { R(x - 2, 34, 4, 8, '#fff'); O(x, 32, 3, b); } } if (s.lamp === 'down') for (const x of [40, 110, 180, 250]) { R(x - 7, 14, 14, 3, b); P(`M${x - 7} 17h14l12 40h-38z`, 'rgba(255,240,190,.22)'); }
    return `<svg viewBox="0 0 320 190" role="img" aria-label="${esc(s.n)}の部屋の絵">${o.join('')}</svg>`;
  };
  const chips = s => `<span class="chips">${[fc(s), s.wall, (s.acc || [s.wall])[0], s.inDoor, s.wd, s.fab, s.cus].map(c => `<i style="background:${c}"></i>`).join('')}</span>`;

  // ---------- 選ぶ画面 ----------
  let A = null; S.init = a => A = a;
  const inRooms = P => P.floors.flatMap((f, i) => f.rooms.filter(r => C.isIn(r) && C.ROOMS[r.type].k !== 'void').map(r => [i, r]));
  S.open = function (scope) {
    const P = A.P, cur = P.look.sty || ''; A.show(`<div class="sth"><h3>デザイン提案</h3><button data-x>閉じる</button></div><p class="note" style="margin-top:0">雰囲気を1つ選ぶと、床・壁・ドア・家具・外まわりの色がそろって変わります。まず選んで、見え方を確かめてから決められます。</p><div class="stg">${Object.entries(STYLES).map(([id, s]) => `<button data-s="${id}" class="${id === cur ? 'on' : ''}">${S.art(s)}<b>${s.n}${id === cur ? '<em>いま</em>' : ''}</b><small>${s.tag}</small>${chips(s)}</button>`).join('')}</div>`, d => {
      d.className = 'wide'; d.scrollTop = 0; d.querySelector('.stg').onclick = e => { const b = e.target.closest('[data-s]'); if (b) S.one(b.dataset.s, scope); }; });
  };
  S.one = function (id, scope) {
    const P = A.P, s = STYLES[id], rs = inRooms(P), fl = [...new Set(rs.map(q => q[0]))]; scope = scope || 'all'; if (!rs.length) scope = 'all';
    const op = (v, n) => `<option value="${esc(v)}" ${v === scope ? 'selected' : ''}>${esc(n)}</option>`, row = (a, b) => `<tr><th>${a}</th><td>${b}</td></tr>`;
    A.show(`<div class="sth"><h3>${s.n}</h3><button data-b>一覧に戻る</button><button data-x>閉じる</button></div><div class="std"><div><div class="stv" id="stv">${S.art(s)}</div><div class="seg" id="stt" hidden><button data-v="art">イメージ</button><button data-v="in">わが家の室内</button><button data-v="out">わが家の外観</button></div></div>
<div><p class="stl">${s.tag}</p><p class="note">${s.who}に。</p><table class="stp">${row('床', s.parts[0])}${row('壁・天井', s.parts[1])}${row('ドア・窓', s.parts[2])}${row('照明・小物', s.parts[3])}</table>${chips(s)}<p class="note">${s.tip}</p></div></div>
<label class="f"><span>変える範囲</span><select id="sts">${op('all', '家全体（内装と外まわり）')}${op('in', '内装だけ')}${op('out', '外まわりだけ')}${fl.length > 1 ? fl.map(i => op('f' + i, `${i + 1}階の内装だけ`)).join('') : ''}${fl.map(i => `<optgroup label="${i + 1}階の部屋">${rs.filter(q => q[0] === i).map(q => op(q[1].id, q[1].name || C.ROOMS[q[1].type].n)).join('')}</optgroup>`).join('')}</select></label>
${!P.reno && rs.length ? '<label class="f"><input type="checkbox" id="str" style="flex:none"> いまの姿を「リフォーム前」に残して、後で見比べる</label>' : ''}
<p class="note">範囲の中の床と壁の色は置きかわります。1面だけ色を変えた壁は、寝室では別の落ち着いた色になります。畳・浴室・設備の色はそのままです。キッチンなど火を使う部屋では、壁や天井に使える材料が決められている場合があります。実際の材料は工務店が確認します。</p><div class="row"><button class="pri" data-go>${id === 'std' ? '標準の色に戻す' : 'このデザインに変える'}</button></div>`, d => {
      d.className = 'wide'; d.scrollTop = 0; const $ = q => d.querySelector(q), sel = $('#sts'), pic = {}; let v = 'art';
      const draw = () => { d.querySelectorAll('#stt button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); $('#stv').innerHTML = v === 'art' ? S.art(s) : `<img src="${pic[v]}" alt="${v === 'in' ? 'わが家の室内' : 'わが家の外観'}に当てはめた絵">`; };
      const make = () => { if (!rs.length) return; const r = A.pics(Q => S.apply(Q, id, sel.value), sel.value); if (!r) return; Object.assign(pic, r); $('#stt').hidden = false; v = sel.value === 'out' ? 'out' : 'in'; draw(); };
      $('#stt').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { v = b.dataset.v; draw(); } }; $('[data-b]').onclick = () => S.open(sel.value); sel.onchange = make; setTimeout(() => { if (d.open && d.contains(sel)) make(); }, 30);
      $('[data-go]').onclick = () => { const g = sel.value, keep = $('#str') && $('#str').checked; d.close(); A.use(Q => S.apply(Q, id, g), g, keep, s.n); };
    });
  };
  root.STYLE = S;
})(typeof window !== 'undefined' ? window : globalThis);
