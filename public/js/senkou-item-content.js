/* ============================================================
   先行販売の商品詳細ページ（senkou-item.html）の説明文
   ------------------------------------------------------------
   2026-12-10 新設。

   ■ 考え方（🔴 ここを崩さないこと）
   ・既存の商品がある9品（SENKOU-01〜08・14）は、説明文を**このファイルに持たない**。
     本番の正本をそのまま読む:
       public/data/products-master.js … description（商品説明の正本）
       public/data/pdp-content.js     … cut / cutCopy / pack / meals / thaw /
                                        cookTitle / cook[] / label（商品ページと同じ中身）
       public/data/pdp-content.js の EDA_PDP_PROFILE.beef … 飼育の訴求（origin / raise / how）
     ＝ 商品ページの文章を直したら、先行の詳細ページにも自動で乗る。写していない。
   ・このファイルが持っているのは次の3つだけ:
       ① 先行の品番 → 本番の productId の対応（MAP）
       ② オンラインショップに無い内臓5品の説明文（田崎さん確定の原文）
       ③ 本番の product.html にハードコードされていて、データとして読めない行の写し
          （SAUCE_ROWS / BEEF_ROWS）。写しなので、product.html を直したらここも直す。

   ■ 書いてはいけないこと（2026-12-10 田崎さん指示）
   🔴「残り◯個」を出さない
   🔴 等級（A5 / A4 / BMS）を出さない
   🔴 健康効果と結びつける書き方をしない（健康増進法）。オレイン酸は書かない
   🔴「無添加」は飼育の話（無添加飼育・無投薬）にだけ使う。商品そのものを無添加と
      呼んでよいのはハンバーグだけ。生ハムは発色剤・調味料入りなので無添加と書かない
   🔴 ヒレステーキは1枚150g（200g は過去の誤記）
   ============================================================ */
