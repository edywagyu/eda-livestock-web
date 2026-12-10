/* ============================================================
   先行販売（senkou.html / senkou-line.html）の最短お届け日
   ------------------------------------------------------------
   2026-12-10 田崎さん確定（変更）。
   ・**最短お届けは全国一律 2026-12-24（木）**
   ・発送日は画面に出さない。お客様には着日だけをご案内する
   ・ご注文期限は 2026-12-15（火）いっぱい（栓は public/js/sale-close.js）

   🔴 県別の出し分け（西日本22県=翌日着／それ以外=翌々日着）は、
      MIN_WEST と MIN_EAST が同じ日になったため**効かない状態**にしてある。
      仕組み（WEST_NEXTDAY_PREFS / isWest / minDateFor）はそのまま残してあるので、
      また分けたくなったら MIN_EAST を後ろの日付に戻すだけで復活する。
      ＝ロジックを消していないので、戻すときに書き直しが要らない。

   🔴 県の分け方の正本は **gas/Code.gs の WEST_NEXTDAY_PREFS**（発送予定日の計算が
      元から使っている表。通常商品・定期便・ギフトも共有している）。ここはその写し。
      書き写さず、必ず次のコマンドで作り／突き合わせる:

        node scripts/senkou-delivery-prefs.js            # 貼る形を出力
        node scripts/senkou-delivery-prefs.js --check    # 本家とズレていないか検査
   ============================================================ */
(function (global) {
  'use strict';

  /* 発送開始日。🔴 2026-12-10 から**画面には出さない**（着日だけをご案内する）。
     実態の発送は 12/22〜23 想定。どこにも表示していないので、表示用には使わないこと。 */
  var SHIP_FROM = '2026-12-22';
  /* 最短お届け日。2026-12-10 田崎さん確定で**全国一律 12/24（木）**。
     🔴 西/東で分けていた頃の名前を残してあるのは、また分けるときに
        MIN_EAST を後ろの日付に戻すだけで済むようにするため。
        いまは同じ日なので minDateFor() は県を見ても同じ答えを返す。 */
  var MIN_WEST = '2026-12-24';
  var MIN_EAST = '2026-12-24';
  /* 🎁「年末の定期便に同梱」を選んだときのお届け日（2026-12-03 田崎さん確定）。
     年内の定期便のお届けは 12月30日（水）。毎月1日固定ではない。
     この選択肢ではお届け日を選ばせず、この日で固定する。
     12/30 は水曜なので日曜スキップに当たらず、最短お届け 12/24 より後。 */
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

  /* その宛先の最短お届け日。
     🔴 いまは MIN_WEST と MIN_EAST が同じ日なので、どの県でも・未入力でも同じ答え。
        分け直すときは MIN_EAST を戻すだけでよい（呼び出し側は直さなくて済む）。 */
  function minDateFor(pref) {
    return isWest(pref) ? MIN_WEST : MIN_EAST;
  }

  /* 'YYYY-MM-DD' → 「12月24日（木）」 */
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
