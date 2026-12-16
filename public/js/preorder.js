/* ============================================================
   予約注文 — 売り切れ商品の「次回最短お届け日」
   ------------------------------------------------------------
   2026-09-07 田崎さん決定の仕様をここ1か所に集約する。
   商品ページ / 商品一覧 / チェックアウトの3画面が全部これを読むので、
   日数や文言を変えるときはこのファイルだけを直せばよい。

   仕様:
     ・在庫が 0 になったら「次回最短お届け日」を出し、そのままカートに入れて買える
     ・表示日 = 在庫が0になった日 + LEAD_DAYS(9日)
         内訳 … ミートクレストの加工7日(暦日・2026年5〜8月の実測7ロットから決定)
                 ＋ 出荷準備 ＋ 配送
     ・全国どこでも同じ日付を出す（東西で出し分けない）
     ・ご入金は注文時（＝通常商品とまったく同じ決済フロー）
     ・在庫が1以上に戻ったら、日付も指定日の下限も注意書きも全部消える

   🔴 過去日は絶対に表示しない。
      「在庫が0になった日」(products シートの soldOutAt) が未記録だったり、
      記録があっても発注をかけないまま9日を過ぎている場合は、
      その日付を出すと「昨日お届け予定」の商品が店頭に並ぶ。
      そのときは「今日 + LEAD_DAYS」に読み替える。

   🔴 日曜着はスキップして月曜。配送バー(products.html shipCountdownInit)と同じ規則。
      例外は shipFrom の値の末尾に ! を付けたとき（'2026-11-29!'）だけ。
      その商品はスキップせず、入れた日付ちょうどが最短着日になる。
   ============================================================ */