(function (global) {
  'use strict';

  /* ① 先行の品番 → 本番の productId。
     🔴 SENKOU-02 は本番 P050 の name が「…プレミアム生ロースト200g」で、先行の
        label には末尾の 200g が無い。突合は品番で行う（名前では引かない）。
     🔴 内臓5品（09〜13）は本番に商品が無いので対応先なし。 */
  var MAP = {
    'SENKOU-01': 'P001',   /* サーロインステーキ */
    'SENKOU-02': 'P050',   /* YAIBA × 江田和牛 プレミアム生ロースト */
    'SENKOU-03': 'P002',   /* 赤身ステーキ */
    'SENKOU-04': 'P024',   /* ヒレステーキ（1枚150g） */
    'SENKOU-05': 'P004',   /* 赤身スライス */
    'SENKOU-06': 'P026',   /* 霜降スライス */
    'SENKOU-07': 'P008',   /* ハンバーグ */
    'SENKOU-08': 'P010',   /* 生ハム */
    'SENKOU-14': 'P091'    /* YAIBA JAPANESE EXPERIENCE SAUCE */
  };

  /* 🔴 P050 の description の最後に「2つセットは生ロースト200gが2本（計400g）で、
     刃のソースは1本です。」という一文がある。先行販売に2つセットは無いので、
     その一文だけ出さない。前半は1文字も変えない。
     ＝ 書き足しはしていない。出さない文の指定だけをここに持つ。 */
  var DROP_SENTENCES = {
    'P050': ['2つセットは生ロースト200gが2本（計400g）で、刃のソースは1本です。']
  };

  /* ------------------------------------------------------------
     ② 内臓5品（SENKOU-09〜13）の説明文
     🔴 2026-12-07 田崎さん確定。原文は
        ~/Desktop/クロードコード/先行販売_配信準備/詳細ページ/
          内臓5品_共通説明文_確定.txt
          内臓5品_部位別説明文_確定.txt
        **1文字も変えないこと。** 直すときは上の2ファイルを直してから写す。
     🔴 1頭あたりの実測値は文章に使わない（田崎さん指示）。
     🔴「健康的」は書かない（健康増進法）。使っていない薬剤を並べる形にしてある。
     ------------------------------------------------------------ */
  var OFFAL_COMMON = [
    '内臓は、1頭から1パーツしか取れません。',
    'ロースやバラのような精肉は、枝肉が左右2つに分かれるぶん、1頭からまとまった量が取れます。内臓はそうではありません。タンは1本、ハラミも1頭に1つ。取れる量は、その牛1頭ぶんで終わりです。',
    'そのうえ、黒毛和牛の内臓が市場に出回る機会はほとんどありません。',
    'さらに、抗生物質・成長促進剤・強ホルモン剤を一切使わない無投薬飼育に取り組む農家はごくわずかです。その黒毛和牛の内臓を召し上がっていただける機会は、全国でも本当に限られています。'
  ];

  var OFFAL = {
    'SENKOU-09': {
      body: '横隔膜の背中側。内臓に分類されますが、赤身肉のような噛みごたえと脂のうまみを併せ持つ部位です。',
      cook: '強火で表面を焼き、中心にうっすら赤みが残るところで。塩、または刃ソースで。'
    },
    'SENKOU-10': {
      body: '舌の部位。焼肉カットでお届けします。付け根に近いところはやわらかく、先に向かうほど締まった食感になります。',
      cook: '片面を焼いて反り返ったら返して、さっと。レモンと塩で。'
    },
    'SENKOU-11': {
      body: '同じ横隔膜の、肋骨側。ハラミよりさらに少量しかとれません。繊維が細かく、ハラミよりやわらかい食感です。',
      cook: 'ハラミと食べ比べていただくと、違いがよく分かります。'
    },
    'SENKOU-12': {
      body: '尾の部位。骨付きの輪切りでお届けします。長く煮ることで、骨とすじからだしが出ます。',
      cook: '下ゆででアクを取り、2〜3時間ほど。スープ、コムタン、ポトフに。'
    },
    'SENKOU-13': {
      body: '頬の部位。よく動く部位なので、すじと赤身がこまかい層になっています。焼いても煮ても召し上がれます。',
      cook: '焼くなら薄めに、煮込むとやわらかくほどけます。'
    }
  };

  /* 🔤 英字の小見出し（product.html の .pdp-category と同じ役）。
     🔴 既存商品がある9品は products-master.js の tagEn を読む（写さない）。
        ここに持つのは、オンラインショップに商品が無い内臓5品だけ。
     🔴 部位の英名だけにとどめる。うたい文句・等級・産地の売り言葉は入れない
        （画面の訴求NGと同じ線）。 */
  var OFFAL_EN = {
    'SENKOU-09': 'Harami',
    'SENKOU-10': 'Beef Tongue',
    'SENKOU-11': 'Sagari',
    'SENKOU-12': 'Oxtail',
    'SENKOU-13': 'Tsurami'
  };

  /* ------------------------------------------------------------
     ③ product.html にハードコードされている行の写し
     🔴 データではなく product.html の中の配列なので、ここは**写し**。
        product.html を直したらここも直すこと。
     ------------------------------------------------------------ */

  /* 🧴 ソース（P091）の仕様。product.html の sauceRows と同じ中身。
     🔴 江田和牛の行（部位・飼育35ヶ月・加工地宮崎）はソースに当てはまらないので
        出さない。2026-11-22 に P091 のページで実際に出てしまった事故がある。 */
  var SAUCE_ROWS = [
    ['原材料', '沖縄産アップルバナナ、和歌山産あら川の桃、鳥取産西条柿、香川産和三盆ほか'],
    ['添加物', '化学調味料・保存料 不使用'],
    ['製造者', '株式会社ITADAKI（山口県下松市）'],
    ['保存方法', '直射日光を避けて保存してください'],
    ['配送', '冷凍便（お肉と同じ便で同梱してお届けします）']
  ];

  /* 🥩 江田和牛の共通の行。product.html の rows と同じ中身。 */
  var BEEF_ROWS = [
    ['加工地', '宮崎県'],
    ['保管', '冷凍 (-18°C 以下)'],
    ['賞味期限', '製造日より 6 ヶ月'],
    ['アレルゲン', '牛肉']
  ];
  /* 🍖 ハンバーグ（P008）だけはアレルゲンが違う（小麦を含む）。
     原材料・栄養成分は pdp-content.js の label から読むので、ここには持たない。 */
  var ALLERGEN_OVERRIDE = { 'P008': '牛肉・小麦' };

  /* 🧴 刃ソースが同梱される品（P049 / P050）に足す行。
     🔴 「タレの賞味期限 ／ 製造日より 1 年」は product.html の rows にある行の写し。
        これが無いと、ソースまで「製造日より 6 ヶ月」と読めてしまう。
     🔴 「タレの保存方法」は product.html の sauceRows の『保存方法』の値をそのまま
        使っている（文言は1文字も変えていない）。見出しだけ、お肉の『保管』と
        取り違えないように「タレの」を付けた。SENKOU-14 で冷凍バッジを外したのと
        同じ理由で、ソースは冷凍保存の品ではない。 */
  var WITH_SAUCE_ROWS = {
    'P049': true, 'P050': true
  };
  var SAUCE_EXTRA_ROWS = [
    ['タレの賞味期限', '製造日より 1 年'],
    ['タレの保存方法', '直射日光を避けて保存してください']
  ];

  /* ------------------------------------------------------------
     組み立て
     ------------------------------------------------------------ */
  function masterOf(productId) {
    var M = global.EDA_PRODUCTS_MASTER;
    if (!M || !M.products || !productId) return null;
    var hit = M.products.filter(function (p) { return p.productId === productId; });
    return hit.length ? hit[0] : null;
  }

  function descriptionOf(productId) {
    var p = masterOf(productId);
    var text = (p && p.description) || '';
    (DROP_SENTENCES[productId] || []).forEach(function (s) { text = text.split(s).join(''); });
    return text.trim();
  }

  /* 説明文を段落に割る。products-master.js の description は改行で段落を分けている
     ものと、1本で書かれているものがある。product.html と同じ扱いにそろえる。 */
  function paragraphsOf(productId) {
    var t = descriptionOf(productId);
    if (!t) return [];
    return t.split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function pdpOf(productId) {
    var C = global.EDA_PDP_CONTENT;
    return (C && productId && C[productId]) ? C[productId] : null;
  }

  function beefProfile() {
    var P = global.EDA_PDP_PROFILE;
    return (P && P.beef) ? P.beef : null;
  }

  /* 詳細ページが出す仕様の行（[見出し, 中身] の配列）。
     内容量は先行のカタログ（senkou-items.js）の値を使う＝カードと必ず一致する。 */
  function specRows(item) {
    var productId = MAP[item.pid] || '';
    var pdp = pdpOf(productId);
    var prof = beefProfile();
    var rows = [];

    if (item.pid === 'SENKOU-14') {                        /* 🧴 ソースは専用の行だけ */
      rows.push(['内容量', item.variant]);
      SAUCE_ROWS.forEach(function (r) { rows.push([r[0], r[1]]); });
      return rows;
    }

    if (pdp && pdp.cut) rows.push(['部位', pdp.cut]);
    rows.push(['内容量', item.variant]);
    if (pdp && pdp.meals) rows.push(['お召し上がり人数', pdp.meals]);
    if (prof && prof.origin) rows.push(['原産地', prof.origin]);
    if (prof && prof.raise) rows.push(['飼育', prof.raise]);
    BEEF_ROWS.forEach(function (r) {
      var v = (r[0] === 'アレルゲン' && ALLERGEN_OVERRIDE[productId]) ? ALLERGEN_OVERRIDE[productId] : r[1];
      rows.push([r[0], v]);
      /* お肉の賞味期限のすぐ下にタレの行を置く＝どちらの話か迷わせない */
      if (r[0] === '賞味期限' && WITH_SAUCE_ROWS[productId]) {
        SAUCE_EXTRA_ROWS.forEach(function (x) { rows.push([x[0], x[1]]); });
      }
    });
    if (pdp && pdp.pack) rows.push(['包装', pdp.pack]);
    if (pdp && pdp.thaw) rows.push(['解凍', pdp.thaw]);
    return rows;
  }

  /* 詳細ページが出す説明のかたまり。
     { paragraphs:[…], cutCopy:'…', cookTitle:'…', cook:[{t,d}], cookNote:'…',
       how:[{n,t,d}], rows:[[k,v]], source:'master'|'offal', missing:true? } */
  function contentFor(item) {
    if (!item) return null;
    var out = { rows: specRows(item), how: null, missing: false };
    var offal = OFFAL[item.pid];

    if (offal) {
      /* 内臓5品。共通文 → 部位の説明 → 調理 の順。オンラインショップに商品が無いので
         products-master.js / pdp-content.js からは何も引けない。 */
      out.source = 'offal';
      out.paragraphs = OFFAL_COMMON.concat([offal.body]);
      out.cookNote = offal.cook;
      out.en = OFFAL_EN[item.pid] || '';
      out.categoryLabel = '牛肉';
      var prof = beefProfile();
      out.how = prof ? prof.how : null;
      return out;
    }

    var productId = MAP[item.pid] || '';
    out.source = 'master';
    out.productId = productId;
    out.paragraphs = paragraphsOf(productId);
    /* 🔤 英字の小見出しとパンくずの区分は products-master.js の tagEn /
       categoryLabel をそのまま読む（product.html の 1488・1490行と同じ値）。
       写さないので、あちらを直せばこちらにも乗る。 */
    var mp = masterOf(productId);
    out.en = (mp && mp.tagEn) || '';
    out.categoryLabel = (mp && mp.categoryLabel) || '';
    var pdp = pdpOf(productId);
    if (pdp) {
      if (pdp.cutCopy && pdp.cutCopy !== out.paragraphs[0]) out.cutCopy = pdp.cutCopy;
      if (pdp.cookTitle) out.cookTitle = pdp.cookTitle;
      if (pdp.cook && pdp.cook.length) out.cook = pdp.cook;
      if (pdp.label) out.label = pdp.label;
    }
    /* 🔴 ソースに江田和牛の飼育の訴求を付けない（事実と違う表示になる）。 */
    if (item.pid !== 'SENKOU-14') {
      var prof2 = beefProfile();
      out.how = prof2 ? prof2.how : null;
    }
    /* 正本から1文字も引けなかったときは、作文で埋めずに「無い」と伝える */
    if (!out.paragraphs.length && !out.cutCopy) out.missing = true;
    return out;
  }

  global.EDA_SENKOU_ITEM_CONTENT = {
    MAP: MAP,
    OFFAL_COMMON: OFFAL_COMMON,
    OFFAL: OFFAL,
    OFFAL_EN: OFFAL_EN,
    SAUCE_ROWS: SAUCE_ROWS,
    SAUCE_EXTRA_ROWS: SAUCE_EXTRA_ROWS,
    BEEF_ROWS: BEEF_ROWS,
    descriptionOf: descriptionOf,
    paragraphsOf: paragraphsOf,
    specRows: specRows,
    contentFor: contentFor
  };
})(typeof window !== 'undefined' ? window : this);
