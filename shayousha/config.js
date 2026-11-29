// ===== 社用車よやく帳 設定ファイル =====
// 社用車（軽トラック・軽バン・ダンプ）の使用予約と、車検・修理・保険の管理アプリ。
//
// ・Firebase を設定すると、全員がリアルタイムに共有します（どの端末からでも同じ予約表）。
// ・apiKey が空なら自動で「お試しモード（端末内保存）」で起動します。
//   URL に ?demo=1 を付けると「体験版」（サンプル入り・この端末だけ・いつでもリセット可）。
//   （config.js の値はクライアントに公開される前提の識別子です。機密保護は Firebase のルールで担保します）

window.SHA_CONFIG = {
  appName: "社用車よやく帳",
  appVersion: "2026-11-24a",

  // -------------------------------------------------------------------
  // Firebase Realtime Database（オセロ／勤怠などと同じプロジェクトを流用可）
  //   データは別パス "shayousha/" に保存され、他アプリと混ざりません。
  //   ↓ apiKey が空なら自動で「お試しモード（端末内保存）」になります。
  //   公開して全員で共有するときに、ここに値を入れ、Firebaseルールへ "shayousha" を追加します。
  // -------------------------------------------------------------------
  firebase: {
    apiKey: "",
    authDomain: "osero-77308.firebaseapp.com",
    databaseURL: "https://osero-77308-default-rtdb.firebaseio.com",
    projectId: "osero-77308",
    storageBucket: "osero-77308.firebasestorage.app",
    messagingSenderId: "401249829167",
    appId: "1:401249829167:web:c2649df6ff67f35958a1da"
  },

  // Firebase 内でこのアプリが使うルートパス（変更不要）
  dbRoot: "shayousha",

  // 管理する車両（表示順・色・アイコン）
  vehicles: [
    { key: "truck", name: "軽トラック", icon: "🛻", color: "#2563eb" },
    { key: "van",   name: "軽バン",     icon: "🚐", color: "#16a34a" },
    { key: "dump",  name: "ダンプ",     icon: "🚛", color: "#d97706" }
  ]
};
