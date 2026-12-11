/* ============================================================
   先行販売の商品カタログ（14品）— 唯一の置き場
   ------------------------------------------------------------
   2026-12-10 切り出し。もとは senkou.html と senkou-line.html の
   インライン script に、価格だけ違う同じ14品が2本書かれていた。
   商品詳細ページ(senkou-item.html)が3本目になるため、ここ1か所にまとめた。

   🔴 name は決済と在庫減算の突合キー。ここの14品は products シートに
      「登録しない」ため、decrementStockAfterOrder は name が一致せず
      素通りする ＝ 既存商品の在庫も価格も一切動かさない。
      🧴 14品目の刃ソースだけは本番DB(P091)に実在する商品だが、ここの name は
         '先行｜YAIBA JAPANESE EXPERIENCE SAUCE' で P091 の name とは別物なので、
         同じく素通りする＝P091 の在庫(stock)は減らない。受注の歯止めは
         senkou-limits.js / GAS の SENKOU_LIMIT_BY_TITLE_ だけ。
      お歳暮(P051〜P057)とまったく同じ建て方。
      ＝ 希少部位5品の特別価格が products に恒久的な価格として残らない。
   🔴 そのぶん validateStockBeforeCheckout も効かない（未登録品は
      fail-open で通る）ので、受注の上限は stock で持つ。
      画面には数を出さない（「残り◯個」は出さない方針）。
   🔴 画面に出す名前は label。name（先行｜…）は内部用で画面には出さない。
   🔴 detailId は付けない。product.html は products-master.js を読むので、
      そこに無い品へ飛ばすと別商品に化ける。先行の詳細は senkou-item.html。

   ■ 価格は案内先ごとに2本ある（price.teikibin / price.line）
     ・teikibin … senkou.html      定期便ご利用者向け（安いほう）
     ・line     … senkou-line.html 公式LINEご登録者向け
     🔴 vid / pid / name は2枚で同じ。受注上限(senkou-limits.js)と
        締切(sale-close.js)は商品名で引くので**2枚で共有**になる。
        枠は在庫そのものなので共有が正しい。注文明細では金額で区別する。
   ============================================================ */
