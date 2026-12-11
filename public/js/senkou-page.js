/* ============================================================
   先行販売ページの中身 — senkou.html / senkou-line.html / senkou-item.html の共通
   ------------------------------------------------------------
   2026-12-10 切り出し。もとは senkou.html と senkou-line.html の <script> に、
   価格と1行の差しかない同じ620行が2本入っていた。商品詳細ページ
   (senkou-item.html)が3本目になるため、ここ1か所にまとめた。

   🔴 ページ側は読み込む前に window.EDA_SENKOU_PAGE に設定を置く:
        { src: 'teikibin' | 'line',      案内先。価格とカート行の印(senkouSrc)が決まる
          mode: 'list' | 'item' }        一覧か、商品1点の詳細か
      mode の既定は 'list'。
      🔴 src に既定は置かない（2026-12-10 田崎さん承認）。一覧ページは HTML 側が
         必ず書く。商品詳細ページ(mode:'item')は ?src= だけを見て、無いときは
         **価格もカートのボタンも出さず**にご案内を出す。既定に寄せると
         ?src= の落ちたURLで安いほう（定期便価格）が出てしまうため。

   🔴 先に読み込んでおくもの（この順）:
        public/js/sale-close.js          締切（商品名で引く最後の栓）
        public/js/senkou-limits.js       受注上限の正本
        public/js/senkou-delivery.js     最短お届け日の正本
        public/js/senkou-items.js        14品のカタログ
      mode:'item' のときはさらに
        public/data/products-master.js   説明文の正本
        public/data/pdp-content.js       部位・解凍・焼き方・飼育の正本
        public/js/senkou-item-content.js 上の2つを組み立てる

   🔴 カートの数量の正は localStorage の 'eda-cart' だけ（決済ページと同じ1か所）。
      一覧でも詳細でも同じ関数で書くので、点数と合計が食い違わない。
   ============================================================ */
