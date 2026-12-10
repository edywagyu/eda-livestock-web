/* ============================================================
   🎁 ログイン中のお客様に「今回のご購入で◯◯が付きます」を右上に出す
   ------------------------------------------------------------
   2026-08-27 たろ指示。

   出す条件:
     ・マイページにログイン済み（localStorage の eda-mypage-session がある）
     ・付く特典が1つ以上ある、または「あと¥◯◯で付く」状態
   条件は checkout.html と同じ gift-rules.js を見る＝案内と実物がズレない。

   🔴 金額の判定はカート(eda-cart)の小計。checkout の「自宅ぶん小計」とは
      ギフト分の扱いが違うので、ギフトだけの注文では実際には付かない。
      そのため文面は必ず「〜が付きます」ではなく条件つきの言い方にする。

   このファイルは2つ描く:
     ① 右上の案内   … ログイン中の人だけ。決済画面には出さない
     ② カートの1行 … ログイン不要。「あと¥◯◯で切り落とし」。既存の
                      「あと¥◯◯で送料無料」の真下と、決済画面のサマリー末尾
   ============================================================ */
(function () {
  'use strict';

  var SESSION_KEY = 'eda-mypage-session';
  var CART_KEY    = 'eda-cart';

  function readJSON(k, fallback) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }

  function cartSubtotal() {
    var cart = readJSON(CART_KEY, []);
    if (!Array.isArray(cart)) return 0;
    return cart.reduce(function (s, it) {
      return s + (Number(it && it.price) || 0) * (Number(it && it.qty) || 1);
    }, 0);
  }

  function customerName(session) {
    var c = (session && session.cache && session.cache.customer) || null;
    var n = (c && (c.name || c.customer_name)) || '';
    n = String(n).trim();
    if (n) return n;
    var mail = String((session && session.email) || '').trim();
    return mail ? mail.split('@')[0] : '';
  }

  function stageOf(session) {
    var orders = (session && session.cache && session.cache.orders) || [];
    if (!window.EdaRewardCount || !Array.isArray(orders)) return 0;
    return window.EdaRewardCount.countOrders(orders) + 1;   /* 次の注文が何回目か */
  }

  function yen(n) { return '¥' + Number(n || 0).toLocaleString('ja-JP'); }

  function build() {
    var R = window.EDA_GIFT_RULES;
    if (!R) return null;
    var session = readJSON(SESSION_KEY, null);
    if (!session) return null;                       /* 未ログインには出さない */

    var name = customerName(session);
    if (!name) return null;

    var sub  = cartSubtotal();
    var rows = [];
    var head = '';          /* 見出しの「◯回目ご注文特典として」。購入回数特典があるときだけ入る */

    /* ① 購入回数特典
       🔗 連携者限定のときは、連携していない人に「付いてきます」と見せない
          （決済画面の currentReward と同じ条件にする＝案内と実物がズレない）。 */
    var r = R.REWARD_BY_STAGE[stageOf(session)];
    if (r && R.REWARD_LINE_ONLY && !(session && session.line_uid)) r = null;
    if (r) {
      /* 🔴 2026-12-10 田崎さん指示。右上の案内では「初回ご注文特典／在庫が無い場合は…」の
         添え書きを出さない（render が sub を描かなくなった）。品名の1行だけでよい。
         品切れ時の但し書きは、カートの1行(rewardState)と決済画面に残っている。 */
      var SUB_NOTE = '在庫が無い場合は、同じくらいの品をお入れします';
      /* 🔴 2026-12-10 田崎さん指示。見出しを「今回のご注文時に」から
         「◯回目ご注文特典として」に変える。◯回目の呼び名は gift-rules.js の
         label（初回ご注文特典／2回目ご注文特典…）をそのまま使う＝2か所で数えない。 */
      head = r.label + 'として';
      /* 金額条件が 0（＝条件なし）のときは「あと¥◯で付きます」を出さない。
         「あと¥0で付きます」になってしまうため。 */
      rows.push((R.REWARD_MIN_SUBTOTAL <= 0 || sub >= R.REWARD_MIN_SUBTOTAL)
        ? { on: true,  text: r.title + (r.qty > 1 ? ' ×' + r.qty : '') + ' が付いてきます‼︎', sub: r.label + '／' + SUB_NOTE }
        : { on: false, text: 'あと ' + yen(R.REWARD_MIN_SUBTOTAL - sub) + ' で ' + r.title + ' が付いてきます', sub: r.label });
    }

    /* ② キャンペーン特典（期間内だけ）。2026-10-11 から複数品になりうるので
       品名は campaignText() が組む1行を使う＝ここで名前を組み直さない。 */
    var C = R.CAMPAIGN, now = new Date();
    if (C && now >= R.at(C.from) && now <= R.at(C.until)) {
      var cText = R.campaignText();
      rows.push(sub >= C.minSubtotal
        ? { on: true,  text: cText + ' が付いてきます‼︎', sub: C.label }
        : { on: false, text: 'あと ' + yen(C.minSubtotal - sub) + ' で ' + cText + ' が付いてきます', sub: C.label });
    }

    if (!rows.length) return null;
    /* 購入回数特典が無く、キャンペーン特典だけのときは「◯回目」と言えないので元の言い方 */
    return { name: name, head: head || '今回のご注文時に', rows: rows };
  }

  /* ------------------------------------------------------------
     🔴 2026-12-10 田崎さん指示。右上の浮かぶ案内はやめて、
     画面下の固定カートバー（「カート ◯点｜選んだ商品を見る」）の中に、
     その行の下へ足す。バーは2段になり、その分だけ背が高くなる。

     置き先はページによって2種類ある。どちらも無いページには出さない。
       ・shop.html        … #simpleStickyCart（白いバー）
       ・products.html 他 … #stickyCartBar  （緑のバー）
     ------------------------------------------------------------ */
  var GIFT_BAR_IDS = ['simpleStickyCart', 'stickyCartBar'];

  function stickyBar() {
    for (var i = 0; i < GIFT_BAR_IDS.length; i++) {
      var el = document.getElementById(GIFT_BAR_IDS[i]);
      /* バーが出ていない＝カートが空。そこに書いても見えないので何もしない */
      if (el && !el.hidden && getComputedStyle(el).display !== 'none') return el;
    }
    return null;
  }

  function render(data) {
    /* 以前の右上のポップが残っていたら消す */
    var old = document.getElementById('edaGiftNotice');
    if (old) old.remove();

    var bar = stickyBar();
    if (!bar) { document.body.classList.remove('has-gift-line'); return; }

    var el = bar.querySelector('.egn-sticky');
    if (!data) {
      if (el) el.remove();
      document.body.classList.remove('has-gift-line');
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.className = 'egn-sticky';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      bar.appendChild(el);
    } else if (bar.lastElementChild !== el) {
      bar.appendChild(el);   /* バーが描き直されて順番が崩れたら末尾へ戻す */
    }

    var lines = data.rows.map(function (r) {
      /* 🔴 絵文字を別の列にすると、折り返した2行目がその分だけ狭くなる。
         カートバーは横幅が無いので、文の頭に入れて行幅を使い切る。 */
      return '<li class="egn-row' + (r.on ? ' is-on' : '') + '">'
           + '<b>' + (r.on ? '🎁 ' : '＋ ') + esc(r.text) + '</b></li>';
    }).join('');
    /* 🔴 中身が同じときは書き直さない。クリックのたびに refresh が走るので、
       毎回 innerHTML を入れ替えると案内が点滅して見える。 */
    var _html =
      '<p class="egn-head">' + esc(data.name) + ' 様｜' + esc(data.head) + '</p>'
      + '<ul class="egn-list">' + lines + '</ul>';
    if (el.innerHTML !== _html) el.innerHTML = _html;
    document.body.classList.add('has-gift-line');
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ------------------------------------------------------------
     カートの「あと¥◯◯で切り落としプレゼント」— こちらはログイン不要。
     右上の案内はログイン中の人にしか出ないので、配信で来た初見のお客様には
     こちらだけが見える（2026-08-27 たろ指示）。
     ------------------------------------------------------------ */
  function campaignState() {
    var R = window.EDA_GIFT_RULES, C = R && R.CAMPAIGN;
    if (!C) return null;
    var now = new Date();
    if (now < R.at(C.from) || now > R.at(C.until)) return null;   /* 期間外は何も出さない */
    var sub = cartSubtotal();
    if (sub <= 0) return null;                                    /* 空カートには出さない */
    var cText = R.campaignText();
    return sub >= C.minSubtotal
      ? { on: true,  html: '🎁 <strong>' + esc(cText) + '</strong> をお付けします' }
      : { on: false, html: 'あと<strong>' + esc(yen(C.minSubtotal - sub)) + '</strong>で ' + esc(cText) + ' をプレゼント' };
  }

  /* ------------------------------------------------------------
     🎁 購入回数特典（初回／2回目…）のカート1行。
     2026-12-10 田崎さん指示。これまで右上のポップにしか出していなかったが、
     カートの中身を見た時点で「今回は◯◯の特典がつきます」と分かるようにする。

     🔴 条件は checkout.html の currentReward とまったく同じものを見る
        （ログイン済み＋REWARD_LINE_ONLY なら公式LINE連携済み＋段階に品がある）。
        ここだけ緩めると「付きます」と言ってから付かない注文が出る。
     🔴 ログインしていない人には出さない。誰の何回目か分からないため。
     ------------------------------------------------------------ */
  function rewardState() {
    var R = window.EDA_GIFT_RULES;
    if (!R) return null;
    var session = readJSON(SESSION_KEY, null);
    if (!session) return null;
    var r = R.REWARD_BY_STAGE[stageOf(session)];
    if (!r) return null;
    if (R.REWARD_LINE_ONLY && !session.line_uid) return null;

    var sub = cartSubtotal();
    if (sub <= 0) return null;                                /* 空カートには出さない */

    var name = r.title + ' ' + r.variant + (r.qty > 1 ? '×' + r.qty : '');
    if (R.REWARD_MIN_SUBTOTAL > 0 && sub < R.REWARD_MIN_SUBTOTAL) {
      return { on: false, html: 'あと<strong>' + esc(yen(R.REWARD_MIN_SUBTOTAL - sub)) + '</strong>で '
                               + esc(name) + ' の特典がつきます' };
    }
    /* 品切れのときは同じくらいの品をお入れする運用（2026-09-08 田崎さん指示）。
       在庫はここでは持っていないので、必ず一言添える。 */
    return { on: true, html: '🎁 今回は <strong>' + esc(name) + '</strong> の特典がつきます'
                             + '<br><small>' + esc(r.label) + '／在庫が無い場合は、同じくらいの品をお入れします</small>' };
  }

  /* 既存の「あと¥◯◯で送料無料」の真下と、決済画面のサマリー末尾に足す。
     各ページのカート描画関数には触らない（描き直されても次の refresh で戻る）。

     🔴 決済画面（#summaryRows）はキャンペーン特典の1行だけ。購入回数特典は
        サマリーに ¥0 の商品行としてもう出ているので、足すと二重になる。 */
  function renderCartProgress() {
    var camp = campaignState();
    var rew  = rewardState();

    /* カートドロワー側: 購入回数特典 → キャンペーン特典 の順で並べる */
    [].slice.call(document.querySelectorAll('.cart-shipping-note')).forEach(function (a) {
      syncLines(a, [rew, camp].filter(Boolean), false);
    });

    var sum = document.getElementById('summaryRows');
    if (sum) syncLines(sum, camp ? [camp] : [], true);
  }

  /* anchor の直後（サマリーは中）に .egn-cart-line を states の数だけ置き直す。 */
  function syncLines(anchor, states, inside) {
    var host = anchor.__egnHost;
    if (host && !host.isConnected) host = null;
    if (!states.length) {
      if (host) host.remove();
      anchor.__egnHost = null;
      return;
    }
    if (!host) {
      host = document.createElement('div');
      host.className = 'egn-cart-lines';
      if (inside) anchor.appendChild(host); else anchor.insertAdjacentElement('afterend', host);
      anchor.__egnHost = host;
    } else if (!inside && anchor.nextElementSibling !== host) {
      anchor.insertAdjacentElement('afterend', host);   /* カート再描画で順番が崩れたら戻す */
    }

    while (host.children.length > states.length) host.removeChild(host.lastElementChild);
    states.forEach(function (st, i) {
      var line = host.children[i];
      if (!line) {
        line = document.createElement('div');
        line.className = 'egn-cart-line';
        host.appendChild(line);
      }
      line.classList.toggle('is-on', !!st.on);
      if (line.innerHTML !== st.html) line.innerHTML = st.html;
    });
  }

  /* ------------------------------------------------------------
     🎁 キャンペーン特典の帯 — 店頭(shop/products)とPDPの「買う前に分かる」告知。
     文面は gift-rules.js の CAMPAIGN から組む＝特典を差し替えるときHTMLを触らない。
     期間外は host ごと hidden にする＝終わったあとの撤去作業は不要。
     ------------------------------------------------------------ */
  function deadlineText(d) {
    var w = ['日', '月', '火', '水', '木', '金', '土'][d.getDay()];
    var hh = ('0' + d.getHours()).slice(-2), mm = ('0' + d.getMinutes()).slice(-2);
    return (d.getMonth() + 1) + '/' + d.getDate() + '（' + w + '）' + hh + ':' + mm + 'まで';
  }

  function renderCampaignBars() {
    var slots = [].slice.call(document.querySelectorAll('[data-gift-campaign]'));
    if (!slots.length) return;
    var R = window.EDA_GIFT_RULES, C = R && R.CAMPAIGN;
    var now = new Date();
    var live = !!(C && now >= R.at(C.from) && now <= R.at(C.until));

    /* 金額条件なし(0)のときは「あと¥◯」ではなく「ご注文の方全員に」と言い切る。 */
    var cond = (C && C.minSubtotal > 0)
      ? yen(C.minSubtotal) + '以上のご注文で'
      : 'ご注文の方全員に';
    var item = C ? R.campaignText() : '';
    var html = C ? ('<div class="gcb-inner">'
      + '<span class="gcb-badge">🎁 プレゼント</span>'
      + '<span class="gcb-copy">'
      + '<strong>' + esc(cond) + esc(item) + ' をおつけします</strong>'
      + '<small>' + esc(deadlineText(R.at(C.until)))
      + (C.minSubtotal > 0 ? '' : ' ／ 金額の条件はありません')
      + '</small></span></div>') : '';

    slots.forEach(function (slot) {
      var host = slot.closest('[data-gift-campaign-host]') || slot;
      if (!live) { host.hidden = true; slot.innerHTML = ''; return; }
      host.hidden = false;
      if (slot.innerHTML !== html) slot.innerHTML = html;
    });
  }

  function refresh() {
    /* 決済画面には出さない（サマリーに特典行がもう出ているため） */
    var onCheckout = !!document.getElementById('summaryLineItems');
    render(onCheckout ? null : build());
    renderCartProgress();
    renderCampaignBars();
  }

  /* ------------------------------------------------------------
     🔴 2026-12-10 田崎さん指摘（表示が遅れる）。
     同一タブの localStorage 変更では storage イベントが飛ばないため、
     以前は 4秒おきの見直しだけが頼りだった。カートを開いてから
     「あと¥◯で送料無料」の下の特典の行が出るまで最大4秒かかっていた。

     カートに積む経路が複数ある（カードの追加ボタン・数量の±・PDP・まとめ買い）ので、
     押された直後に取り直す。やり方は go-checkout.js と同じ型にそろえてある。
     4秒の見直しは保険として残すが、間隔は詰める。
     ------------------------------------------------------------ */
  var _soon = null;
  function refreshSoon(ms) {
    clearTimeout(_soon);
    _soon = setTimeout(refresh, ms == null ? 40 : ms);
  }

  function watchCart() {
    /* ① 何か押されたら取り直す（capture なので止められても拾える） */
    document.addEventListener('click', function () { refreshSoon(40); }, true);

    /* ② ヘッダーのカート点数バッジ。各ページが正確に描き直している */
    var badge = document.getElementById('cartBadge');
    if (badge && typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () { refreshSoon(0); })
        .observe(badge, { childList: true, characterData: true, subtree: true });
    }

    /* ③ カートの引き出しが開いた瞬間。開いた時点で中身が出ていないと遅れて見える */
    var drawer = document.getElementById('cartDrawer');
    if (drawer && typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () { refreshSoon(0); })
        .observe(drawer, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function start() {
    refresh();
    /* カートを触ったら金額が変わる＝「あと¥◯◯」を追従させる */
    window.addEventListener('storage', function (e) {
      if (!e.key || e.key === CART_KEY || e.key === SESSION_KEY) refresh();
    });
    document.addEventListener('eda:cart-changed', refresh);
    window.addEventListener('pageshow', function () { refreshSoon(0); });
    watchCart();
    setInterval(refresh, 1200);   /* 保険。上の3つが取りこぼしたときだけ効く */
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
