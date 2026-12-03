/* ============================================================
   先行販売（senkou.html）の最短お届け日 — 都道府県ごと
   ------------------------------------------------------------
   2026-12-03 田崎さん確定（案1）。
   ・発送は 12月20日（日）以降 順次（ここは変えない）
   ・西日本22県＝翌日着なので最短お届けは **2026-12-21（月）**
   ・それ以外の25都道府県＝翌々日着なので **2026-12-22（火）**
   ・都道府県が分からないときは遅い方（12/22）に倒す
     ＝ヤマトが守れない日付を送り状に入れない

   🔴 県の分け方の正本は **gas/Code.gs の WEST_NEXTDAY_PREFS**（発送予定日の計算が
      元から使っている表）。ここはその写し。独自のリストを作らないこと。
      書き写さず、必ず次のコマンドで作り／突き合わせる:

        node scripts/senkou-delivery-prefs.js            # 貼る形を出力
        node scripts/senkou-delivery-prefs.js --check    # 本家とズレていないか検査
   ============================================================ */
(function (global) {
  'use strict';

  /* 発送開始日（お届け日ではない） */
  var SHIP_FROM = '2026-12-20';
  /* 西日本22県＝翌日着 / それ以外＝翌々日着 */
  var MIN_WEST = '2026-12-21';
  var MIN_EAST = '2026-12-22';
  /* 🎁「年末の定期便に同梱」を選んだときのお届け日（2026-12-03 田崎さん確定）。
     年内の定期便のお届けは 12月30日（水）。毎月1日固定ではない。
     この選択肢ではお届け日を選ばせず、この日で固定する。
     12/30 は水曜なので日曜スキップに当たらず、西12/21・東12/22 のどちらより後。 */
  var TEIKIBIN_DATE = '2026-12-30';

  var WEST_NEXTDAY_PREFS = [
    '福岡県',
    '佐賀県',
    '長崎県',
    '熊本県',
    '大分県',
    '宮崎県',
    '鹿児島県',
    '岡山県',
    '広島県',
    '鳥取県',
    '島根県',
    '山口県',
    '徳島県',
    '香川県',
    '愛媛県',
    '高知県',
    '大阪府',
    '兵庫県',
    '京都府',
    '滋賀県',
    '奈良県',
    '和歌山県'
  ];
  function isWest(pref) {
    return WEST_NEXTDAY_PREFS.indexOf(String(pref || '').trim()) >= 0;
  }

  /* その宛先の最短お届け日。未入力・不明は遅い方（12/22）。 */
  function minDateFor(pref) {
    return isWest(pref) ? MIN_WEST : MIN_EAST;
  }

  /* 'YYYY-MM-DD' → 「12月21日（月）」 */
  function labelOf(ymd) {
    var p = String(ymd || '').split('-');
    if (p.length < 3) return '';
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + ['日','月','火','水','木','金','土'][d.getDay()] + '）';
  }

  global.EDA_SENKOU_DELIVERY = {
    SHIP_FROM: SHIP_FROM, MIN_WEST: MIN_WEST, MIN_EAST: MIN_EAST, TEIKIBIN_DATE: TEIKIBIN_DATE,
    WEST_NEXTDAY_PREFS: WEST_NEXTDAY_PREFS,
    isWest: isWest, minDateFor: minDateFor, labelOf: labelOf
  };
})(typeof window !== 'undefined' ? window : this);