(function () {
  'use strict';

  /* ============================================================
     ページの設定（HTML 側が window.EDA_SENKOU_PAGE で渡す）
     ------------------------------------------------------------
     src  … 'teikibin'（定期便ご利用者向け・senkou.html）
             'line'（公式LINEご登録者向け・senkou-line.html）
             商品詳細ページは開いたときの ?src= を見る（下の SRC）。
     mode … 'list'（一覧）／'item'（商品1点の詳細）
     🔴 SENKOU_SRC はカート行の印（senkouSrc）になり、ご注文手続きの3択で
        「年末の定期便に同梱」を出すかの判定に使われる（'line' は出さない）。
        ここを取り違えると、公式LINEの方に定期便の選択肢が出る。
     ============================================================ */
  var CFG = (typeof window !== 'undefined' && window.EDA_SENKOU_PAGE) || {};
  var CAT = (typeof window !== 'undefined' && window.EDA_SENKOU_ITEMS) || null;
  var MODE = (CFG.mode === 'item') ? 'item' : 'list';

  /* 🔴 商品詳細ページは、どちらの案内から来たかを ?src= で受ける（価格が違うため）。
     指定が無い／知らない値のときは senkou-items.js が 'teikibin' に寄せる。 */
  function queryParam(k) {
    try {
      var m = new RegExp('[?&]' + k + '=([^&#]*)').exec(location.search);
      return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
    } catch (e) { return ''; }
  }
  /* 🔴 商品詳細ページは ?src= が**無いと価格を出さない**（2026-12-10 田崎さん承認）。
        案内先が分からないまま既定（定期便＝安いほう）に寄せると、公式LINEの方が
        ?src= の落ちたURLを開いたときに定期便価格が出てしまう。
        ＝ 分からないときは値段を言わない。一覧のカードからは必ず付いて飛ぶので、
           ふだんのご利用には出てこない画面。
     🔴 一覧ページ（mode:'list'）は HTML 側が src を明示しているので、ここは常に true。 */
  var SRC_RAW = (MODE === 'item') ? String(queryParam('src') || '').trim() : String(CFG.src || '').trim();
  var SRC_GIVEN = !!(CAT && CAT.SOURCES.indexOf(SRC_RAW) >= 0);
  var SENKOU_SRC = CAT ? CAT.normalizeSource(SRC_RAW) : 'teikibin';

  /* ============================================================
     先行販売（非公開・URL案内のみ）
     ------------------------------------------------------------
     🔴 14品のカタログは public/js/senkou-items.js が正本。name・価格・
        受注上限の決め事とその理由は、すべてそちらのコメントに書いてある。
     ============================================================ */

  var IMG = CAT ? CAT.IMG_DIR : 'public/images/products/drive/';
  var PREFIX = CAT ? CAT.PREFIX : '先行｜';

  /* ご注文期限 12/15（火）いっぱい（2026-12-10 田崎さん変更。12/13 → 12/15）。
     sale-close.js の CLOSE_AT と同じ時刻にそろえてある
     （あちらは秒を補わないので「12/16 00:00」と書いて 12/15 いっぱいで閉じる）。 */
  var ORDER_CLOSE_AT = new Date('2026-12-16T00:00:00+09:00');
  /* 🎁「年末の定期便に同梱」のお届け日（固定）。正本は public/js/senkou-delivery.js。 */
  var TEIKIBIN_DATE = (typeof window !== 'undefined' && window.EDA_SENKOU_DELIVERY)
    ? window.EDA_SENKOU_DELIVERY.TEIKIBIN_DATE : '2026-12-30';


  /* ============================================================
     📅 画面に出す日付は、ここ1か所から描く（直書きしない）
     ------------------------------------------------------------
     ・ご注文期限 … ORDER_CLOSE_AT の1つ前の日（栓と必ず同じ日になる）
     ・最短お届け … public/js/senkou-delivery.js の MIN_WEST（正本）
     HTML に書いてある日付は、JS が読めなかったときのための控えで、
     読めれば必ずここで上書きする。日付を変えるときは定数だけを直す。
     ============================================================ */
  var DELIV_MIN_YMD = (typeof window !== 'undefined' && window.EDA_SENKOU_DELIVERY)
    ? window.EDA_SENKOU_DELIVERY.MIN_WEST : '';
  var CLOSE_YMD = (function () {
    var d = new Date(ORDER_CLOSE_AT.getTime() - 1);   /* 12/16 00:00 の1つ前 ＝ 12/15 */
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  })();
  function dateLabel(ymd) {
    if (!ymd) return '';
    if (window.EDA_SENKOU_DELIVERY) return window.EDA_SENKOU_DELIVERY.labelOf(ymd);
    var p = String(ymd).split('-');
    if (p.length < 3) return '';
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + ['日','月','火','水','木','金','土'][d.getDay()] + '）';
  }
  /* 期限帯の大きな数字（12<span class="u">月</span>15<span class="u">日</span><span class="dow">（火）</span>） */
  function bigDateHtml(ymd, suffix) {
    var p = String(ymd || '').split('-');
    if (p.length < 3) return '';
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return (d.getMonth() + 1) + '<span class="u">月</span>' + d.getDate() + '<span class="u">日</span>'
      + '<span class="dow">（' + ['日','月','火','水','木','金','土'][d.getDay()] + '）' + (suffix || '') + '</span>';
  }
  function paintDates() {
    var els = document.querySelectorAll('[data-senkou-date]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var which = el.getAttribute('data-senkou-date');
      var ymd = (which === 'close') ? CLOSE_YMD
              : (which === 'teikibin') ? TEIKIBIN_DATE
              : DELIV_MIN_YMD;
      if (!ymd) continue;                                  /* 読めなければ HTML の控えのまま */
      var sfx = el.getAttribute('data-senkou-suffix') || '';
      if (el.classList.contains('deadline-d')) el.innerHTML = bigDateHtml(ymd, sfx);
      else el.textContent = dateLabel(ymd) + sfx;
    }
  }

  /* 🔴 14品のカタログは public/js/senkou-items.js が正本。案内先(src)ごとの価格・
     内部名(name)・内容量(variant)・受注上限(limit)・初期在庫(stock)は、すべて
     あちらが組んで返す。ここには品名も数字も書かない（2枚のページと詳細ページで
     取り違えないため）。 */
  var ITEMS = CAT ? CAT.itemsFor(SENKOU_SRC) : [];

  /* 🧮 残数（上限 − 受注済み）は GAS に聞く。同じ上限表をサーバー側も見ていて、
     決済の直前にも検査している（画面だけでは同時注文を止められないため）。
     🔴 取れなかったときは**買わせない**（2026-12-11 田崎さん指示）。
        以前は「上限そのままで描く＝買えるが最後は GAS が弾く」にしていたため、
        完売した品が買えるカードのまま出ていた。いまは「確認中」で押せなくする。
        仕組みは下の fetchRemaining() / buyState() にある。 */
  var REMAINING_URL = 'https://script.google.com/macros/s/AKfycbx7u3D5mMFGW4FMTLy5eeH6BjOtnSuzIzEmjtHu5hy7O8YcPpeou3DJyyesuffDHTFFyQ/exec?action=senkou_remaining';

  var CART_KEY = 'eda-cart';
  var DELIV_KEY = 'eda-senkou-delivery';

  /* 🚚 送料の但し書き。
     🔴 product.html の「送料 ¥1,100（北海道・沖縄は ¥2,200）」を写さないこと。
        先行販売の送料は都道府県ごとの6地帯で、**送料無料のラインが無い**
        （public/js/senkou-shipping.js の規則「¥11,000以上で送料無料は適用しない」
        「freeShip 商品・リピート送料半額も適用しない」）。写すと嘘になる。
     🔴 金額は直書きしない。正本（senkou-shipping.js の ZONES の fee）から毎回
        計算する。表を直せばこの行も変わる。読めなかったときは金額を言わない。 */
  function shippingRange() {
    var S = (typeof window !== 'undefined') && window.EDA_SENKOU_SHIPPING;
    if (!S || !S.ZONES || !S.ZONES.length) return null;
    var lo = null, hi = null;
    S.ZONES.forEach(function (z) {
      var f = Number(z.fee);
      if (!isFinite(f)) return;
      if (lo === null || f < lo) lo = f;
      if (hi === null || f > hi) hi = f;
    });
    return (lo === null) ? null : { lo: lo, hi: hi };
  }
  function priceNoteText() {
    var r = shippingRange();
    if (!r) {
      /* 表が読めないときは金額を出さない（違う額を言うより何も言わない） */
      return '表示価格はすべて税込 / 送料は別途、お届け先の都道府県により異なります';
    }
    var amount = (r.lo === r.hi) ? ('¥' + yen(r.lo)) : ('¥' + yen(r.lo) + '〜¥' + yen(r.hi));
    /* 🔴「お届け先1件につき」を落とさない。senkou-shipping.js の規則は
       「お届け先が複数あるときは、宛先ごとに、その宛先の都道府県ぶんをそれぞれ頂く」。
       これが無いと上限が ¥2,900 に読めるが、宛先3件なら3件分かかる
       （2026-12-10 レビュー指摘）。
       🔴「送料無料のお取り扱いはございません」とは書かない。先行販売のページは
       どこにも送料無料の案内を出していないので、打ち消す相手が画面に無い。
       書くと「他では無料なのか」と思わせるうえ、言い方も冷たく出る。
       言い回しは同じページの下の「ご案内」と一覧ページ3枚にそろえてある。 */
    return '表示価格はすべて税込 / 別途 送料 お届け先1件につき ' + amount
         + '（お届け先の都道府県によって異なります。'
         + 'ご注文手続きでご住所をご入力いただくと確定いたします）';
  }

  function yen(n) { return Number(n || 0).toLocaleString('ja-JP'); }
  function readCart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch (e) { return []; }
  }
  function writeCart(c) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch (e) {}
    paintCartBar();
  }
  function closed() { return Date.now() >= ORDER_CLOSE_AT.getTime(); }

  /* ============================================================
     🧮 残数が「分かっているか」を必ず先に見る
     ------------------------------------------------------------
     2026-12-11 田崎さん指示「とにかく、売り切れたら買えないようにしよう」。
     it.stock は senkou-items.js が **null（まだ GAS に聞けていない）** で始める。
     以前は上限(limit)で始めていたので、残数の問い合わせが失敗すると
     完売した品が「買えるカード」のまま出ていた。

     🔴 null を 0 と同じに扱わない。
        0    … 完売。「完売しました」と出す
        null … 分からない。買えないが「完売しました」とは言わない（まだ
               完売でないかもしれないため）。ボタンは「確認中」で押せない
     🔴 新しく it.stock を数として使う所を書くときは、必ず stockKnown() か
        buyState() を通す。`it.stock <= 0` だけで書くと null が完売に化ける。
     ============================================================ */
  function stockKnown(it) { return !!it && typeof it.stock === 'number'; }
  /* 1品で押せる上限。分からないときは 0（＝増やせない） */
  function stockMax(it) { return stockKnown(it) ? it.stock : 0; }
  /* 購入エリアの状態。'closed' 締切 ／ 'unknown' 残数が分からない ／
     'out' 完売 ／ 'ok' 買える */
  function buyState(it) {
    if (closed()) return 'closed';
    if (!stockKnown(it)) return 'unknown';
    if (it.stock <= 0) return 'out';
    return 'ok';
  }
  function canBuy(it) { return buyState(it) === 'ok'; }

  /* この画面で実際にお出ししている品。
     一覧は14品ぜんぶ。商品詳細はその1品と、下に出している刃ソースだけ。 */
  function relevantItems() {
    if (MODE !== 'item') return ITEMS;
    var out = [];
    var it = detailItem();
    if (it) out.push(it);
    var sa = byVid(SAUCE_VID);
    if (sa && (!it || sa.vid !== it.vid)) out.push(sa);
    return out;
  }

  /* ---------- 描画 ---------- */
  /* 商品詳細ページの URL。?src= を必ず付ける（案内先で価格が違うため。
     付け忘れると公式LINEの方に定期便向けの安い価格が出る）。 */
  function detailHref(it) {
    return 'senkou-item.html?id=' + encodeURIComponent(it.pid) + '&src=' + encodeURIComponent(SENKOU_SRC);
  }

  /* 🔗 カードの写真・商品名・内容量までを**リンク1本**で包む（2026-12-10 田崎さん指示。
        「普通の単品と同じように、カードを押したら商品ページに飛ぶ」）。
     🔴 購入エリア（＋ − ／カートに入れる／カートから外す）は、このリンクの
        **外側**（.card-body）に置く。中に入れると「カートに入れる」を押した指が
        詳細ページへ飛ぶ＝カートに入らない事故になる。
        ＝ 伝播を止める細工ではなく、DOM の位置で分けてある（止め忘れが起きない）。
     🔴 リンクは1本だけ。<a> を入れ子にしない（キーボード操作と読み上げが壊れる）。
        商品名は img の alt と同じなので、読み上げられる名前も1つになる。 */
  function cardHtml(it) {
    var off = it.was ? Math.round((1 - it.now / it.was) * 100) : 0;
    /* 🔴 残数が分からない間（'unknown'）は完売の見た目にしない。
       薄く落とすのも「完売しました」の帯も出さない＝購入ボタンだけ押せなくする。 */
    var st = buyState(it);
    var out = (st === 'out' || st === 'closed');
    return '<article class="card' + (out ? ' is-out' : '') + '" data-cat="' + it.cat + '" data-vid="' + it.vid + '">'
      + '<a class="card-link" href="' + detailHref(it) + '">'
      + '<div class="card-media">'
      +   (it.rare ? '<span class="badge-stack"><span class="badge-rare">特別販売</span><span class="badge-ultra">超希少</span></span>' : '')
      /* 🧊 温度帯のバッジ。既定は冷凍。it.temp に '' を入れた品は出さない
         （刃ソースは常温保存で、冷凍便は同梱のための便であって保存方法ではない）。 */
      +   (function () { var t = (it.temp === undefined) ? '冷凍' : it.temp;
                         return t ? '<span class="badge-temp">' + t + '</span>' : ''; })()
      +   '<img src="' + IMG + it.img + '" alt="' + it.label + '" loading="lazy">'
      +   '<span class="badge-weight">' + it.w + '</span>'
      +   (out ? '<span class="badge-out">' + (closed() ? 'ご注文を締め切りました' : '完売しました') + '</span>' : '')
      + '</div>'
      + '<div class="card-head">'
      +   '<h3>' + it.label + '</h3>'
      +   '<p class="card-spec">' + it.spec.map(function (s) { return '<span>' + s + '</span>'; }).join('') + '</p>'
      + '</div>'
      + '</a>'
      + '<div class="card-body">'
      +   '<div class="card-price">'
      +     '<span class="price-was">'
      +       (it.was
              ? '<span class="was">通常 ¥' + yen(it.was) + '</span>'
                + (off > 0 ? '<span class="off-tag">' + off + '% OFF</span>' : '')
              : '<span class="was" style="text-decoration:none">' + (it.flat ? '定価' : '特別価格') + '</span>')
      +     '</span>'
      +     '<span class="now"><span class="yen">¥</span>' + yen(it.now) + '<span class="tax">税込</span></span>'
      +     '<div class="card-actions" data-vid="' + it.vid + '">' + actionsHtml(it) + '</div>'
      +   '</div>'
      + '</div>'
      + '</article>';
  }

  /* 🔢 カードの ＋ − で動かしている「これから入れる数」。
     🔴 これはカートの中身ではない。カートの数量の正は localStorage の 'eda-cart'
        （決済ページと同じ1か所）だけで、ここは押す前の入力欄の値にすぎない。
        ＝ 二重管理にはならない。カートを書き換えたら必ずここも合わせ直す。 */
  var PENDING = {};
  function pendingQtyOf(it) {
    var v = PENDING[it.vid];
    if (typeof v !== 'number') v = cartQtyOf(it.vid) || 1;   /* 既定は1。カートにあればその数 */
    if (stockKnown(it) && v > it.stock) v = it.stock;
    if (v < 1) v = 1;
    PENDING[it.vid] = v;
    return v;
  }

  /* カードの購入エリア。
     最初から ＋ − と数量を出し、数量を決めてから「カートに入れる」を押す形。
     すでにカートに入っている品は、その数を初期値にして「◯点にする」＝置き換え。 */
  function actionsHtml(it) {
    var st = buyState(it);
    /* 🔴 残数が分からない間は押せない状態で出す。「完売」とは言わない
       （まだ完売でないかもしれない）。下の #stockNote が理由をお伝えする。 */
    if (st === 'unknown') {
      return '<button class="btn btn-add" type="button" data-vid="' + it.vid + '" disabled>'
           + '確認中</button>';
    }
    if (st !== 'ok') {
      return '<button class="btn btn-add" type="button" data-vid="' + it.vid + '" disabled>'
           + (st === 'closed' ? '締切' : '完売') + '</button>';
    }
    var inCart = cartQtyOf(it.vid);
    var q = pendingQtyOf(it);
    var atMax = q >= it.stock;          /* ＋ は受注上限(senkou-limits.js の正本)で止める */
    var atMin = q <= 1;                 /* − は1未満にしない */
    return '<div class="qty">'
         +   '<button class="qty-btn qty-minus" type="button" data-vid="' + it.vid + '" aria-label="1つ減らす"'
         +     (atMin ? ' disabled' : '') + '>−</button>'
         +   '<span class="qty-num">' + q + '<small>点</small></span>'
         +   '<button class="qty-btn qty-plus" type="button" data-vid="' + it.vid + '" aria-label="1つ増やす"'
         +     (atMax ? ' disabled title="これ以上お作りできません"' : '') + '>＋</button>'
         + '</div>'
         + (atMax ? '<span class="qty-max">ご用意できる数に達しました</span>' : '')
         + '<button class="btn btn-add" type="button" data-vid="' + it.vid + '">'
         +   (inCart ? 'カートの数量を' + q + '点にする' : 'カートに入れる')
         + '</button>'
         + (inCart
            ? '<span class="in-cart">カートに' + inCart + '点 入っています'
              + '<small>数量を変えて押し直すと入れ替わります</small></span>'
              + '<button class="btn-remove" type="button" data-vid="' + it.vid + '">カートから外す</button>'
            : '');
  }

  /* そのカードの購入エリアだけ描き直す（画像を読み直さないため、全体は作り直さない） */
  /* 🔴 商品詳細ページ(mode:'item')は product.html と同じ並びの購入エリアなので、
     そちらを描き直す。一覧の actionsHtml() を入れると詳細ページの
     「数量 / 追加する / ← 一覧に戻る」がカードの形に化ける。 */
  function paintCardActions(vid) {
    var it = byVid(vid);
    var box = document.querySelector('.card-actions[data-vid="' + vid + '"]');
    if (!it || !box) return;
    box.innerHTML = (MODE === 'item') ? detailBuyHtml(it) : actionsHtml(it);
  }

  function cartQtyOf(vid) {
    var hit = readCart().filter(function (c) { return c && c.variantId === vid; })[0];
    return hit ? (Number(hit.qty) || 0) : 0;
  }

  /* ---------- 商品詳細（mode:'item'） ----------
     🔴 購入エリアは一覧のカードと**同じ** actionsHtml() を出す。数量・受注上限・
        締切・カートへの入れ方が一覧と1つも変わらないようにするため、
        ここで別の購入ボタンを作らない。
     🔴 説明文は public/js/senkou-item-content.js が組む。このファイルは
        文章を持たない（正本は products-master.js / pdp-content.js と
        田崎さん確定の内臓5品の原文）。 */
  function detailItem() {
    var id = queryParam('id');
    if (!id) return null;
    var want = String(id).trim().toUpperCase();
    var hit = ITEMS.filter(function (it) { return it.pid === want; });
    return hit.length ? hit[0] : null;
  }

  function backHref() {
    return (SENKOU_SRC === 'line') ? 'senkou-line.html' : 'senkou.html';
  }
  /* 🔴 公式LINEご登録者向けのページは全文で「特別価格のご案内」と言っていて、
     「先行販売」という言葉を一度も使っていない（定期便の方だけの言い方）。
     戻る導線もそろえる。 */
  function backLabel() {
    return (SENKOU_SRC === 'line') ? '特別価格のご案内へ戻る' : '先行販売の一覧へ戻る';
  }

  /* 🔴 パンくずの区分名は backLabel() と同じ出し分けにそろえる。
     公式LINEご登録者向けのページは全文で「特別価格のご案内」と言っていて
     「先行販売」という言葉を一度も使っていないので、パンくずでも使わない。 */
  function crumbSectionLabel() {
    return (SENKOU_SRC === 'line') ? '特別価格のご案内' : '先行販売';
  }

  /* 🔴 ?src= が無い（または知らない値の）ときの画面。
     価格も「カートに入れる」も出さない。
     🔴 戻り先に senkou.html / senkou-line.html を出さない。どちらの案内の方か
        分からないので、出すと塞いだはずの穴（安いほうの価格が見える）が
        そのまま開く。通常の商品一覧（products.html）へご案内する。 */
  function detailNoSrcHtml() {
    return '<div class="detail-miss">'
      + '<p>恐れ入ります。こちらの商品ページは、お送りしたご案内のリンクから'
      + 'お開きいただくと、価格とご注文のボタンが表示されます。</p>'
      + '<p>価格はご案内をお受け取りの方にのみお知らせしているため、'
      + 'このページでは表示しておりません。お手元の公式LINEのメッセージ、'
      + 'または定期便のご案内に記載のリンクから、'
      + 'もう一度お開きいただけますでしょうか。</p>'
      /* 🔴 リンク先は products.html（全商品を並べる本体）。shop.html は
         カテゴリ2件のティザーなので「一覧」にならない。
         文言に「オンラインショップ」は使わない。サイトのナビとフッターが
         その呼び名を shop.html に当てていて、行き先とぶつかるため。 */
      + '<a href="products.html">江田畜産の商品一覧へ</a>'
      + '</div>';
  }

  function detailMissingHtml() {
    return '<div class="detail-miss">'
      + '<p>申し訳ございません。お探しの商品が見つかりませんでした。<br>'
      + '一覧からお選びいただけます。</p>'
      + '<a href="' + backHref() + '">' + esc(backLabel()) + '</a>'
      + '</div>';
  }

  function detailDescHtml(it) {
    var CC = window.EDA_SENKOU_ITEM_CONTENT;
    var c = CC ? CC.contentFor(it) : null;
    if (!c) return '';
    var h = '';

    if (c.missing) {
      /* 🔴 正本から説明文が引けなかったときは、作文で埋めない。
         商品名・内容量・価格・画像は上に出ているので、買えなくはならない。 */
      h += '<div class="detail-desc"><p>この商品の詳しいご説明は、'
        + 'ご用意できておりません。お問い合わせいただければ、お答えいたします。</p></div>';
    } else {
      h += '<div class="detail-desc">';
      (c.paragraphs || []).forEach(function (p) { h += '<p>' + esc(p) + '</p>'; });
      if (c.cutCopy) h += '<h2>どの部位ですか</h2><p>' + esc(c.cutCopy) + '</p>';
      if (c.cookNote) {
        h += '<div class="detail-cook"><b>調理</b>' + esc(c.cookNote) + '</div>';
      }
      if (c.cook && c.cook.length) {
        h += '<h2>' + esc(String(c.cookTitle || '召し上がり方').replace(/。$/, '')) + '</h2>';
        c.cook.forEach(function (s) {
          h += '<div class="detail-cook"><b>' + esc(s.t) + '</b>' + esc(s.d) + '</div>';
        });
      }
      h += '</div>';
    }

    if (c.rows && c.rows.length) {
      h += '<div class="detail-rows"><dl>';
      c.rows.forEach(function (r) {
        h += '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>';
      });
      h += '</dl></div>';
    }
    /* 原材料名・栄養成分（加工食品だけ。pdp-content.js の label がある品）。
       🔴 nutrition は ['エネルギー','266 kcal'] の**組の配列**。product.html と同じく
          2列で組む（1列に流すと「エネルギー,266 kcal」と出る）。
       🔴 source の但し書き（推定値・保存日数）を落とさない。数値だけ出して
          推定値と書かないのは避ける。 */
    if (c.label && c.label.ingredients) {
      h += '<div class="detail-rows"><dl>';
      h += '<dt>原材料名</dt><dd>' + esc(c.label.ingredients)
         + (c.label.note ? esc(c.label.note) : '') + '</dd>';
      (c.label.nutrition || []).forEach(function (r, i) {
        h += '<dt>' + (i === 0 ? '栄養成分表示' + (c.label.basis ? '<br>（' + esc(c.label.basis) + '）' : '') : '')
           + '</dt><dd>' + esc(r[0]) + '　' + esc(r[1]) + '</dd>';
      });
      h += '</dl>';
      if (c.label.source) h += '<p class="detail-src">' + esc(c.label.source) + '</p>';
      h += '</div>';
    }
    if (c.how && c.how.length) {
      h += '<div class="detail-feat"><h2>どう育てたか</h2><ul>';
      c.how.forEach(function (s) {
        h += '<li><b>' + esc(s.t) + '</b>　' + esc(s.d) + '</li>';
      });
      h += '</ul></div>';
    }
    return h;
  }

  /* ============================================================
     商品詳細の見た目 — 通常の単品ページ(product.html)と同じ組み立て
     ------------------------------------------------------------
     2026-12-10 田崎さん指示「単品ページで言う、ここに飛ばしたい」。
     product.html の構成をそのまま写してある（独自に作り直していない）。写した順:
       パンくず → 2段組（左に大きい写真／右に情報）→ 英字の小見出し
       → 商品名（明朝・大きく）→ 内容量 → 価格（大きく）→ 税込と送料の但し書き
       → 説明文 → 数量（− 1 ＋）→「追加する」（緑）→「← 一覧に戻る」（白）
       → 「YAIBA — 一緒に」の刃ソース
     写した元: product.html 837〜1000行（組み立て）／113〜435行（見た目）。

     🔴 先行販売に合わせて変えたところ:
       ・価格は先行の特別価格。通常価格がある品は取り消し線。SENKOU-14（刃ソース）は
         flat:true なので「定価」と出し、値引き表示をしない
       ・送料の但し書きは priceNoteText() が senkou-shipping.js から作る。
         product.html の「¥1,100（北海道・沖縄は ¥2,200）」は**写さない**（嘘になる）
       ・「ただいま品切れ中 — ご予約を承ります」「次回最短お届け日」は**出さない**。
         先行は受注上限と締切で管理していて、予約の仕組みが別
       ・戻り先は先行の一覧（backHref() / backLabel() は触っていない）
       ・サムネイル列（.pdp-gallery-thumbs）は出さない。先行の14品は写真が1枚ずつで、
         空の列が残るだけになる
       ・バリアント選択（.pdp-variant-section）は出さない。先行は1品1内容量
     🔴 「残り◯個」「等級(A5/A4/BMS)」は出さない。健康効果と結びつける書き方もしない
     🔴 購入エリアは一覧のカードと**同じ** .card-actions[data-vid] で包む。
        クリックの受け皿（#cards の委譲）と paintCardActions() が一覧と同じものに
        なるので、数量・受注上限・締切の効き方が一覧と1つも変わらない。
     ============================================================ */

  /* 🧴 刃ソースのアドオン。先行にも出す（2026-12-10 コードで確認して決めた）。
     根拠:
       ・先行カタログ(senkou-items.js)に SENKOU-14 として刃ソースが実在し、
         受注上限(senkou-limits.js)にも載っている＝先行として売る品である
       ・ご注文手続き(checkout.html の dedupeSauceWithSenkou)が「先行の刃ソースが
         入っていたら通常(P091)のアドオン側を外す」ようになっている＝先行側から
         足すのが正しい入れ方として実装されている
     🔴 足すのは **SENKOU-14（先行の定価 ¥3,240）**。通常の P091 を足さない。
        案内先(src)で金額は変わらない品だが、カート行の印(senkouSrc)をそろえるため
        必ず先行カタログから足す。
     🔴 自分自身（SENKOU-14）のページには出さない。
     🔴 SENKOU-02（生ロースト・刃ソース80ml 同梱）は product.html が P049/P050 で
        しているのと同じく、見出しと説明を「もう1本追加」に差し替えて出す。 */
  var SAUCE_VID = 'SENKOU-YAIBA-SAUCE';

  function sauceAddonHtml(it) {
    if (!it || it.vid === SAUCE_VID) return '';
    var sa = byVid(SAUCE_VID);
    if (!sa) return '';
    var sst = buyState(sa);
    if (sst === 'closed' || sst === 'out') return '';  /* 締切後・完売なら出さない */
    /* 🔴 残数が分からないときは**箱は出す**（中のボタンは押せない「確認中」）。
       ここで '' を返すと paintSauceAddon() が箱ごと外してしまい、
       「確認し直す」で残数が取れても刃ソースの案内が戻ってこない。 */
    var withSauce = (it.pid === 'SENKOU-02');          /* すでに同梱されている品 */
    var inCart = cartQtyOf(SAUCE_VID);
    var head = withSauce
      ? '刃ソースをもう1本追加する（＋¥' + yen(sa.now) + '税込）'
      : '無添加 刃ソースもつける（＋¥' + yen(sa.now) + '税込）';
    var desc = withSauce
      ? 'この商品には刃ソース80mlが1本ついています。もう1本ご一緒にいかがでしょうか。'
        + '化学調味料・保存料 不使用。同じ便で同梱してお届けします。'
      : 'YAIBA JAPANESE EXPERIENCE SAUCE 1本 80ml。化学調味料・保存料 不使用。'
        + '同じ便で同梱してお届けします。';
    /* 🔴 ボタンは product.html（2258〜2262行）と同じ**トグル**にする。
       入っていたら「追加済み／外す」で、押せばその場で外せる。
       押すたびに1本ずつ積むだけにすると、二度押しで ¥3,240 が余分に乗り、
       カートを開かないと戻せない（2026-12-10 レビュー指摘）。
       色も product.html と同じで、入っているときは白地＋緑文字に反転する。 */
    return '<div class="spdp-sauce" id="spdpSauce">'
      + '<div class="spdp-sauce-eyebrow">YAIBA — 一緒に</div>'
      + '<div class="spdp-sauce-head">' + esc(head) + '</div>'
      + '<div class="spdp-sauce-desc">' + esc(desc) + '</div>'
      + '<button type="button" class="spdp-sauce-btn' + (inCart ? ' is-on' : '') + '"'
      +   (sst === 'unknown' ? ' disabled' : '') + '>'
      +   (sst === 'unknown' ? '確認中' : (inCart ? '追加済み／外す' : '追加する'))
      + '</button>'
      /* 刃ソースの詳しい説明は先行の詳細ページへ。?src= を必ず引き継ぐ */
      + '<a class="spdp-sauce-more" href="senkou-item.html?id=SENKOU-14&amp;src='
      +   encodeURIComponent(SENKOU_SRC) + '">刃ソースとは（商品の詳細）→</a>'
      + '</div>';
  }

  function paintSauceAddon() {
    var box = document.getElementById('spdpSauce');
    if (!box) return;
    var it = detailItem();
    var html = sauceAddonHtml(it);
    if (!html) { box.parentNode.removeChild(box); return; }
    /* 中身だけ差し替える（外側の箱は残す＝再描画で位置が飛ばない） */
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    box.innerHTML = tmp.firstChild.innerHTML;
  }

  /* 購入エリア（数量 ＋ CTA）。product.html の .pdp-qty-section / .pdp-cta-section
     と同じ並び。クラス名（.qty / .qty-btn / .btn-add / .btn-remove）は一覧と同じに
     しておく＝委譲ハンドラも paintCardActions() もそのまま効く。 */
  function detailBuyHtml(it) {
    var st = buyState(it);
    /* 🔴 残数が分からない間は押せない状態で出す。「完売しました」とは言わない。 */
    if (st === 'unknown') {
      return '<div class="spdp-cta-section">'
        + '<button class="spdp-cta-primary btn-add" type="button" data-vid="' + it.vid + '" disabled>'
        +   '確認中'
        + '</button>'
        + '<a class="spdp-cta-back" href="' + backHref() + '">← ' + esc(backLabel()) + '</a>'
        + '</div>';
    }
    if (st !== 'ok') {
      return '<div class="spdp-cta-section">'
        + '<button class="spdp-cta-primary btn-add" type="button" data-vid="' + it.vid + '" disabled>'
        +   (st === 'closed' ? 'ご注文を締め切りました' : '完売しました')
        + '</button>'
        + '<a class="spdp-cta-back" href="' + backHref() + '">← ' + esc(backLabel()) + '</a>'
        + '</div>';
    }
    var inCart = cartQtyOf(it.vid);
    var q = pendingQtyOf(it);
    var atMax = q >= it.stock;         /* ＋ は受注上限(senkou-limits.js の正本)で止める */
    var atMin = q <= 1;                /* − は1未満にしない */
    return '<div class="spdp-qty-section">'
      +   '<span class="spdp-qty-label">数量</span>'
      +   '<div class="qty spdp-qty">'
      +     '<button class="qty-btn qty-minus" type="button" data-vid="' + it.vid + '" aria-label="1つ減らす"'
      +       (atMin ? ' disabled' : '') + '>−</button>'
      +     '<span class="qty-num">' + q + '</span>'
      +     '<button class="qty-btn qty-plus" type="button" data-vid="' + it.vid + '" aria-label="1つ増やす"'
      +       (atMax ? ' disabled' : '') + '>＋</button>'
      +   '</div>'
      /* 🔴 ＋ が止まった理由は見える文字で出す（title はスマホで出ない。
         PR #498 のカートと同じ扱い・同じ文言）。数量そのものは出さない。 */
      +   (atMax ? '<span class="qty-max">ご用意できる数に達しました</span>' : '')
      + '</div>'
      + '<div class="spdp-cta-section">'
      +   '<button class="spdp-cta-primary btn-add" type="button" data-vid="' + it.vid + '">'
      +     (inCart ? 'カートの数量を' + q + '点にする' : '追加する')
      +   '</button>'
      +   (inCart
          ? '<p class="spdp-incart">カートに' + inCart + '点 入っています'
            + '<small>数量を変えて押し直すと入れ替わります</small></p>'
            + '<button class="spdp-cta-remove btn-remove" type="button" data-vid="' + it.vid + '">カートから外す</button>'
          : '')
      +   '<a class="spdp-cta-back" href="' + backHref() + '">← ' + esc(backLabel()) + '</a>'
      + '</div>';
  }

  /* パンくず（product.html 839〜847行と同じ並び）。
     Home / 先行販売（または特別価格のご案内）/ 区分 / 商品名 */
  function crumbHtml(it, cat) {
    var h = '<nav class="spdp-crumb" aria-label="パンくず">'
      + '<a href="index.html">Home</a>'
      + '<span class="spdp-crumb-sep">/</span>'
      + '<a href="' + backHref() + '">' + esc(crumbSectionLabel()) + '</a>';
    if (cat) {
      h += '<span class="spdp-crumb-sep">/</span><span>' + esc(cat) + '</span>';
    }
    h += '<span class="spdp-crumb-sep">/</span><span>' + esc(it.label) + '</span>'
      + '</nav>';
    return h;
  }

  function detailHtml(it) {
    var off = it.was ? Math.round((1 - it.now / it.was) * 100) : 0;
    /* 🔴 残数が分からない間（'unknown'）は完売の見た目にしない。 */
    var st = buyState(it);
    var out = (st === 'out' || st === 'closed');
    var CC = window.EDA_SENKOU_ITEM_CONTENT;
    var c = CC ? CC.contentFor(it) : null;
    var en = (c && c.en) || '';
    var cat = (c && c.categoryLabel) || '';

    return crumbHtml(it, cat)
      + '<div class="spdp-grid' + (out ? ' is-out' : '') + '">'

      /* ===== 左：大きい商品画像 ===== */
      + '<section class="spdp-gallery" aria-label="商品画像">'
      +   '<div class="spdp-gallery-main">'
      +     (it.rare ? '<span class="badge-stack"><span class="badge-rare">特別販売</span><span class="badge-ultra">超希少</span></span>' : '')
      +     (function () { var t = (it.temp === undefined) ? '冷凍' : it.temp;
                           return t ? '<span class="badge-temp">' + t + '</span>' : ''; })()
      +     '<img src="' + IMG + it.img + '" alt="' + esc(it.label) + '">'
      +     '<span class="badge-weight">' + esc(it.w) + '</span>'
      +     (out ? '<span class="badge-out">' + (closed() ? 'ご注文を締め切りました' : '完売しました') + '</span>' : '')
      +   '</div>'
      + '</section>'

      /* ===== 右：情報 ===== */
      + '<section class="spdp-info">'
      +   (en ? '<div class="spdp-cat">' + esc(en) + '</div>' : '')
      +   '<h1 class="spdp-title">' + esc(it.label) + '</h1>'
      +   '<div class="spdp-variant">' + it.spec.map(function (x) { return esc(x); }).join('／') + '</div>'
      /* 通常価格がある品は取り消し線で上に出す。無い品は「特別価格」、
         flat:true（刃ソース）は「定価」＝値引き表示をしない */
      +   '<p class="spdp-was">'
      +     (it.was
            ? '<span class="was">通常 ¥' + yen(it.was) + '</span>'
              + (off > 0 ? '<span class="off-tag">' + off + '% OFF</span>' : '')
            : '<span class="flat">' + (it.flat ? '定価' : '特別価格') + '</span>')
      +   '</p>'
      +   '<div class="spdp-price">¥' + yen(it.now) + '<span class="tax">税込</span></div>'
      +   '<p class="spdp-price-note">' + esc(priceNoteText()) + '</p>'
      +   detailDescHtml(it)
      /* 🔴 購入エリアは一覧と同じ .card-actions[data-vid]。paintCardActions() が
         ここだけを描き直す＝写真を読み直さない。 */
      +   '<div class="card-actions spdp-buy" data-vid="' + it.vid + '">'
      +     detailBuyHtml(it)
      +   '</div>'
      +   sauceAddonHtml(it)
      + '</section>'
      + '</div>';
  }

  function render() {
    var host = document.getElementById('cards');
    if (!host) return;
    if (MODE === 'item') {
      var back = document.getElementById('detailBack');
      /* 🔴 ?src= が無いときは、価格もカートのボタンも出さない。
         「一覧へ戻る」も消す（HTML の控えの href が senkou.html のままなので、
         残すとそのまま安いほうの一覧へ行ける）。 */
      if (!SRC_GIVEN) {
        host.innerHTML = detailNoSrcHtml();
        var backBox = back && back.parentNode;
        if (backBox) backBox.style.display = 'none';
        /* 🔴 下の「ご案内」も隠す。価格を1つも出していない画面に
           「価格はすべて税込です」「この案内をお受け取りの方限り」だけが
           残ると、言っていることが二重になり、意味も通らない。 */
        var note = document.querySelector('main .note');
        if (note) note.style.display = 'none';
        return;
      }
      var it = detailItem();
      host.innerHTML = it ? detailHtml(it) : detailMissingHtml();
      if (back) { back.setAttribute('href', backHref()); back.textContent = '← ' + backLabel(); }
      if (it) document.title = it.label + '｜江田和牛 特別価格のご案内';
      return;
    }
    host.innerHTML = ITEMS.map(cardHtml).join('');
    applyFilter(currentCat);
  }

  /* ---------- カート ---------- */
  function byVid(vid) {
    return ITEMS.filter(function (it) { return it.vid === vid; })[0];
  }

  /* ＋ − はカートを触らない。これから入れる数だけを動かす。
     🔴 2026-12-11：**増やすときだけ**残数を聞き直す（減らす・外すは聞かない）。
        聞けなかったら増やさない＝買わせない側に倒す。 */
  function changePending(it, delta) {
    if (!canBuy(it)) return;
    if (delta <= 0) { bumpPending(it, delta); return; }
    ensureFresh(it, function (ok) {
      /* 取れなかったときは画面がその品を「確認中」に描き直している。
         ここで数だけ増やすと、押せないボタンの上の数字が動いて食い違う。 */
      if (!ok) return;
      if (!canBuy(it)) { paintCardActions(it.vid); return; }
      bumpPending(it, delta);
    });
  }
  function bumpPending(it, delta) {
    var q = pendingQtyOf(it) + delta;
    if (q > it.stock) q = it.stock;
    if (q < 1) q = 1;
    PENDING[it.vid] = q;
    paintCardActions(it.vid);
  }

  /* 「カートに入れる」で、決めた数量ぶんをカートに入れる。
     すでに入っている品は押した数量に置き換える（足し算にしない＝画面の数と一致する）。
     🔴 カート行の形は checkout.html が読む形のまま変えない
        （title / displayTitle / maxQty / variant / variantBase / senkou）。 */
  function setCartQty(it, q, btn) {
    if (!canBuy(it)) return;
    q = Number(q) || 0;
    /* 外す（0点）は残数を聞かない。減らす方向で止める理由が無い。 */
    if (q <= 0) { writeCartQty(it, 0, btn); return; }
    /* 🔴 2026-12-11：カートに入れる直前にもう一度残数を聞く。
       ・残0 … 入れずに「完売しました」とお伝えする
       ・残がご希望数より少ない … その数まで下げて「数量を調整いたしました」
       ・聞けなかった … 入れない（買わせない側に倒す） */
    ensureFresh(it, function (ok) {
      if (!ok) return;                      /* その品は「確認中」に描き直されている */
      var st = buyState(it);
      if (st !== 'ok') {
        paintCardActions(it.vid);
        if (it.vid === SAUCE_VID) paintSauceAddon();
        /* 🔴 数は出さない。語尾は1項目ごとに付ける。 */
        if (st === 'out') showStockNote(it.label + 'は完売しました。');
        return;
      }
      var want = q;
      if (want > it.stock) {
        want = it.stock;
        showStockNote('ご用意できる数に達したため、' + it.label + 'は数量を調整いたしました。');
      }
      writeCartQty(it, want, btn);
    });
  }

  /* カートの1品を指定の数にする（残数の確認は呼ぶ側で済ませてある）。 */
  function writeCartQty(it, q, btn) {
    q = Number(q) || 0;
    if (stockKnown(it) && q > it.stock) q = it.stock;
    if (q < 0) q = 0;

    var cart = readCart();
    var idx = -1;
    for (var i = 0; i < cart.length; i++) { if (cart[i] && cart[i].variantId === it.vid) { idx = i; break; } }
    var before = (idx >= 0) ? (Number(cart[idx].qty) || 0) : 0;

    if (q <= 0) {
      if (idx >= 0) cart.splice(idx, 1);
    } else if (idx >= 0) {
      cart[idx].qty = q;
      /* 🔴 2026-12-11 修正：**いま開いているページの値を正とする**。
         vid は2枚のご案内で同じなので、ここが qty だけを書き換えていた間、
         先に入れたほうの金額と印がそのまま残っていた。
           ・画面のカードは ¥3,200、カートとご注文手続きは ¥3,000
           ・公式LINEの方のカートに 'teikibin' の印が残り、ご注文手続きに
             「年末の定期便に同梱」が出る（同梱できない注文が通る）
         表示と請求を必ず一致させるため、価格と印は毎回入れ直す。 */
      cart[idx].price = it.now;
      cart[idx].senkouSrc = SENKOU_SRC;
      /* 🔴 variant / variantBase は触らない。ご注文手続きが variant の末尾に
         「／お届け: …」を書き足しており、素の値で上書きするとお届け方法の印字が消える。
         title（先行｜… 内部名）も2枚で同じなので触らない。 */
      /* 受注上限は毎回入れ直す（残数が減ったときのため）。
         🔴 分からないときは書き換えない（0 を入れると決済ページの ＋ が
            何も押せなくなり、理由も出ない）。 */
      if (stockKnown(it)) cart[idx].maxQty = it.stock;
    } else {
      cart.push({
        variantId: it.vid, productId: it.pid,
        title: it.name,                 /* ← 先行｜… 内部名。突合キー（決済・在庫・締切の照合用） */
        displayTitle: it.label,         /* ← お客様に見せる名前。checkout.html がこちらを表示する */
        maxQty: stockMax(it),           /* ← 受注上限。checkout.html の ＋ ボタンもここで止まる */
        variant: it.variant,
        variantBase: it.variant,        /* お届け方法を後から付け直すための素の値 */
        price: it.now, qty: q, img: IMG + it.img, stripePriceId: '',
        senkou: true,
        /* 🟩 出所の印。ご注文手続きの3択で「年末の定期便に同梱」を出すかの判定に使う
           （'line' は公式LINE版＝定期便の方だけの選択肢なので出さない）。 */
        senkouSrc: SENKOU_SRC
      });
    }
    writeCart(cart);
    syncSenkouKeys();
    PENDING[it.vid] = (q > 0) ? q : 1;  /* 外したら入力欄は1に戻す */

    if (q > before) {
      try {
        if (window.edaAnalytics) {
          window.edaAnalytics.addToCart(it.pid, it.now, { source: 'senkou', variant: it.variant });
        }
      } catch (e) {}
    }
    /* 押した感触が残るよう一瞬だけ文言を出してから描き直す */
    if (btn && q > 0) {
      btn.textContent = 'カートに入れました ✓';
      setTimeout(function () { paintCardActions(it.vid); }, 900);
    } else {
      paintCardActions(it.vid);
    }
    if (it.vid === SAUCE_VID) paintSauceAddon();
  }

  /* 🔴 カートから先行品が1点も無くなったら、お届け方法の控えも消す。
     ご注文手続きで選ばれた 'eda-senkou-delivery' と 'eda-deliv-date'（12/30 など）が残ると、
     checkout.html は先行品の有無に関係なくその日付を入れるので、
     あとで買う通常の注文のお届け希望日まで 12/30 で埋まってしまう。 */
  function syncSenkouKeys() {
    var hasSenkou = readCart().some(function (c) { return c && c.senkou && (c.qty || 0) > 0; });
    if (hasSenkou) return;
    try {
      /* 🔴 'eda-deliv-date' はこのページ専用のキーではない。
         shop.html / products.html のカート内「お届け希望日」も同じキーに書く。
         無条件に消すと、ショップで選んだお届け希望日が無言で消える。
         このページが書いた値（同梱の 12/30 か、控えに残っている指定日）と
         一致するときだけ消す。控え自体は無条件に消してよい。 */
      var mine = '';
      try {
        var sk = JSON.parse(localStorage.getItem(DELIV_KEY) || 'null');
        if (sk) mine = (sk.method === 'teikibin') ? TEIKIBIN_DATE : (sk.date || '');
      } catch (e2) {}
      var cur = localStorage.getItem('eda-deliv-date');
      if (cur && mine && cur === mine) localStorage.removeItem('eda-deliv-date');
      localStorage.removeItem(DELIV_KEY);
    } catch (e) {}
  }

  function paintCartBar() {
    var cart = readCart();
    var n = cart.reduce(function (a, c) { return a + (c.qty || 0); }, 0);
    var sum = cart.reduce(function (a, c) { return a + (c.price || 0) * (c.qty || 0); }, 0);
    document.getElementById('cartCount').textContent = n + '点';
    document.getElementById('cartTotal').textContent = '¥' + yen(sum);
    document.getElementById('cartTotalPanel').textContent = '¥' + yen(sum);
    document.getElementById('cartbar').classList.toggle('on', n > 0);
    document.body.classList.toggle('has-cart', n > 0);
    paintCartPanel(cart);
    if (n <= 0) openCart(false);        /* 空になったらパネルも閉じる */
  }

  /* 🛒 カートの中身。'eda-cart' を読んで描くだけ（別の持ち方はしない）。
     このページ以外（shop.html など）で入れた品も同じキーに入るので、
     先行品かどうかに関係なく全部出す。 */
  function esc(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  /* 🔢 カートの1行で ＋ を止める数。
     ・先行品 … 受注上限（senkou-limits.js が正本。GAS に聞いた残数で上書きされる）
     ・それ以外（shop.html などで入れた通常の品）… その行の maxQty。
       🔴 maxQty が無い行は**上限なし**にする。根拠: 本番ECのカート
          （products.html 11505行 `items[idx].qty++`）も上限を持たず、在庫の歯止めは
          GAS の validateStockBeforeCheckout が決済の直前に掛ける。ここで勝手な数を
          当てると、本当は買える通常商品が買えなくなる（＝売り損ね）。
          先行品は products シートに未登録で GAS の在庫検査が効かないので、
          そちらだけは必ず上限を持たせてある。 */
  function cartLineMax(c) {
    var it = byVid(c && c.variantId);
    /* 🔴 先行品で残数が分からないときは 0（＝増やせない）。
       「分からない」を上限なしに読み替えない。 */
    if (it) return stockMax(it);
    var m = Number(c && c.maxQty);
    return (isFinite(m) && m > 0) ? m : Infinity;
  }

  function paintCartPanel(cart) {
    var list = document.getElementById('cartList');
    if (!list) return;
    cart = cart || readCart();
    list.innerHTML = cart.filter(function (c) { return c && (c.qty || 0) > 0; }).map(function (c) {
      var name = c.displayTitle || c.title || '';
      var q = Number(c.qty) || 0;
      var price = Number(c.price) || 0;
      var max = cartLineMax(c);
      var atMax = (q >= max);
      /* 🔴 先行品で残数が分からないときは ＋ を押せなくする。ただし
         「ご用意できる数に達しました」とは書かない（達したのではなく、
         確認できていないため）。理由は #stockNote の一行でお伝えする。 */
      var it0 = byVid(c && c.variantId);
      var unknown = !!(c.senkou && !stockKnown(it0));
      /* 🔴 先行品は締切後に数を増やせない（増やしても注文できない）。
         通常の品は先行の締切と関係ないので止めない。 */
      var frozen = !!(c.senkou && closed());
      return '<li class="cartrow">'
        + (c.img ? '<img class="cartrow-img" src="' + esc(c.img) + '" alt="" loading="lazy">' : '')
        + '<div class="cartrow-main">'
        +   '<div class="cartrow-n">' + esc(name) + '</div>'
        /* 🔴「◯点 × ¥◯」にしない。すぐ下の数量欄にも点数が出るので、1行に
           「1点」と「2点」が並んでお客様が読み違える（2026-12-10 レビュー指摘）。
           単位あたりの金額だと分かる言い方にし、税込であることもここに書く
           （パネルが画面を覆うので、ページ下部の「価格はすべて税込です」が
           同時に見えない）。 */
        +   '<div class="cartrow-q">1点あたり ¥' + yen(price) + '（税込）</div>'
        /* 🛒 2026-12-10 田崎さん指示。並びは −／数量／＋／外す。
           🔴 外すは「外す」の文字のまま。本番ECのカート(products.html 11427行)は
              ✕ 1文字だが、このパネルは右上に「閉じる ×」があるので、同じ記号に
              2つの意味を持たせることになる（田崎さんが迷った原因そのもの）。 */
        +   '<div class="cartrow-ctl">'
        +     '<button type="button" class="cartrow-step cartrow-minus" data-cq="' + esc(c.variantId) + '"'
        +       ' aria-label="1つ減らす"' + ((q <= 1 || frozen) ? ' disabled' : '') + '>−</button>'
        +     '<span class="cartrow-num">' + q + '<small>点</small></span>'
        +     '<button type="button" class="cartrow-step cartrow-plus" data-cq="' + esc(c.variantId) + '"'
        +       ' aria-label="1つ増やす"' + ((atMax || frozen || unknown) ? ' disabled' : '') + '>＋</button>'
        +     '<button type="button" class="cartrow-x" data-rm="' + esc(c.variantId) + '">外す</button>'
        +   '</div>'
        /* 🔴 ＋ が止まった理由は**見える文字**で出す。title は無効化したボタンでは
           出ないブラウザがあり、スマホでは出ない。先行販売の入口は公式LINE＝ほぼ
           スマホなので、title だけだと「押しても何も起きない」になる
           （件3でお客様が迷ったのと同じ形を作ってしまう。2026-12-10 レビュー指摘）。
           🔴 文言はカードの .qty-max（actionsHtml）と同じにそろえる。
              数量そのものは出さない（「残り◯個」は出さない方針）。 */
        +   (atMax && !frozen && !unknown ? '<p class="cartrow-max">ご用意できる数に達しました</p>' : '')
        + '</div>'
        + '<div class="cartrow-p">¥' + yen(price * q) + '</div>'
        + '</li>';
    }).join('');
  }

  /* 🛒 カートの中で数量を変える（2026-12-10 田崎さん指示
     「マイナス・プラスボタンをつけて商品の数を決められるようにしてほしい」）。
     🔴 書くのは localStorage の 'eda-cart' だけ。カードの ＋ − と同じ1か所なので、
        合計・点数・カードの「カートに◯点 入っています」が必ずそろう。
     🔴 1未満にはしない。0 にするのは「外す」。
     🔴 ＋ は cartLineMax() で止める＝カードの ＋ と同じ受注上限。 */
  function changeCartLine(vid, delta) {
    /* 🔴 2026-12-11：先行品を**増やすときだけ**残数を聞き直す。
       聞けなければ増やさない。通常の品（shop.html などで入れた品）は
       senkou_remaining が見ていないので、ここでは止めない。 */
    if (delta > 0) {
      var itc = byVid(vid);
      if (itc) {
        if (!canBuy(itc)) return;
        ensureFresh(itc, function (ok) {
          if (!ok) return;
          if (!canBuy(itc)) { paintCartBar(); return; }
          applyCartLine(vid, delta);
        });
        return;
      }
    }
    applyCartLine(vid, delta);
  }

  function applyCartLine(vid, delta) {
    var cart = readCart();
    var idx = -1;
    for (var i = 0; i < cart.length; i++) {
      /* 🔴 文字にそろえて比べる。先行品の variantId は 'SENKOU-…' の文字だが、
         shop.html / products.html が入れた通常の品は**数値**（data-variants の id）。
         data-cq から来る値は必ず文字なので、=== で比べると通常の品に当たらず、
         ＋ − を押しても何も起きない（2026-12-10 実機で確認）。 */
      if (cart[i] && String(cart[i].variantId) === String(vid)) { idx = i; break; }
    }
    if (idx < 0) return;
    var row = cart[idx];
    if (row.senkou && closed()) return;              /* 締切後の先行品は動かさない */
    var max = cartLineMax(row);
    var q = (Number(row.qty) || 0) + delta;
    if (q < 1) return;                               /* 0 にしたいときは「外す」 */
    /* 🔴 減らすときは上限で丸めない。残数が分からない先行品は上限が 0 なので、
       丸めると「−」が何も起きないボタンになり、「外す」以外に減らせなくなる。
       数が多すぎる行は applyRemaining() が残数まで下げるので、ここで丸めなくてよい。 */
    if (delta > 0 && q > max) q = max;
    /* 🔴 上限で丸めた**後**にもう一度 1未満を弾く。max が 0（完売）のとき、
       ここが無いと qty:0 のまま書き込んでしまい、0点の行が 'eda-cart' に残って
       決済ページに 0点の商品が渡る。syncRemaining() は 0点の先行品行を捨てて
       いるので、挙動も食い違う（2026-12-10 レビュー指摘）。 */
    if (q < 1) return;
    if (q === (Number(row.qty) || 0)) return;
    row.qty = q;
    /* 受注上限は入れ直す（残数が減ったとき用）。
       🔴 分からないとき（max が 0）は書き換えない。0 を残すと決済ページの
          ＋ が理由も出ないまま押せなくなる。 */
    if (isFinite(max) && max > 0) row.maxQty = max;
    writeCart(cart);                                 /* → paintCartBar → パネルと帯を描き直す */
    /* カードの ＋ − の初期値と「カートに◯点 入っています」もそろえる */
    var it = byVid(vid);
    if (it) { PENDING[vid] = q; paintCardActions(vid); }
    /* 刃ソースのアドオンのボタン（「追加する」／「追加済み／外す」）もそろえる */
    if (String(vid) === SAUCE_VID) paintSauceAddon();
  }

  function openCart(on) {
    var bar = document.getElementById('cartbar');
    var panel = document.getElementById('cartPanel');
    var tgl = document.getElementById('cartToggle');
    if (!bar || !panel || !tgl) return;
    panel.hidden = !on;
    bar.classList.toggle('is-open', !!on);
    tgl.setAttribute('aria-expanded', on ? 'true' : 'false');
    /* 🔴 2026-12-10 田崎さん指示。本番ECのカート(PR #487)に合わせて
       「カートを見る」→「選んだ商品を見る」。HTML の控えと同じ文言にそろえる。 */
    var lab = document.getElementById('cartSeeLabel');
    if (lab) lab.textContent = on ? '閉じる' : '選んだ商品を見る';
  }

  /* パネルの「外す」。先行品でも通常の品でも同じように1行消すだけ。
     🔴 書くのは 'eda-cart' のみ。消したあとカードの表示も合わせ直す。 */
  function removeLine(vid) {
    /* 🔴 ここも文字にそろえて比べる。通常の品の variantId は数値なので、
       === のままだと「外す」を押しても消えなかった（main からの持ち越し。
       2026-12-10 実機で確認して直した）。 */
    var cart = readCart().filter(function (c) {
      return !c || String(c.variantId) !== String(vid);
    });
    writeCart(cart);
    syncSenkouKeys();
    var it = byVid(vid);
    if (it) { PENDING[it.vid] = 1; paintCardActions(it.vid); }
    if (String(vid) === SAUCE_VID) paintSauceAddon();
  }

  /* 🟩 カートに入っている先行品の行を「いま開いているページ」の値にそろえる。
     ------------------------------------------------------------
     2026-12-11 修正。それまでは「印(senkouSrc)が無い古い行にだけ印を打つ」
     だけだったので、2枚のご案内を続けて開いた方のカートに、
       ・先に入れたほうの金額（画面のカードと違う金額で請求される）
       ・先に入れたほうの印（公式LINEの方に「年末の定期便に同梱」が出る）
     が残り続けていた。vid が2枚で同じため、行が1本しか立たないのが原因。

     方針（田崎さん指示 2026-12-11）：**この画面に出ている金額と案内先を正とする**。
     ・price     … このページのカードに出ている金額に入れ直す
     ・senkouSrc … このページの案内先に入れ直す（= 救済。品を押し直さなくても直る）
     🔴 触るのは「このページのカタログに在る先行品の行」だけ。
        ショップ(shop.html / products.html)で入れた通常の品には指一本触れない。
     🔴 title（先行｜… 内部名）・variant は触らない。前者は決済・在庫・締切・受注枠の
        突合キー、後者はご注文手続きがお届け方法を書き足す先。
     戻り値 … 金額が変わった品の一覧（黙って値段を変えないよう画面でお伝えする）。 */
  function resyncSenkouRows() {
    var bumped = [];
    try {
      var cart = readCart();
      var changed = false;
      cart.forEach(function (c) {
        if (!c) return;
        var it = byVid(c.variantId);
        if (!it) return;                       /* このカタログに無い品 ＝ 通常商品。触らない */
        if (!c.senkou && String(c.title || '').indexOf(PREFIX) !== 0) return;
        if (Number(c.price) !== Number(it.now)) {
          bumped.push({ label: it.label, from: Number(c.price) || 0, to: it.now });
          c.price = it.now;
          changed = true;
        }
        if (String(c.senkouSrc || '') !== SENKOU_SRC) { c.senkouSrc = SENKOU_SRC; changed = true; }
      });
      if (changed) localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch (e) {}
    return bumped;
  }

  /* 💬 金額をそろえたことのお知らせ。黙って請求額が変わる形にはしない。
     🔴 #stockNote は残数のご案内で上書きされるので、専用の枠を作って出す
        （3枚のHTMLに手を入れずに済むよう、ここで作って差し込む）。
     🔴 **変更前の金額は出さない**（2026-12-11 レビュー指摘）。出すと、
        公式LINEの方の画面に定期便価格が「元の値段」として載ってしまう。
        このページには「本案内の価格は、この案内をお受け取りの方限りでございます」
        と書いてあり、もう一方のご案内の金額を見せるのは筋が通らない。
        値上がりに見えてお問い合わせを呼ぶ原因にもなる。
     🔴 金額には必ず「税込」を付ける（この枠だけ単体で読まれるため）。 */
  function showPriceSyncNote(bumped) {
    if (!bumped || !bumped.length) return;
    var box = document.getElementById('priceSyncNote');
    if (!box) {
      box = document.createElement('div');
      box.id = 'priceSyncNote';
      box.setAttribute('role', 'status');
      box.style.cssText = 'margin:0 0 14px;padding:14px 16px;background:#FFF8E8;'
        + 'border:1px solid rgba(206,160,9,.55);border-radius:10px;'
        + 'font-size:13px;line-height:1.8;color:#6B4E12';
      var anchor = document.getElementById('stockNote');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor);
      else {
        var main = document.querySelector('main');
        if (!main) return;
        main.insertBefore(box, main.firstChild);
      }
    }
    box.innerHTML = 'カートにお入れいただいていたお品のお値段を、この画面のご案内の金額に更新いたしました。<br>'
      + bumped.map(function (b) {
          return '・' + esc(b.label) + '　<strong>¥' + yen(b.to) + '</strong>（税込）';
        }).join('<br>')
      + '<br>ご注文手続きの画面も、この金額でお進みいただけます。';
  }

  /* ---------- お届け方法 ----------
     🔴 2026-12-10、3択は **ご注文手続きページ（checkout.html）** に移した。
        このページでは選ばせない＝「ご注文手続きへ」はそのまま進む。
        選ばれた内容を注文データに残す2つの経路（明細の variant 末尾と
        localStorage 'eda-senkou-delivery'）は checkout.html 側が書く。
     🔴 だから、このページに残っていた控えは起動時に捨てる。移設前に選ばれた値が
        端末に残っていると、お客様がご注文手続きで選び直していないのに
        12/30 などが入ってしまう。 */
  function clearSenkouDeliveryChoice() {
    try {
      var prevSk = null;
      try { prevSk = JSON.parse(localStorage.getItem(DELIV_KEY) || 'null'); } catch (e2) {}
      if (!prevSk) { localStorage.removeItem(DELIV_KEY); return; }
      /* 🔴 ご注文手続きで選ばれた新しい形（v:2 以上）には触らない。
         消すと、品を足そうとこのページへ戻っただけでお届け方法が無言で未選択に戻り、
         控え(eda-checkout-form)に残った 12月30日 だけがお届け希望日に出たままになる。
         捨てるのは移設前の古い控え（v が無いもの）だけ。 */
      if (Number(prevSk.v) >= 2) return;
      /* 🔴 'eda-deliv-date' はこのページ専用のキーではない（shop.html / products.html の
         カート内「お届け希望日」も同じキーに書く）。無条件に消すと、お客様が
         ショップで選んだお届け希望日が無言で消える。
         **先行販売の控えが書いた値と一致するときだけ**消す。 */
      var mine = (prevSk.method === 'teikibin') ? TEIKIBIN_DATE : (prevSk.date || '');
      var cur = localStorage.getItem('eda-deliv-date');
      if (cur && mine && cur === mine) localStorage.removeItem('eda-deliv-date');
      localStorage.removeItem(DELIV_KEY);
    } catch (e) {}
  }

  /* ---------- 絞り込み ---------- */
  var currentCat = 'all';
  function applyFilter(c) {
    currentCat = c;
    var list = document.querySelectorAll('#cards .card');
    var shown = [];
    for (var i = 0; i < list.length; i++) {
      var on = (c === 'all' || list[i].dataset.cat === c);
      list[i].style.display = on ? '' : 'none';
      list[i].classList.remove('center-last');
      if (on) shown.push(list[i]);
    }
    /* 3列（900px以上）で最後の1枚だけが余るときは中央に寄せる。
       :nth-child() は display:none のカードも数えてしまうので JS で付ける。
       2列（スマホ）では CSS のメディアクエリ外なので効かない。 */
    if (shown.length > 1 && shown.length % 3 === 1) {
      shown[shown.length - 1].classList.add('center-last');
    }
  }

  /* ============================================================
     🧮 残数を GAS に聞く（?action=senkou_remaining）
     ------------------------------------------------------------
     2026-12-11 田崎さん指示「とにかく、売り切れたら買えないようにしよう」。

     🔴 取れなかったときに**上限のまま通さない**。以前は fetch の catch で
        「取れなければ上限のまま」と黙って通していたため、完売した品が
        買えるカードのまま出ていた。
        いまは「分からない」に戻して購入ボタンを押せなくする。
        ＝通信が一瞬こけると買えなくなるが、それは承知の上で選んだ側。
     🔴 自動で聞き直すのは **3秒後と8秒後の2回だけ**。
        それでも取れなければ、#stockNote の一行と「確認し直す」でお客様に委ねる。
     🔴 カートを直すのは残数が**取れたときだけ**。分からないのに
        勝手に数を減らさない。
     ============================================================ */
  var REM_FRESH_MS = 5000;        /* これ以内に取れていれば聞き直さない（連打対策） */
  var remOkAt = 0;                /* 最後に取れた時刻 */
  var remInflight = null;         /* 進行中の問い合わせ。重ねて叩かない */
  var remRetryTimers = [];
  var remRetryArmed = false;      /* 自動の聞き直しを仕掛けたか（叩き続けないため） */
  var REM_RETRY_MS = [3000, 8000];

  function clearRemRetries() {
    remRetryTimers.forEach(function (t) { clearTimeout(t); });
    remRetryTimers = [];
    remRetryArmed = false;
  }
  /* 取れなかったときの自動の聞き直し。3秒後と8秒後に1回ずつ、**それだけ**。
     🔴 すでに仕掛けてあるときは何もしない。失敗のたびに仕掛け直すと、
        取れないあいだ GAS を延々と叩き続けることになる。
        これ以上はお客様が「確認し直す」を押したときだけ。 */
  function armRemRetries() {
    if (remRetryArmed) return;
    remRetryArmed = true;
    REM_RETRY_MS.forEach(function (ms) {
      remRetryTimers.push(setTimeout(function () { fetchRemaining(); }, ms));
    });
  }

  /* ---- #stockNote（画面にもともとある1行。新しい見た目は作らない） ---- */
  var RETRY_BTN_ID = 'stockRetry';
  function showStockNote(text) {
    var note = document.getElementById('stockNote');
    if (!note) return;
    note.textContent = text;
    note.classList.add('on');
  }
  function clearStockNote() {
    var note = document.getElementById('stockNote');
    if (!note) return;
    note.textContent = '';
    note.classList.remove('on');
  }
  /* 残数が確認できないときの一行＋「確認し直す」。文言は田崎さん決裁のまま。 */
  function showUnknownNote() {
    var note = document.getElementById('stockNote');
    if (!note) return;
    note.innerHTML = '<span class="stock-note-t">'
      + 'ただいまご用意できる数を確認できておりません。'
      + '恐れ入りますが、少し時間をおいて画面を開き直してください。'
      + '</span>'
      + '<button type="button" class="stock-note-btn" id="' + RETRY_BTN_ID + '">確認し直す</button>';
    note.classList.add('on');
  }

  /* 取れた残数を当てる。
     🔴 先にカートを残数まで直してから描く（順序は変えない）。
        逆にすると、カードの数量だけ古い数のまま残り、カートバーと決済ページは
        減った数になる＝注文に入らない数量をお客様の画面に出してしまう。 */
  function applyRemaining(remaining) {
    var changed = false;
    ITEMS.forEach(function (it) {
      var left = remaining[it.name];
      /* 🔴 その品のキーが無い／数で返ってこないときは「分からない」。
         上限で埋めない（埋めると完売品が買える）。 */
      var v = (typeof left === 'number' && isFinite(left)) ? Math.max(0, Math.floor(left)) : null;
      if (it.stock !== v) { it.stock = v; changed = true; }
    });
    /* 🔴 「確認できておりません」は、**この画面にお出ししている品**が
       取れていないときだけ出す。14品ぜんぶで数えると、商品詳細ページで
       出してもいない品が1つ不明なだけで、買えるボタンの真下に
       「確認できておりません」が出て、文と画面が食い違う。 */
    var unknownLeft = relevantItems().filter(function (it) { return !stockKnown(it); }).length;

    /* カードの ＋ − の数も残数まで下げる（上限を超えた数で押せないように） */
    ITEMS.forEach(function (it) {
      if (!stockKnown(it)) return;
      if (typeof PENDING[it.vid] === 'number' && PENDING[it.vid] > it.stock) {
        PENDING[it.vid] = Math.max(1, it.stock);
      }
    });

    var reduced = [];
    var cart = readCart().map(function (c) {
      if (!c || !c.senkou) return c;
      var it = byVid(c.variantId);
      /* 🔴 残数が分からない品はカートを触らない（勝手に減らさない）。 */
      if (it && stockKnown(it)) {
        c.maxQty = it.stock;
        if ((c.qty || 0) > it.stock) {
          /* 🔴 数は出さない。何が減ったか／完売かだけ伝える。
             🔴 語尾は1項目ごとに付ける。「◯◯／△△は完売」と書くと、
                前半の ◯◯ まで完売に読めてしまう。 */
          reduced.push(it.label + (it.stock > 0 ? 'は数量を調整' : 'は完売'));
          c.qty = it.stock;
        }
      }
      return c;
    }).filter(function (c) { return !c.senkou || (c.qty || 0) > 0; });
    writeCart(cart);
    syncSenkouKeys();
    /* 🔴 カートを下げたときは残数が前回と同じでも描き直す。描かないと
       カードの「カートに◯点 入っています」が古い数のまま残る。 */
    if (changed || reduced.length) render();   /* カートを直したあとに描く＝画面と注文がそろう */
    paintSauceAddon();

    /* お伝えする一行。確認できていない品が残っているほうを優先して出す
       （買えない理由が先に伝わるべきなので）。 */
    if (unknownLeft) {
      showUnknownNote();
    } else if (reduced.length) {
      showStockNote('ご用意できる数に達したため、カートの内容を調整いたしました（'
        + reduced.join('／') + '）。');
    } else {
      clearStockNote();
    }
    return unknownLeft === 0;
  }

  /* 残数が分からない状態に戻す。カートは触らない。 */
  function forgetRemaining() {
    var changed = false;
    ITEMS.forEach(function (it) {
      if (it.stock !== null) { it.stock = null; changed = true; }
    });
    if (changed) render();
    paintSauceAddon();
    showUnknownNote();
  }

  /* 問い合わせ本体。返りは「残数が使える状態になったか」。 */
  function fetchRemaining() {
    if (remInflight) return remInflight;
    remInflight = fetch(REMAINING_URL, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        /* ok:false ／ remaining 無し は「取れなかった」と同じ扱い */
        if (!res || res.ok !== true || !res.remaining) throw new Error('senkou_remaining');
        var allKnown = applyRemaining(res.remaining);
        /* 🔴 使い回してよいのは**全部そろって取れたとき**だけ。
           一部でも取れていないのに「取れた」ことにすると、同じボタンが
           1回目は空振り・5秒以内の2回目は通る、という挙動になる。 */
        if (allKnown) { remOkAt = Date.now(); clearRemRetries(); }
        else armRemRetries();
        return allKnown;
      })
      .catch(function () {
        forgetRemaining();
        armRemRetries();
        return false;
      })
      .then(function (ok) { remInflight = null; return ok; });
    return remInflight;
  }

  /* 直前に取れていれば使い回す（連打で何度も叩かないため）。
     🔴 通れるかどうかは**その品が取れているか**で決める。14品まとめての
        成否で決めると、取れている品のカードが買える見た目のまま押しても
        何も起きない（無言の空振り）になる。 */
  function ensureFresh(it, onReady) {
    if (stockKnown(it) && remOkAt && (Date.now() - remOkAt) < REM_FRESH_MS) { onReady(true); return; }
    fetchRemaining().then(function () { onReady(stockKnown(it)); });
  }

  /* ---------- 起動 ---------- */
  function init() {
    /* 🔴 先行品がカートに1点も無い状態で開いたときも、前回の控えを片付けておく
       （決済ページで最後の1点を外した／注文を終えた後に戻ってきた場合）。 */
    syncSenkouKeys();
    /* 🔴 お届け方法はご注文手続きページで選んでいただく（2026-12-10 移設）。
       移設前にこのページで選ばれた控えが端末に残っていたら、ここで捨てる。 */
    clearSenkouDeliveryChoice();
    /* 🔴 ?src= が無いときはカートの行に触らない。どちらの案内の方か分からないまま
       'teikibin' の印を押すと、ご注文手続きの3択に「年末の定期便に同梱」が
       出てしまう（公式LINEの方には出さない選択肢）。金額も同じ理由で触らない。 */
    var priceBumped = SRC_GIVEN ? resyncSenkouRows() : [];
    paintDates();
    render();
    paintCartBar();
    /* 🔴 render() の後に出す（一覧を描くと main の中身が入れ替わるため）。 */
    showPriceSyncNote(priceBumped);
    /* 残数を聞くのは価格と購入ボタンを出す画面だけ。
       🔴 聞けるまで購入ボタンは「確認中」で押せない（senkou-items.js が
          it.stock を null で始めている）。上限のまま買える状態にはしない。 */
    if (SRC_GIVEN) fetchRemaining();

    /* 🔴「確認し直す」。#stockNote の中にしか出ないので、ここで受ける。
       押したら自動の聞き直しの枠も仕掛け直せるように、先に片付ける。 */
    var noteBox = document.getElementById('stockNote');
    if (noteBox) noteBox.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#' + RETRY_BTN_ID) : null;
      if (!b || b.disabled) return;
      b.disabled = true;
      b.textContent = '確認しています…';
      clearRemRetries();
      fetchRemaining();
    });

    /* 🔴 以下は「その要素があるページだけ」で結ぶ。商品詳細ページには絞り込みが
       無いので、無条件に結ぶと null で落ちてカートまで動かなくなる。
       一覧ページでは全部そろっているので、挙動は今までと同じ。 */
    var filters = document.getElementById('filters');
    if (filters) filters.addEventListener('click', function (e) {
      var b = e.target.closest('.fbtn');
      if (!b) return;
      var all = document.querySelectorAll('.fbtn');
      for (var i = 0; i < all.length; i++) all[i].classList.toggle('is-on', all[i] === b);
      applyFilter(b.dataset.cat);
    });

    var cards = document.getElementById('cards');
    if (cards) cards.addEventListener('click', function (e) {
      /* 🧴 刃ソースのアドオン。足すのは先行の SENKOU-14（定価 ¥3,240）。
         🔴 トグル。入っていたら外す／入っていなければ1本入れる
            （product.html 2258〜2262行と同じ）。
         🔴 押すたびに1本ずつ積む作りに戻さないこと。二度押しで ¥3,240 が
            余分に乗り、カートを開かないと戻せなくなる（2026-12-10 レビュー指摘）。 */
      var sbtn = e.target.closest('.spdp-sauce-btn');
      if (sbtn && !sbtn.disabled) {
        var sa = byVid(SAUCE_VID);
        if (sa && canBuy(sa)) {
          /* 入っていたら外す／入っていなければ1本入れる（product.html と同じ） */
          setCartQty(sa, cartQtyOf(SAUCE_VID) > 0 ? 0 : 1, null);
          paintSauceAddon();
        }
        return;
      }
      var add = e.target.closest('.btn-add');
      if (add && !add.disabled) {
        var it0 = byVid(add.dataset.vid);
        if (it0) setCartQty(it0, pendingQtyOf(it0), add);
        return;
      }
      var rm = e.target.closest('.btn-remove');
      if (rm) {
        var it2 = byVid(rm.dataset.vid);
        if (it2) setCartQty(it2, 0, null);
        return;
      }
      var step = e.target.closest('.qty-btn');
      if (step && !step.disabled) {
        var it1 = byVid(step.dataset.vid);
        if (it1) changePending(it1, step.classList.contains('qty-plus') ? 1 : -1);
      }
    });

    /* カートバーを押すと中身が開く／もう一度押すと閉じる */
    var tgl = document.getElementById('cartToggle');
    if (tgl) tgl.addEventListener('click', function () {
      var panel = document.getElementById('cartPanel');
      if (panel) openCart(panel.hidden);
    });
    var cclose = document.getElementById('cartClose');
    if (cclose) cclose.addEventListener('click', function () { openCart(false); });
    var clist = document.getElementById('cartList');
    if (clist) clist.addEventListener('click', function (e) {
      /* 🔴 ＋ − を先に見る。「外す」と同じ行の中にあるので、当たり順で取り違えない */
      var step = e.target.closest('.cartrow-step');
      if (step && !step.disabled) {
        changeCartLine(step.getAttribute('data-cq'), step.classList.contains('cartrow-plus') ? 1 : -1);
        return;
      }
      var x = e.target.closest('.cartrow-x');
      if (x) removeLine(x.getAttribute('data-rm'));
    });

    var toCo = document.getElementById('toCheckout');
    if (toCo) toCo.addEventListener('click', function (e) {
      e.preventDefault();
      if (closed()) { alert('ご注文の受付は' + dateLabel(CLOSE_YMD) + 'で終了いたしました。'); return; }
      /* 🔴 お届け方法はご注文手続きページで選んでいただく（2026-12-10 移設）。
         ここでは何も栓をしない＝そのまま進む。ギフトかどうかで画面の組み立てが
         変わる ?mode=gift も、あちらで選ばれた時点で付け直される。 */
      location.href = 'checkout.html';
    });

    try {
      if (window.edaAnalytics && SRC_GIVEN) {
        /* 詳細ページは見ていただいた1品だけ。一覧は今までどおり14品ぶん。
           🔴 ?src= が無い画面は価格を出していないので、閲覧も記録しない
              （記録すると案内先の分からない価格が数字に混ざる）。 */
        var seen = (MODE === 'item') ? [detailItem()].filter(Boolean) : ITEMS;
        seen.forEach(function (it) {
          window.edaAnalytics.viewItem(it.pid, it.now, { title: it.name, variant: it.variant });
        });
      }
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 40); });
  } else {
    setTimeout(init, 40);
  }
})();
