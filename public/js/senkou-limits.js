/* ============================================================
   先行販売（senkou.html）の受注上限 — 商品ごと
   ------------------------------------------------------------
   2026-12-03 田崎さん確定。1注文あたりではなく、**この先行販売の通期の受注総数**。

   🔴 ここが唯一の正本。数を変えるときはこのファイルだけを直す。
   🔴 GAS(gas/Code.gs)にも同じ表が要る（Apps Script はこのファイルを読めない）。
      書き写すのではなく、必ず次のコマンドで作り直すこと:

        node scripts/senkou-limits-to-gas.js            # GAS に貼る形を出力
        node scripts/senkou-limits-to-gas.js --check    # GAS 側とズレていないか検査

   キーは注文明細の title（内部名）。画面に出す名前ではない。
   ============================================================ */
(function (global) {
  'use strict';

  var PREFIX = '先行｜';

  /* label は画面に出す名前。limit は通期の受注上限。 */
  var ITEMS = [
    { label: 'サーロインステーキ',                     limit: 20 },
    { label: 'YAIBA × 江田和牛 プレミアム生ロースト',  limit: 20 },
    { label: '赤身ステーキ',                           limit: 20 },
    { label: 'ヒレステーキ',                           limit: 20 },
    { label: '赤身スライス',                           limit: 20 },
    { label: '霜降スライス',                           limit: 20 },
    { label: 'ハンバーグ',                             limit: 20 },
    { label: '生ハム',                                 limit: 15 },
    { label: '江田和牛ハラミ',                         limit: 8 },
    { label: '江田和牛タン',                           limit: 6 },
    { label: '江田和牛サガリ',                         limit: 5 },
    { label: '江田和牛テール',                         limit: 2 },
    { label: '江田和牛ツラミ',                         limit: 4 },
    /* 🧴 刃ソース単品（2026-12-03 田崎さん決裁で保留解除・定価で追加）。
       本番DB P091 と同じ名前・同じ定価 ¥3,240。値引きはしない。 */
    { label: 'YAIBA JAPANESE EXPERIENCE SAUCE',        limit: 20 }
  ];

  /* 内部名（title）→ 上限 */
  var LIMIT = {};
  ITEMS.forEach(function (it) { LIMIT[PREFIX + it.label] = it.limit; });

  function isSenkouTitle(title) {
    return String(title || '').indexOf(PREFIX) === 0;
  }
  /* 内部名でも表示名でも引けるようにしておく（ページ側は label で持っているため） */
  function limitFor(nameOrTitle) {
    var s = String(nameOrTitle || '').trim();
    if (Object.prototype.hasOwnProperty.call(LIMIT, s)) return LIMIT[s];
    if (Object.prototype.hasOwnProperty.call(LIMIT, PREFIX + s)) return LIMIT[PREFIX + s];
    return null;
  }

  global.EDA_SENKOU_LIMITS = {
    PREFIX: PREFIX, ITEMS: ITEMS, LIMIT: LIMIT,
    isSenkouTitle: isSenkouTitle, limitFor: limitFor
  };
})(typeof window !== 'undefined' ? window : this);