(function (global) {
  'use strict';

  var PREFIX = '先行｜';
  var IMG_DIR = 'public/images/products/drive/';

  /* 案内先の呼び名。カート行の senkouSrc に入り、ご注文手続きの3択で
     「年末の定期便に同梱」を出すかの判定に使う（'line' は出さない）。 */
  var SOURCES = ['teikibin', 'line'];
  var DEFAULT_SOURCE = 'teikibin';

  /* was … 通常価格（取り消し線で出す）。null は通常販売していない品。
     price … 案内先ごとの特別価格。 */
  var BASE = [
    { pid: 'SENKOU-01', vid: 'SENKOU-SIRLOIN', cat: 'steak', img: 'sirloin.jpg',
      label: 'サーロインステーキ', w: '200g',
      spec: ['1枚 200g'], was: 3600, price: { teikibin: 3000, line: 3200 } },
    { pid: 'SENKOU-02', vid: 'SENKOU-YAIBA-ROAST', cat: 'kakou', img: 'yaiba-roast.jpg',
      label: 'YAIBA × 江田和牛 プレミアム生ロースト', w: '200g',
      spec: ['生ロースト200g', '刃ソース80ml'], was: 7400, price: { teikibin: 5600, line: 6000 } },
    { pid: 'SENKOU-03', vid: 'SENKOU-RED-MEAT', cat: 'steak', img: 'red-meat.jpg',
      label: '赤身ステーキ', w: '200g',
      spec: ['1枚 200g'], was: 3400, price: { teikibin: 2690, line: 2900 } },
    /* 🥩 ヒレは1枚150g。200g は過去の誤記なので戻さないこと。 */
    { pid: 'SENKOU-04', vid: 'SENKOU-HIRE', cat: 'steak', img: 'hire-steak.jpg',
      label: 'ヒレステーキ', w: '150g',
      spec: ['1枚 150g'], was: 4750, price: { teikibin: 3750, line: 4200 } },
    { pid: 'SENKOU-05', vid: 'SENKOU-AKAMI-SLICE', cat: 'slice', img: 'wagyu-slice.jpg',
      label: '赤身スライス', w: '200g',
      spec: ['1袋 200g'], was: 2600, price: { teikibin: 2000, line: 2240 } },
    { pid: 'SENKOU-06', vid: 'SENKOU-SHIMOFURI-SLICE', cat: 'slice', img: 'shimofuri-slice.jpg',
      label: '霜降スライス', w: '200g',
      spec: ['1袋 200g'], was: 3700, price: { teikibin: 2680, line: 3140 } },
    { pid: 'SENKOU-07', vid: 'SENKOU-HAMBURG', cat: 'kakou', img: 'hamburg.jpg',
      label: 'ハンバーグ', w: '130g',
      spec: ['1個 130g'], was: 760, price: { teikibin: 600, line: 680 } },
    { pid: 'SENKOU-08', vid: 'SENKOU-RAW-HAM', cat: 'kakou', img: 'raw-ham-2026.jpg',
      label: '生ハム', w: '40g',
      spec: ['40g'], was: 1250, price: { teikibin: 870, line: 980 } },

    /* ───── オンラインショップに出していない希少部位・5品（先行販売限定） ───── */
    { pid: 'SENKOU-09', vid: 'SENKOU-HARAMI', cat: 'kishou', img: 'harami-new.jpg',
      label: '江田和牛ハラミ', w: '200g', rare: true,
      spec: ['1袋 200g'], was: null, price: { teikibin: 2680, line: 2980 } },
    { pid: 'SENKOU-10', vid: 'SENKOU-TONGUE', cat: 'kishou', img: 'tongue-new.jpg',
      label: '江田和牛タン', w: '200g', rare: true,
      spec: ['1袋 200g'], was: null, price: { teikibin: 2980, line: 3280 } },
    { pid: 'SENKOU-11', vid: 'SENKOU-SAGARI', cat: 'kishou', img: 'sagari-new.jpg',
      label: '江田和牛サガリ', w: '200g', rare: true,
      spec: ['1袋 200g'], was: null, price: { teikibin: 2480, line: 2780 } },
    { pid: 'SENKOU-12', vid: 'SENKOU-TAIL', cat: 'kishou', img: 'tail-new.jpg',
      label: '江田和牛テール', w: '500g', rare: true,
      spec: ['1袋 500g'], was: null, price: { teikibin: 2800, line: 2800 } },
    { pid: 'SENKOU-13', vid: 'SENKOU-TSURAMI', cat: 'kishou', img: 'tsurami-new.jpg',
      label: '江田和牛ツラミ', w: '200g', rare: true,
      spec: ['1袋 200g'], was: null, price: { teikibin: 1880, line: 2180 } },

    /* 🧴 刃ソース単品（2026-12-03 田崎さん決裁で保留解除・定価で追加）。
       🔴 定価なので値引き表示をしない（was は入れない）。flat:true で
          「通常 ¥◯（取り消し線）」でも「特別価格」でもなく「定価」と出す。
       🔴 rare は付けない。「特別販売」「超希少」は希少部位5品だけの印で、
          これは EC の通常販売品（本番DB P091・published ✔）。
       🔴 label は本番DBの name と1文字も変えない（在庫減算が名前の完全一致）。
       🔴 2枚で同じ定価。値引きしないので price は teikibin / line とも ¥3,240。
       🧊 temp:'' ＝ 冷凍バッジを出さない。本番DBの P091 は temp='冷凍' だが、
          これは「お肉と同じ冷凍便に同梱する」という配送便の印で、保存方法ではない
          （常温にすると常温便として ¥1,100 余計に送料がかかるため冷凍にしてある。
           products-master.js の P091 のコメントに経緯あり）。商品ページも
          保存方法「直射日光を避けて保存してください」／配送「冷凍便（お肉と同じ便で
          同梱してお届けします）」と分けて出している。カードに「冷凍」とだけ出すと
          保存方法を誤って伝えるので出さない。 */
    { pid: 'SENKOU-14', vid: 'SENKOU-YAIBA-SAUCE', cat: 'kakou', img: 'yaiba-sauce.jpg',
      label: 'YAIBA JAPANESE EXPERIENCE SAUCE', w: '80ml', flat: true, temp: '',
      spec: ['1本 80ml'], was: null, price: { teikibin: 3240, line: 3240 } }
  ];

  function normalizeSource(src) {
    var s = String(src || '').trim();
    return (SOURCES.indexOf(s) >= 0) ? s : DEFAULT_SOURCE;
  }

  /* 案内先1つぶんの商品リスト。呼ぶたびに新しい配列と新しいオブジェクトを返す
     （stock を後から GAS の残数で上書きするので、2枚ぶんが混ざらないように）。

     🔴 受注上限は public/js/senkou-limits.js が正本（GAS 側も同じ表を見る）。
        ここには数を書かない。表に無い品は 0＝買えない、にしておく
        （取り違えより安全）。 */
  function itemsFor(src) {
    var source = normalizeSource(src);
    var LIMITS = global.EDA_SENKOU_LIMITS || null;
    return BASE.map(function (b) {
      var it = {
        pid: b.pid, vid: b.vid, cat: b.cat, img: b.img,
        label: b.label, w: b.w
      };
      if (b.rare) it.rare = true;
      if (b.flat) it.flat = true;
      if (b.temp !== undefined) it.temp = b.temp;
      it.spec = b.spec.slice();
      it.was = b.was;
      it.now = b.price[source];
      it.name = PREFIX + b.label;
      it.variant = it.spec.join('／');
      var lim = LIMITS ? LIMITS.limitFor(b.label) : null;
      it.limit = (typeof lim === 'number') ? lim : 0;
      /* 🔴 残数は GAS に聞くまで分からない。null が「まだ分からない」。
         以前は上限(limit)を初期値にしていたため、残数を聞きに行って
         失敗すると**完売した品が「買えるカード」のまま出ていた**。
         2026-12-11 田崎さん指示「とにかく、売り切れたら買えないようにしよう」
         ＝迷ったら買わせない側に倒す。
         🔴 0 で初期化しない。0 は「完売」なので、まだ完売でない品を
            「完売しました」と言ってしまう。null は「確認中」と出して押せなくする。
         🔴 判定は senkou-page.js の stockKnown() / buyState() が持つ。
            typeof it.stock === 'number' でただしかを見るので、null <= 0 を
            完売と読まれる書き方を新しく増やさないこと。 */
      it.stock = null;                  /* 残数未取得。GAS に聞いて上書きする */
      return it;
    });
  }

  /* 品番（pid）から1品だけ。商品詳細ページ用。無ければ null。 */
  function findByPid(pid, src) {
    var want = String(pid || '').trim().toUpperCase();
    if (!want) return null;
    var hit = itemsFor(src).filter(function (it) { return it.pid === want; });
    return hit.length ? hit[0] : null;
  }

  global.EDA_SENKOU_ITEMS = {
    PREFIX: PREFIX, IMG_DIR: IMG_DIR,
    SOURCES: SOURCES, DEFAULT_SOURCE: DEFAULT_SOURCE,
    BASE: BASE,
    normalizeSource: normalizeSource,
    itemsFor: itemsFor,
    findByPid: findByPid
  };
})(typeof window !== 'undefined' ? window : this);
