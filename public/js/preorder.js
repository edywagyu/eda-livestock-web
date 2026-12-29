/* ============================================================
   お届け日の床（shipFrom） — 売り切れ商品の「予約受付」は廃止
   ------------------------------------------------------------
   2026-12-29 田崎さん指示で【在庫0の予約受付を全面的にやめた】。
   在庫が0になったら、従来どおり「売り切れ」でボタンが止まる。

   🔴 このファイルは消せない。予約とは別の機能が同居している:
      ・shipFrom … products シートの shipFrom 列に 'YYYY-MM-DD' を入れると、
        在庫があってもその日より前の着日を選べなくなる（原料の入荷待ち）。
        商品ページ / 一覧 / カート / 決済ページの床が、ここ1か所で決まる。
      ・末尾 ! の「ちょうどこの日」指定、日曜スキップ、floorFor/forCart の
        「注文単位でいちばん遅い床を採る」規則も、すべて shipFrom のために残す。

   予約オフの入れ方（2026-12-29）:
     ・PREORDER_ENABLED = false …… isPreorder() が常に false を返す
     ・dateFor() は在庫0の商品に対して必ず null を返す
       → 各画面の labelFor() が空になり、もともと用意してある
         「売り切れ／在庫切れ」の分岐にそのまま落ちる
     ・noPreorder（商品ごとの停止スイッチ）は列ごと残すが、既定がオフに
       なったので実質の出番は無い。再開するときは PREORDER_ENABLED を
       true に戻し、各HTMLの売り切れ分岐を戻すこと。

   🔴 バックエンドにも同じスイッチがある。
      gas/Code.gs の Script Property PREORDER_ENABLED を 'false' にしないと、
      GAS 側(validateStockBeforeCheckout)は在庫0を通し続ける。
      フロントだけ止めても実害は出ない（カートに入らないので届かない）が、
      片方だけ直した状態にはしない。
   ============================================================ */
(function () {
  'use strict';

  /* 🚫 在庫0の予約受付（2026-12-29 田崎さん指示で停止）。
     true に戻すと従来の「在庫が0になった日 + LEAD_DAYS」の予約計算が復活する。 */
  var PREORDER_ENABLED = false;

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

  /* 在庫が無い＝予約受付の対象か。
     🚫 2026-12-29 以降は PREORDER_ENABLED = false なので常に false。 */
  function isPreorder(product) {
    if (!PREORDER_ENABLED) return false;
    if (noPreorder(product)) return false;
    var s = stockOf(product);
    return s !== null && s <= 0;
  }

  /* 「お届け日の床」。在庫があって shipFrom も無いなら null（＝何も出さない）。
     🔴 在庫0の商品は【必ず null】を返す（2026-12-29 予約廃止）。
        ここで shipFrom を返してしまうと、売り切れた商品のカードに
        「◯月◯日〜お届け」が出て購入ボタンが生き返る。床は「在庫はあるが
        早い着日を約束できない」ための仕組みで、売り切れの代わりではない。 */
  function dateFor(product) {
    var s = stockOf(product);
    if (s !== null && s <= 0) return null;    /* 売り切れ＝買えない。日付は出さない */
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

  /* カートの中身から「お届け日に床がある商品」と「注文全体の最短お届け日」を出す。
     items … [{title, variant, qty}]  catalog … public_catalog の products 配列
     返り値 { items:[{title, label, iso, date}], date, iso, label }（無ければ date:null） */
  function forCart(items, catalog) {
    var byName = indexByName(catalog);
    var found = [];
    var latest = null;
    (items || []).forEach(function (it) {
      var t = (it && (it.title || it.name)) || '';
      var p = byName[t];
      /* shipFrom で着日を後ろに寄せている商品だけを拾う（2026-12-29 予約廃止で
         在庫切れの商品は dateFor が null を返す＝ここで落ちる）。 */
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
    PREORDER_ENABLED: PREORDER_ENABLED,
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