(function () {
  'use strict';

  var LEAD_DAYS = 9;
  var WDAY = ['日', '月', '火', '水', '木', '金', '土'];

  function noon(d) { var x = new Date(d); x.setHours(12, 0, 0, 0); return x; }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function today() { return noon(new Date()); }

  /* シートの値は Date で来ることも 'YYYY-MM-DD' 文字列で来ることもある */
  function parseDate(v) {
    if (!v && v !== 0) return null;
    if (v instanceof Date) return isNaN(v.getTime()) ? null : noon(v);
    var s = String(v).trim();
    if (!s) return null;
    /* 🔴 シートに「文字列の 'YYYY-MM-DD'」ではなく「日付」として入っていると、
       GAS は UTC の ISO 文字列 ('2026-09-11T15:00:00.000Z' = JST 9/12 00:00) を返す。
       これを先頭の日付部分だけ切り出すと 9/11 になり、丸一日前倒しで約束してしまう。
       末尾に時刻(T…)が付いている値は Date として解釈し、ブラウザのタイムゾーンに
       直してから日付を取る（日本から見れば 9/12 になる）。 */
    if (/\d{4}-\d{2}-\d{2}T/.test(s)) {
      var iso = new Date(s);
      return isNaN(iso.getTime()) ? null : noon(iso);
    }
    var m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) return noon(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    var d = new Date(s);
    return isNaN(d.getTime()) ? null : noon(d);
  }

  function skipSunday(d) { return d.getDay() === 0 ? addDays(d, 1) : d; }

  function toIso(d) {
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  /* 「9月16日（水）」 */
  function toLabel(d) {
    return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WDAY[d.getDay()] + '）';
  }

  function stockOf(p) {
    var n = Number(p && p.stock);
    return isNaN(n) ? null : n;
  }

  /* 📅 商品ごとの「この日以降でないと届けられない」指定（2026-09-08 追加）。
     products シートの shipFrom 列に 'YYYY-MM-DD' を入れると、在庫があっても
     その日より前の着日を選べなくなる。原料の入荷待ちで、売りは始めたいが
     早い着日は約束できない商品のため（はじめてセット＝バラ焼肉 9/10 入荷）。
     入荷して不要になったら列を空にするだけでよく、過ぎた日付は自動で無視される。 */
  /* 🗓 「入れた日付をそのまま下限にする」指定（2026-11-25 追加）。
     shipFrom の値の末尾に ! を付ける（例 '2026-11-29!'）と、下の日曜スキップを
     通さず、その日ちょうどが最短着日になる。ヤマトは日曜も配達するので、
     加工と出荷の都合で「この日が最短」と人が決めた日付を1日後ろにずらすと、
     お客様に伝えた着日と画面が食い違う（江田和牛焼肉3種セット＝11/27金 出荷・
     11/29日 着が最短）。! の無い値はこれまでどおり日曜→月曜に送るので、
     他の商品の挙動は変わらない。 */
  function shipFromIsExact(product) {
    var raw = product && (product.shipFrom || product.shipfrom || product.ship_from);
    return /!\s*$/.test(String(raw == null ? '' : raw));
  }

  /* 🔴 shipFrom の正本は【本番EC注文DB products タブの shipFrom 列】だけにする
     （2026-12-16）。public/data/products-master.js には書かないこと。
     決済ページ(checkout.html)は products-master.js を読まず public_catalog（＝シート）を
     直接見る。master だけに書くと「商品ページとカートは床のある日付、決済ページは
     ふつうの3日後が選べる」という食い違いになる。シートの1セルを空にすれば、
     商品ページ・一覧・カート・決済ページが一度に通常の3日後へ戻る。
     例: P097 リブローススライス / P098 スライス4種セット
         / P099 赤身ウデスライス = '2026-12-27!'
         （2026-12-16 田崎さん指示。配信文面は「12月25日（金）から順次発送」＝
          【発送が 12/25】なので、着日の床は宮崎発ヤマトの輸送日数で逆算する。
          gas/Code.gs 2130行 WEST_NEXTDAY_PREFS … 西日本22県=翌日着(輸送1日) /
          東日本25県＋北海道＋沖縄本島＝翌々日着(輸送2日)・県が不明なときも東扱い。
          遅いほうに合わせる＝12/25 発送 + 2日 = 【12/27（日）着】。
          12/27 指定を受けられることは田崎さんが確認済み。
          🔴 末尾の ! は必須。12/27 は日曜で、! が無いと skipSunday(58行) が
             12/28（月）へ送ってしまう。ヤマトは日曜も配達する。
          同日に 12/24 → 12/25 → 12/27 と2回動いている） */
  function shipFromOf(product) {
    var d = parseDate(product && (product.shipFrom || product.shipfrom || product.ship_from));
    if (!d) return null;
    if (d.getTime() <= today().getTime()) return null;               /* 過去日は出さない */
    return shipFromIsExact(product) ? d : skipSunday(d);
  }

  /* 🚫 この商品は予約を受けない（products シートの noPreorder 列に TRUE）。
     入荷の見通しが立たない品（災害で止まっている鶏、原料待ちの希少部位）は、
     自動計算の「今日+9日」を約束してしまうと守れない。TRUE を入れると
     在庫0のとき従来どおり「売り切れ」でボタンが止まる。
     空欄・列そのものが無い＝これまでどおり予約を受ける。 */
  function noPreorder(product) {
    var v = product && (product.noPreorder !== undefined ? product.noPreorder : product.nopreorder);
    if (v === true) return true;
    return String(v == null ? '' : v).trim().toUpperCase() === 'TRUE';
  }

  /* 在庫が無い＝予約受付の対象か */
  function isPreorder(product) {
    if (noPreorder(product)) return false;
    var s = stockOf(product);
    return s !== null && s <= 0;
  }

  /* 「次回最短お届け日」。在庫があり shipFrom も無いなら null（＝何も出さない） */
  function dateFor(product) {
    var sf = shipFromOf(product);
    if (!isPreorder(product)) return sf;      /* 在庫あり → shipFrom があればそれだけ効く */
    var base = parseDate(product.soldOutAt || product.soldoutAt || product.sold_out_at);
    var d = base ? addDays(base, LEAD_DAYS) : null;
    var t = today();
    /* 記録が無い / すでに過ぎている → 今日から数え直す（過去日は出さない） */
    if (!d || d.getTime() <= t.getTime()) d = addDays(t, LEAD_DAYS);
    d = skipSunday(d);
    /* 両方あるときは遅いほうを採る（どちらの制約も破らない） */
    return (sf && sf.getTime() > d.getTime()) ? sf : d;
  }

  function labelFor(product) { var d = dateFor(product); return d ? toLabel(d) : ''; }
  function isoFor(product) { var d = dateFor(product); return d ? toIso(d) : ''; }

  /* カタログ配列から商品名で引く索引を作る（各画面が持っている master をそのまま渡せる） */
  function indexByName(list) {
    var map = {};
    (list || []).forEach(function (p) { if (p && p.name) map[p.name] = p; });
    return map;
  }

  /* カートの中身から「予約になる商品」と「注文全体の最短お届け日」を出す。
     items … [{title, variant, qty}]  catalog … public_catalog の products 配列
     返り値 { items:[{title, label, iso, date}], date, iso, label }（無ければ date:null） */
  function forCart(items, catalog) {
    var byName = indexByName(catalog);
    var found = [];
    var latest = null;
    (items || []).forEach(function (it) {
      var t = (it && (it.title || it.name)) || '';
      var p = byName[t];
      /* 在庫切れ(予約)だけでなく、shipFrom で着日を後ろに寄せている商品も拾う。
         dateFor が null を返す＝どちらの制約も無い商品なので、そこで落ちる。 */
      if (!p) return;
      if (found.some(function (f) { return f.title === t; })) return;
      var d = dateFor(p);
      if (!d) return;
      found.push({ title: t, date: d, iso: toIso(d), label: toLabel(d) });
      if (!latest || d.getTime() > latest.getTime()) latest = d;
    });
    return {
      items: found,
      date: latest,
      iso: latest ? toIso(latest) : '',
      label: latest ? toLabel(latest) : ''
    };
  }

  /* 📅 カートの中身から「注文全体のお届け日の床」を Date で出す（2026-12-16 追加）。
     forCart と同じ考え方（いちばん遅い床を採る＝どの商品の約束も破らない）だが、
     カタログ配列ではなく「商品名 → 商品」を返す関数を渡す形。
     商品一覧・カートのドロワー側は すでに masterByTitle / getProductByTitle を
     持っているので、カタログをもう一度組み直さずに同じ床が引ける。
     床が無ければ null（＝これまでどおり「注文から3日後」のまま）。 */
  function floorFor(items, lookup) {
    var latest = null;
    if (typeof lookup !== 'function') return null;
    (items || []).forEach(function (it) {
      var p = lookup((it && (it.title || it.name)) || '');
      var d = p ? dateFor(p) : null;
      if (d && (!latest || d.getTime() > latest.getTime())) latest = d;
    });
    return latest;
  }

  window.EDA_PREORDER = {
    LEAD_DAYS: LEAD_DAYS,
    floorFor: floorFor,
    noPreorder: noPreorder,
    isPreorder: isPreorder,
    dateFor: dateFor,
    labelFor: labelFor,
    isoFor: isoFor,
    forCart: forCart,
    indexByName: indexByName,
    toIso: toIso,
    toLabel: toLabel
  };
})();
