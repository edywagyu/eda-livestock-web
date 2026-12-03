/* ============================================================
   先行販売（senkou.html）の送料表 — 都道府県ごと
   ------------------------------------------------------------
   2026-12-03 田崎さん確定。ヤマトの実費（宮崎発・80サイズ・冷凍・税抜）を
   6地帯にまとめ、47都道府県すべてに単価を持たせる。設定額は税込。

   🔴 ここが唯一の正本。金額や区分を変えるときはこのファイルだけを直す。
   🔴 GAS(gas/Code.gs)にも同じ表が要る（Apps Script はこのファイルを読めない）。
      書き写すのではなく、必ず次のコマンドで作り直すこと:

        node scripts/senkou-shipping-to-gas.js            # GAS に貼る形を出力
        node scripts/senkou-shipping-to-gas.js --check    # GAS 側とズレていないか検査

   規則:
   ・先行販売の品が1点でもあれば、その注文の送料はこの表で決まる
   ・「¥11,000以上で送料無料」は適用しない（無料ラインは無し）
   ・freeShip 商品・リピート送料半額も適用しない
   ・お届け方法（ギフト／年末の定期便に同梱／お届け日を指定）で金額は変わらない。
     ギフト宛の送料0円も適用しない
   ・お届け先が複数あるときは、その中でいちばん高い地帯の額を1回だけ頂く
   ============================================================ */
(function (global) {
  'use strict';

  /* 地帯の定義。fee は税込。cost は参考（ヤマト実費・税抜） */
  var ZONES = [
    { key: 'hokkaido', label: '北海道',     fee: 2900, cost: 2590,
      prefs: ['北海道'] },
    { key: 'tohoku',   label: '東北・沖縄', fee: 2200, cost: 1970,
      prefs: ['青森県', '岩手県', '秋田県', '宮城県', '山形県', '福島県', '沖縄県'] },
    { key: 'kanto',    label: '関東・信越', fee: 1900, cost: 1690,
      prefs: ['茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '長野県', '山梨県'] },
    { key: 'chubu',    label: '中部・北陸', fee: 1600, cost: 1450,
      prefs: ['静岡県', '愛知県', '三重県', '岐阜県', '富山県', '石川県', '福井県'] },
    { key: 'kansai',   label: '関西・四国', fee: 1500, cost: 1330,
      prefs: ['大阪府', '京都府', '兵庫県', '奈良県', '滋賀県', '和歌山県', '徳島県', '香川県', '愛媛県', '高知県'] },
    { key: 'chugoku',  label: '中国・九州', fee: 1400, cost: 1220,
      prefs: ['鳥取県', '島根県', '岡山県', '広島県', '山口県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県'] }
  ];

  /* 都道府県 → 税込送料。47件すべて入る */
  var FEE = {};
  ZONES.forEach(function (z) { z.prefs.forEach(function (p) { FEE[p] = z.fee; }); });

  /* 都道府県が分からないときに使う額。
     フォームの都道府県は必須なので通常ここは通らないが、
     通ってしまったときに「取りそこねる」より「いちばん高い地帯で見る」側に倒す。 */
  var MAX_FEE = ZONES.reduce(function (m, z) { return Math.max(m, z.fee); }, 0);

  function normalize(pref) { return String(pref || '').trim(); }

  /* 1件ぶんの送料。未入力・表に無い都道府県は null（＝まだ決まっていない） */
  function feeFor(pref) {
    var p = normalize(pref);
    return (p && Object.prototype.hasOwnProperty.call(FEE, p)) ? FEE[p] : null;
  }

  /* 複数のお届け先ぶん。いちばん高い地帯の額を1回だけ返す。
     1件も分からなければ null（画面は「ご住所の入力後に表示」にする）。 */
  function feeForPrefs(prefs) {
    var best = null;
    (prefs || []).forEach(function (p) {
      var f = feeFor(p);
      if (f !== null && (best === null || f > best)) best = f;
    });
    return best;
  }

  function zoneOf(pref) {
    var p = normalize(pref), hit = null;
    ZONES.forEach(function (z) { if (z.prefs.indexOf(p) >= 0) hit = z; });
    return hit;
  }

  global.EDA_SENKOU_SHIPPING = {
    ZONES: ZONES, FEE: FEE, MAX_FEE: MAX_FEE,
    feeFor: feeFor, feeForPrefs: feeForPrefs, zoneOf: zoneOf
  };
})(typeof window !== 'undefined' ? window : this);
