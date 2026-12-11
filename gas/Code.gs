/**
 * ============================================================
 * 江田畜産 オンラインショップ — GAS バックエンド（完全版）
 * ============================================================
 *
 * 全エンドポイント:
 *   GET  ?action=ping                          - ヘルスチェック
 *   GET  ?action=order_status&session_id=XXX    - Stripe Session 照会
 *   POST ?action=create_checkout               - Stripe Checkout 開始 (単品/ギフト)
 *   POST ?action=create_subscription_checkout  - Stripe Subscription 開始 (定期便)
 *   POST ?action=stripe_webhook                - Stripe Webhook 受信
 *   POST ?action=submit_order                  - 注文確定 (Stripe以外のログ用)
 *   POST ?action=submit_quiz                   - クイズ回答
 *   POST ?action=submit_survey                 - アンケート
 *   POST ?action=log_subscription_application  - 定期便申込ログ
 *   POST ?action=request_otp                   - メールOTP送信
 *   POST ?action=verify_otp                    - OTP検証 + 注文履歴取得
 *   POST ?action=skip_subscription             - 月スキップ
 *   POST ?action=cancel_subscription           - 解約申請
 *   GET  ?action=public_products               - 商品一覧
 *   GET  ?action=dashboard                     - 経営ダッシュボード集計
 *   GET  ?action=line_friends                  - LINE 友だち数 (LINE API 連携時)
 *
 * セットアップ手順:
 *   1. Apps Script プロジェクト作成 → このコード貼り付け
 *   2. プロジェクト設定 → スクリプト プロパティで以下を設定:
 *      - STRIPE_SECRET_KEY        : sk_test_... or sk_live_...
 *      - STRIPE_WEBHOOK_SECRET    : whsec_...
 *      - STRIPE_PRICE_MINI        : price_... (ミニ Stripe Price ID, ¥6,980/月 1kg)
 *      - STRIPE_PRICE_PRO         : price_... (スターター, ¥12,800/月 1.6kg, 旧プロプラン)
 *      - STRIPE_PRICE_VIP         : price_... (レギュラー, ¥24,400/月 3.2kg, 旧VIPプラン)
 *      - SPREADSHEET_ID           : Google Sheet の ID
 *      - SUCCESS_URL              : https://edywagyu.github.io/eda-livestock-web/order-complete.html
 *      - CANCEL_URL               : https://edywagyu.github.io/eda-livestock-web/checkout.html
 *      - STAFF_NOTIFICATION_EMAIL : tomoki@eda-livestock.com (新規注文通知の宛先)
 *      - LINE_CHANNEL_TOKEN      : Messaging API チャネルアクセストークン (長期)
 *      - LIFF_ID                 : 1657458587-mz1dR9e6 (LIFF アプリ ID)
 *   3. Sheets を作成、上記 SPREADSHEET_ID をコピー
 *   4. デプロイ → 新規デプロイ → 種類「ウェブアプリ」
 *      - 実行ユーザー: 自分
 *      - アクセス: 全員
 *   5. デプロイ URL をフロント側 `public/js/eda-config.js` に登録
 *   6. Stripe Dashboard → Webhook → エンドポイント追加
 *      - URL: 上記デプロイ URL?action=stripe_webhook
 *      - イベント: checkout.session.completed, customer.subscription.created,
 *                  customer.subscription.deleted, invoice.payment_succeeded
 */

/* ============================================================
   設定 + ユーティリティ
   ============================================================ */

const PROPS = PropertiesService.getScriptProperties();

function cfg(key, fallback) {
  return PROPS.getProperty(key) || fallback || '';
}

/* 社内向け「注文通知」の宛先（Tom 2026-06-08）。EC対応の田崎さん＋backoffice の両方へ送る。
   Script Property STAFF_NOTIFICATION_EMAIL に他アドレスがあれば取り込み、重複は除外して結合。
   ※ お客様への確認メールはこの関数を使わない（お客様アドレス宛・LINE連携時は送らないルールを維持）。 */
function staffNotificationRecipients() {
  var list = ['r.tasaki@eda-livestock.com', 'backoffice@eda-livestock.com'];
  var prop = cfg('STAFF_NOTIFICATION_EMAIL');
  if (prop) String(prop).split(',').forEach(function (e) {
    e = e.trim();
    if (e && list.indexOf(e) === -1) list.push(e);
  });
  return list.join(',');
}

/* 読み取り専用のシート取得（存在しなければ null・新規作成しない）。
   🔴 Code_v2_Additions.gs 側の定義が本番プロジェクトへ同期されておらず、
   survey_responses 等の overview が「getSheet is not defined」で落ちていた恒久対策（2026-06-12）。
   同名定義が複数ファイルにあっても GAS は後勝ちで動作し実装は同一＝無害。 */
function getSheet(name) {
  return ss().getSheetByName(name);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function corsHeaders() {
  // CORS は doGet/doPost の戻り値で MimeType.JSON にするだけでOK
  // GitHub Pages からの呼び出しはブラウザが許可する
}

function ss() {
  let id = cfg('SPREADSHEET_ID');
  if (!id) {
    // 初回: スプレッドシート自動作成
    const created = SpreadsheetApp.create('江田畜産_EC_オペレーション_' + new Date().toISOString().slice(0,10));
    id = created.getId();
    PROPS.setProperty('SPREADSHEET_ID', id);
    Logger.log('✅ Spreadsheet 自動作成: ' + created.getUrl());
  }
  return SpreadsheetApp.openById(id);
}

function sheet(name, headers) {
  const s = ss();
  let sh = s.getSheetByName(name);
  if (!sh) {
    sh = s.insertSheet(name);
    if (headers && headers.length) {
      sh.appendRow(headers);
      sh.setFrozenRows(1);
    }
  }
  return sh;
}

function log(action, payload, extra) {
  try {
    const sh = sheet('_logs', ['ts','action','ip','payload','extra']);
    sh.appendRow([
      new Date(),
      action,
      (extra && extra.ip) || '',
      JSON.stringify(payload || {}).slice(0, 2000),
      JSON.stringify(extra || {}).slice(0, 500)
    ]);
  } catch (e) { /* swallow */ }
}

function generateOrderNumber() {
  return 'EDA-' + Utilities.formatDate(new Date(), 'JST', 'yyyyMMdd') + '-' +
         Utilities.getUuid().slice(0, 6).toUpperCase();
}

/* ============================================================
   ルーター
   ============================================================ */

/* 🔒 staff トークン必須アクション（router で一括ガード）。
   staff_login は token 発行の入口なので除外。token は GET/POST とも e.parameter.token で受ける。 */
var STAFF_PROTECTED = {
  staff_dashboard: 1, staff_month_summary: 1, staff_sub_month_rows: 1, setup_sub_month_rows: 1, staff_inventory: 1, staff_orders: 1, staff_analytics: 1, b2_csv: 1,
  staff_subscription_addons: 1, staff_backfill_addons: 1,
  customers: 1, customers_csv: 1, customers_segment: 1, segment_stats: 1,
  orders: 1, subscriptions: 1, survey_responses: 1, quiz_responses: 1, shipments: 1,
  staff_update_stock: 1, staff_product_save: 1, staff_product_delete: 1,
  staff_gift_save: 1, staff_gift_delete: 1, staff_subscription_save: 1, staff_subscription_delete: 1,
  staff_ship: 1, staff_confirm_payment: 1, staff_invoice_link_log: 1, staff_invoice_links: 1, staff_invoice_link_delete: 1,
  line_insights_now: 1, line_insights_setup: 1, line_insights_dryrun: 1,
  diag_webhooks: 1, diag_recover_sub: 1, diag_subscriptions: 1, diag_cancel_subscription: 1,
  diag_update_webhook: 1, diag_find_session: 1, diag_dedupe_orders: 1,
  merge_dup_customers: 1
};

/* ============================================================
   ログインの証拠（合言葉）— 2026-09-10 追加
   ------------------------------------------------------------
   これまで、お客様向けの窓口は「メールアドレスさえ渡せば誰にでも」
   氏名・電話・住所・注文履歴・カード下4桁を返し、住所変更や解約まで
   受け付けていた（ログインを通らなくても叩ける＝OWASP A01 と同じ形）。
   ログイン自体は前からあり、合言葉(token)も発行していたが、
   どこにも保管しておらず、どの窓口も確認していなかった。
   → 発行した合言葉を sessions タブに保管し、窓口ごとに確認する。

   切り替えスイッチ: スクリプトプロパティ REQUIRE_CUSTOMER_TOKEN
     'off' … 何も見ない（従来どおり）
     'log' … 合言葉が無くても通すが events に記録だけ残す（既定・様子見用）
     'on'  … 合言葉が無ければ断る（本番運用）
   ★ 画面側(mypage/subscription-*)が合言葉を送るようになってから 'on' にすること。
   ============================================================ */
var AUTH_TAB = 'sessions';
var AUTH_DEFAULT_DAYS = 30;

/* 合言葉が要る窓口。ここに無いものは誰でも叩ける（商品一覧・在庫など） */
var CUSTOMER_PROTECTED = {
  customer_lookup: 1, update_profile: 1,
  skip_subscription: 1, resume_subscription: 1, cancel_subscription: 1,
  unskip_subscription: 1, customize_subscription: 1,
  change_subscription_plan: 1, change_subscription_cycle: 1
};

/* 2026-09-10: 画面側が合言葉を送るようになり、実際のログインで動作を確認できたので既定を 'on' にした。
   戻すときは、スクリプトプロパティ REQUIRE_CUSTOMER_TOKEN に 'log' か 'off' を入れる
   （プロパティが無いときだけこの既定値が使われる）。 */
function authMode_() { return String(cfg('REQUIRE_CUSTOMER_TOKEN', 'on')).trim().toLowerCase(); }

/* ログインが通ったときに1本発行して保管する */
function authIssue_(email, method, days) {
  var em = String(email || '').trim().toLowerCase();
  if (!em) return '';
  var token = Utilities.base64EncodeWebSafe(Utilities.getUuid() + Utilities.getUuid()).replace(/=+$/, '');
  try {
    var sh = sheet(AUTH_TAB, ['token', 'email', 'method', 'issued_at', 'expires_at']);
    var exp = new Date();
    exp.setDate(exp.getDate() + (Number(days) || AUTH_DEFAULT_DAYS));
    sh.appendRow([token, em, String(method || ''), new Date(), exp]);
  } catch (e) { return ''; }
  return token;
}

/* 合言葉 → その人のメールアドレス。無効・期限切れなら '' */
function authEmail_(token) {
  var t = String(token || '').trim();
  if (!t) return '';
  try {
    var sh = ss().getSheetByName(AUTH_TAB);
    if (!sh) return '';
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return '';
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iT = h.indexOf('token'), iE = h.indexOf('email'), iX = h.indexOf('expires_at');
    if (iT < 0 || iE < 0) return '';
    var now = new Date();
    for (var i = d.length - 1; i >= 1; i--) {
      if (String(d[i][iT]) !== t) continue;
      if (iX >= 0 && d[i][iX] && new Date(d[i][iX]) < now) return '';
      return String(d[i][iE] || '').trim().toLowerCase();
    }
  } catch (e) {}
  return '';
}

/* 窓口ごとの確認。通すときは null、断るときは返す中身を返す。
   通ったときは「画面から来たメールアドレス」を合言葉から引いた本人のもので上書きする
   ＝画面が誰のアドレスを送ってきても、本人の分しか触れない。 */
function authGuard_(action, params, body) {
  if (!CUSTOMER_PROTECTED[action]) return null;
  var mode = authMode_();
  if (mode === 'off') return null;
  var who = authEmail_((params && params.token) || (body && body.token));
  if (who) {
    if (params) params.email = who;
    if (body) body.email = who;
    return null;
  }
  try { log('auth_missing', { action: action, mode: mode }); } catch (e) {}
  if (mode !== 'on') return null;   /* 'log' は様子見なので通す */
  return jsonResponse({ ok: false, code: 'AUTH_REQUIRED',
    error: 'ログインが必要です。お手数ですが、もう一度ログインしてください。' });
}

/* GET order_count { email } — 特典が何回目かを数えるためだけの窓口（2026-09-10）。
   レジ画面はログイン前なので customer_lookup を使えない。個人情報は一切返さず、
   「注文番号・種別・届け先があるかどうか」だけを返す。数え方は従来どおり
   画面側の public/js/reward-count.js に任せる（2つに分けるとズレるため）。 */
function orderCountPublic(params) {
  var email = String((params && params.email) || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return jsonResponse({ ok: false, error: 'invalid email' });
  var orders = getOrdersByEmail(email) || [];
  var slim = orders.map(function (o) {
    var d = (o.destinations_json !== undefined) ? o.destinations_json : o.dest;
    var has = Array.isArray(d) ? d.length > 0 : (!!String(d || '').trim() && String(d).trim() !== '[]');
    return { num: String(o.order_number || o.num || ''), mode: String(o.mode || ''), dest: has ? [1] : [] };
  });
  return jsonResponse({ ok: true, orders: slim });
}

function doGet(e) {
  const action = (e.parameter && e.parameter.action) || 'ping';
  if (STAFF_PROTECTED[action] && !requireStaff(e)) {
    return jsonResponse({ ok:false, error: 'unauthorized' });
  }
  var _agG = authGuard_(action, e.parameter, null);
  if (_agG) return _agG;
  try {
    switch (action) {
      case 'ping':              return ping();
      case 'order_status':      return orderStatus(e.parameter.session_id);
      case 'public_products':   return publicProducts();
      case 'public_gifts':      return publicGifts();
      case 'public_subscriptions': return publicSubscriptionPlans();
      case 'public_catalog':    return publicCatalog();
      case 'repeat_shipping':   return repeatShippingCheck(e.parameter);   /* 🚚 リピート送料半額の判定（真偽と日数だけ返す・個人情報なし） */
      case 'coupon_status':     return couponStatus(e.parameter);   /* 🎟️ 初回クーポンの有効期限（真偽と日付だけ・個人情報なし） */   /* 🚚 リピート送料半額の判定（真偽と日数だけ返す・個人情報なし） */
      case 'public_popular':    return publicPopular(e.parameter);   /* 売れ行きランキング(商品名ベース・個人情報なし) */
      case 'cart_holds':        return cartHoldsPublic(e.parameter);   /* カート確保数 (gas/cart_holds.gs) */
      case 'dashboard':         return dashboardSummary(e.parameter);
      case 'line_friends':      return lineFriends();
      /* ===== 📊 LINE数値→専用スプレッド (gas/LineInsights.gs) ===== */
      case 'line_insights_now':   return lineInsightsNow();                          /* その場で最新取得(手動更新) */
      case 'line_insights_setup': return jsonResponse({ ok:true, url: setupLineInsights() }); /* 初回: 日次トリガー設置+初回書出(冪等) */
      case 'line_insights_dryrun': return jsonResponse({ ok:true, dryRun: dryRunLineInsights() }); /* 下見: 一切書き込まない。既存「友達推移」に触る前の確認用 */
      /* ===== Customer Segmentation (LINE 配信用) ===== */
      case 'customers_segment': return customersSegment(e.parameter);
      case 'customers_csv':     return customersCsv(e.parameter);
      case 'segment_stats':     return segmentStats();
      case 'customer_lookup':   return customerLookup(e.parameter);
      case 'order_count':       return orderCountPublic(e.parameter);   /* レジ画面の特典判定用・個人情報なし */
      case 'check_config':      return jsonResponse(checkConfig());
      case 'setup':             return runSetup(e.parameter);
      case 'update_properties': return jsonResponse(setupAllProperties());
      /* ===== 🔧 診断用 (read-only / 失敗オーダーの遡及修復) ===== */
      case 'diag_webhooks':     return diagWebhooks();
      case 'diag_recover_sub':  return diagRecoverSubscription(e.parameter);
      case 'diag_subscriptions': return diagSubscriptions(e.parameter);
      case 'diag_cancel_subscription': return diagCancelSubscription(e.parameter);
      case 'diag_update_webhook': return diagUpdateWebhook(e.parameter);
      case 'diag_find_session':  return diagFindSession(e.parameter);
      case 'diag_dedupe_orders': return diagDedupeOrders(e.parameter);
      /* 顧客の重複2組を1行にまとめる一回きりの処理 (Merge_Dup_Customers.js)。?dry=1 で下見・?run=1 で実行 */
      case 'merge_dup_customers': return mergeDupCustomers(e.parameter);
      case 'diag_bank_reminders': return jsonResponse(remindPendingBankTransfers(true));   /* ドライラン: 候補一覧のみ・送信なし */
      case 'setup_bank_reminder': return jsonResponse(setupBankReminderTrigger());          /* 日次10時トリガー設置(冪等) */
      case 'diag_ship_reminders': return ContentService.createTextOutput(alertUnshippedOrders(true)); /* 発送リマインドのドライラン(送信せず本文表示) */
      /* ===== STAFF ===== */
      case 'staff_login':       return staffLogin(e.parameter);
      case 'staff_dashboard':   return staffDashboard();
      case 'staff_month_summary': return staffMonthSummary(e.parameter);  /* 📅 今月の売上/注文数/仕入れ額/粗利 (gas/MonthSummary.gs) */
      /* 🔁 定期便損益タブの当月行づくり (gas/SubscriptionMonthRows.gs)。?dry=1 で下見・?month=9 で月指定 */
      case 'staff_sub_month_rows': return jsonResponse(
        buildSubscriptionMonthRows(e.parameter.month, String(e.parameter.dry || '') === '1', e.parameter.names));
      case 'setup_sub_month_rows': return jsonResponse(setupSubscriptionMonthRowsTrigger());  /* 初回1回: 毎月1日7時トリガー設置(冪等) */
      case 'staff_inventory':   return staffInventory();
      case 'staff_subscription_addons': return staffSubscriptionAddons();  /* 定期便の「今月だけ追加」一覧 */
      case 'staff_backfill_addons':     return jsonResponse(backfillSubscriptionAddons());  /* 既存行の追記＋色付け(冪等) */
      case 'staff_orders':      return staffOrders();
      case 'staff_invoice_links': return staffInvoiceLinks();   /* 発行したお支払いリンクの控え一覧 */
      case 'staff_analytics':   return staffAnalytics(e.parameter);
      case 'b2_csv':            return b2CsvExport(e.parameter);
      /* ===== 経営ダッシュボード追加アクション (Code_v2_Additions.gs に実装) ===== */
      case 'orders':            return ordersOverview(e.parameter);
      case 'subscriptions':     return subscriptionsOverview(e.parameter);
      case 'customers':         return customersOverview(e.parameter);
      case 'survey_responses':  return surveyResponsesOverview(e.parameter);
      case 'quiz_responses':    return quizResponsesOverview(e.parameter);
      case 'shipments':         return shipmentsOverview(e.parameter);
      default:                  return jsonResponse({ ok:false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    log(action + '_error', { error: err.message }, { stack: err.stack });
    return jsonResponse({ ok:false, error: err.message });
  }
}

/* GET ?action=setup&secret={SETUP_SECRET}&stripe_key={sk_live_...}
   ────────────────────────────────────────────────────────────────
   ワンショット セットアップ:
   1. setupAllProperties (Price ID 等)
   2. optionally STRIPE_SECRET_KEY もパラメータから設定 (チャットに貼らないため非推奨)
   3. initSheets (シート初期化 + スプレッドシート自動作成)
   4. spreadsheet URL を返却
*/
function runSetup(params) {
  // ワンタイム保護: 既に設定済みなら拒否（攻撃者が再上書きできないように）
  const lock = PROPS.getProperty('SETUP_LOCKED');
  if (lock === 'true') {
    return jsonResponse({ ok:false, error: 'Setup already locked. Manual access required.' });
  }
  setupAllProperties();
  if (params.stripe_key) PROPS.setProperty('STRIPE_SECRET_KEY', params.stripe_key);
  const initResult = initSheets();
  PROPS.setProperty('SETUP_LOCKED', 'true');
  const cfgResult = checkConfig();
  return jsonResponse({
    ok: true,
    message: 'セットアップ完了',
    spreadsheet_url: initResult.spreadsheet_url,
    spreadsheet_id: initResult.id,
    config: cfgResult
  });
}

function doPost(e) {
  const action = (e.parameter && e.parameter.action) || '';
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) {}

  // Stripe Webhook は raw body 必要なので別扱い
  if (action === 'stripe_webhook') {
    return handleStripeWebhook(e);
  }

  // ★ LINE Messaging API Webhook（友だち追加/メッセージ/postback）。
  //   LINE は ?action= を付けず、body に { destination, events:[...] } を送る。
  //   switch に入る前に body 形状で振り分ける（?action=line_webhook 明示にも対応）。
  if (action === 'line_webhook' || (!action && body && (body.destination || Array.isArray(body.events)))) {
    return handleLineWebhook(body);
  }

  if (STAFF_PROTECTED[action] && !requireStaff(e)) {
    return jsonResponse({ ok:false, error: 'unauthorized' });
  }

  var _agP = authGuard_(action, e.parameter, body);
  if (_agP) return _agP;

  try {
    log(action, body);
    switch (action) {
      case 'create_checkout':              return createCheckout(body);
      case 'create_bank_order':            return createBankOrder(body);
      case 'create_subscription_checkout': return createSubscriptionCheckout(body);
      case 'submit_order':                 return submitOrder(body);
      /* ===== LINE LIFF Auth ===== */
      case 'line_login':                   return lineLogin(body);
      case 'line_link_account':            return lineLinkAccount(body);
      /* 旧カート(Shopify/WIX)の定期便の方を、携帯番号かメール1つで連携する (2026-12-09) */
      case 'line_link_by_contact':         return lineLinkByContact(body);
      case 'line_register':                return lineRegister(body);
      case 'update_profile':               return updateProfile(body);
      /* ===== STAFF (POST) ===== */
      case 'staff_update_stock':           return staffUpdateStock(body);
      case 'staff_product_save':           return staffProductSave(body);
      case 'staff_product_delete':         return staffProductDelete(body);
      case 'staff_gift_save':              return staffGiftSave(body);
      case 'staff_gift_delete':            return staffGiftDelete(body);
      case 'staff_subscription_save':      return staffSubscriptionSave(body);
      case 'staff_subscription_delete':    return staffSubscriptionDelete(body);
      case 'staff_ship':                   return staffShip(body);
      case 'staff_confirm_payment':        return staffConfirmPayment(body);
      case 'staff_invoice_link_log':       return staffInvoiceLinkLog(body);   /* お支払いリンクの控えを1行残す */
      case 'staff_invoice_link_delete':    return staffInvoiceLinkDelete(body);   /* 控えを1行消す */
      case 'submit_quiz':                  return submitQuiz(body);
      case 'submit_survey':                return submitSurvey(body);
      case 'log_event':                    return logEvent(body);
      case 'log_subscription_application': return logSubscriptionApplication(body);
      case 'request_otp':                  return requestOtp(body);
      case 'verify_otp':                   return verifyOtp(body);
      case 'start_card_setup':             return startCardSetup(body);
      /* ===== お問い合わせフォーム (Code_v2_Additions.gs に実装) ===== */
      case 'submit_inquiry':               return submitInquiry(body);
      case 'skip_subscription':            return skipSubscription(body);
      case 'cancel_subscription':          return cancelSubscription(body);
      case 'change_subscription_plan':     return changeSubscriptionPlan(body);   /* 定期便のプラン変更申請 */
      case 'change_subscription_cycle':    return changeSubscriptionCycle(body);  /* 定期便のお届け頻度の変更申請 */
      case 'unskip_subscription':          return unskipSubscription(body);       /* スキップの取り消し */
      case 'resume_subscription':          return resumeSubscription(body);       /* 一時停止からの再開 */
      case 'customize_subscription':       return customizeSubscription(body);   /* 定期便の商品追加リクエスト */
      case 'client_error':                 return logClientError(body);
      default:                              return jsonResponse({ ok:false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    log(action + '_error', body, { error: err.message, stack: err.stack });
    return jsonResponse({ ok:false, error: err.message });
  }
}

/* ============================================================
   GET: ping
   ============================================================ */
function ping() {
  return jsonResponse({
    ok: true,
    version: '2026.07.26-line10-coupon-fix',
    versionNote: 'v42: LINE10クーポンのキー名不一致を根治(2026-07-26)。決済ページは couponCode(キャメル)を送るのに createCheckout は coupon_code(スネーク)を読んでおり、割引も「1人1回」ガードも一度も発火していなかった(createBankOrder は元から couponCode で正常)。normalizeCustomerCoupon_ を新設し両キーを受けて大文字化＋許可リスト照合(エダチク10 / LINK_COUPON_CODE)。LINE10 は Stripe セッション作成前に assertLinkCouponUnused_ を実行し、カード/銀行振込の両方でガード。checkoutParams.discounts に載せるのは STRIPE_DEMO_COUPON(管理者Script Property)のみに限定＝顧客入力を Stripe coupon ID として渡す経路を廃止(FIRST50 直打ち等を封じる)。値引きの実体はフロントの単価書き換えなので discounts には載せない(二重割引防止)。フロント側は checkout.html の COUPONS に LINE10 を登録＋戻るリンク誤タップの確認・shop.html のモバイル2列化/バッジ重なり/カートのサムネ切れ根治。v39: Stripe metadata 500字制限バグ根治(2026-07-13)。createCheckoutが destinations_json/deliveries_json/items_json を Stripe metadata に保存するのをやめ(v34のlean化でも9品種11点カートで destinations_json=551字となり決済不能＝2026-07-06実顧客3連続失敗)、完全版(delivery込みdestinations＋items)は pending_orders シートへ保存(recordPendingOrderに items_json 列を ensureCol 追加)→finalizeOrder が session_id で復元して orders保存・在庫減算・スタッフ通知・metadata_json に使用。items_json の .slice(0,480) 途中切断(壊れたJSONで在庫減算スキップ)も撤去で根治。旧セッション(metadataに実体あり)は従来経路のまま後方互換。定期便 createSubscriptionCheckout は1宛先5フィールド固定で500字リスク無し＝無変更。v38: 振込未入金リマインド(2026-07-04 Tom承認)。ordersの payment_method=bank & payment_status=awaiting_payment を日次10時に走査(bankReminderDaily trigger)、注文3〜14日窓・1回のみ(bank_reminder_at列で冪等)・社内/テスト除外で、LINE連携済はLINE(リマインド文+振込先Flex再送)・無ければブランドHTMLメール(sendBankReminderEmail)。?action=diag_bank_reminders=ドライラン / setup_bank_reminder=トリガー設置(冪等)。背景=ファネル実測で銀行振込の未入金離脱を検出。v37: 未発送アラート(alertUnshippedOrders)から定期便を除外(mode=subscriptionで始まる注文＝初回subscription_first/継続subscription_renewal を一律スキップ)。毎月1日発送の確定運用の定期便が「2日以上未発送」で毎朝アラートされ続けるノイズを停止(2026-06-11松本様の初回ボックスで6/13〜毎日backofficeへ誤通知)。単品(通常注文)の発送漏れアラートは従来どおり継続。2026-06-17 Tom指示。v36: 顧客向けメールをブランドHTML化(緑#0F3D2E×金#D4A93B×クリーム/写真=LINE Flexと同素材hero-0・ship-truck/送信者表示名=江田畜産｜EDA WAGYU)＋文字化け根治(plain単独だと一部経路でISO-2022-JP変換され罫線━や絵文字が化ける→htmlBody UTF-8を必ず併送・plain fallbackはJIS外文字を排除)。対象=注文確認/発送通知/振込案内(OTPは送信者名のみ)。定期便を出荷フローへ包含=b2Rows_がitems空の定期便注文にも品名「定期便ボックス(プラン)」でラベル行を生成(電話はtel→phone→注文者電話フォールバック=定期便destはphoneキー)＋alertUnshippedOrdersも定期便(宛先あり)を監視対象に(2026-06-11松本様の初回ボックスが発送リスト/B2/未発送アラート全てから構造的に漏れていた穴の修正)。getSheetをCode.gsに定義(survey_responses「getSheet is not defined」クラッシュ5件の恒久修正)。v35: ありがとうページ(order-complete.html→?action=order_status)でfinalizeOrderを実行＝Stripe webhookのGAS /exec 302失敗に依存せず新規注文・定期便初月を確実に確定。finalizeOrderはsession_id冪等(ScriptLock+既存チェック)でwebhook復活時も二重記録なし。webhook受信コード(handleStripeWebhook/processWebhookQueue)は保険で残置。v34: お届け日時をお届け先ごとに対応(b2Rows_=各destinationのaddr.delivery.date/timeを優先・無ければ注文共通delivery_dateへフォールバック)＋timeCodeを時間帯テキスト→ヤマトコード変換に拡充(従来は午前以外が空)。createCheckoutはStripe metadata 500字制限回避でdestinationsをdelivery抜きのlean保存+deliveries_json(compact)分離→finalizeOrderでdestinationsに再マージしてシート保存(銀行振込は直接保存のままinline)。フロント=決済ページのお届け日時を「お届け先カードごと」に再構成(定期便自宅=毎月1日固定・時間帯のみ/ギフト=日付指定可/単品自分用=定期便と一緒or先に送るを選択)＋ご注文サマリーの割引二重表示を修正(ミニ通常価格表示で内訳一致)＋index OGP og:title/twitter:titleを「江田畜産」に・og:url/imageを本番ドメインへ。v33: 全体コードレビュー修正(2026-06-08)。getOrdersByEmail を items_json パースに修正(マイページ/LINE/OTPで注文明細が常に空だったバグ)＋staffAnalytics日別トレンドのdayKeyをAsia/Tokyo基準に(0〜9時の取引が前日にズレる問題)。フロント側=レシピ/定期便アドオンの価格をカタログに統一・checkout削除ボタン修正・products-master版番号統一。v32: 社内向け「注文通知」(新規注文/振込待ち)の宛先を田崎(r.tasaki@)＋backoffice@ の両方に変更(staffNotificationRecipients・Tom 2026-06-08)。お客様への確認/振込案内メールは従来通りお客様アドレス宛・LINE連携済みなら送信しない(不変)。v31: 専用「EC発送」スプシ自動更新を追加。未発送注文を基本レイアウト28列で writeShippingSheet が専用スプシ(Script Property SHIPPING_SHEET_ID)へ30分ごと自動書出(「発送リスト」+「使い方」タブ)→スタッフはPCで開きCSVダウンロード→B2取込。setupShippingSheet を1回実行でスプシ作成+トリガー設置。b2CsvExportは共有ヘルパー b2Rows_ にリファクタ(出力不変)。v30: 発送伝票CSVをヤマト「基本レイアウト」標準フォーマット(公式 送り状発行データレイアウト No.1〜28順・28列)に刷新→スタッフは取込パターン=基本レイアウト(csv)を選ぶだけ(カスタム紐付け不要・列ズレ根絶)。固定値=送り状種類0発払い/クール区分1冷凍/出荷予定日=当日JST/敬称様/依頼主空欄=B2アカウント既定。配達時間帯はコード(0812等)のみ・個数列は廃止(1宛先=1ラベル)。v29: 発送処理(staffShip)でお届け予定日をordersに保存→マイページ「次回お届け予定」に反映(従来は通知のみで未保存=日程調整中表示のバグ修正)。v28: 発送伝票CSVをヤマトB2クラウド向けフル項目化(お客様管理番号/クール区分冷凍/お届け予定日/配達時間帯/お届け先/敬称様/品名/個数)＝住所も品名もクールも自動。依頼主はB2クラウド固定設定(お客様コード080579307081)。v27: 発送通知LINEのヒーロー画像を江田畜産オリジナルの配送トラックイラスト(public/images/line/ship-truck.png・16:9)に差し替え。v26: 未発送アラートに「出荷物あり(配送対象明細あり)」条件追加＝定期便/明細なしの誤検知を除外。v25: 入金済×N日未発送を毎朝検知しbackofficeへメール(alertUnshippedOrders/日次trigger #1主因対策)＋b2_csv各項目のカンマ/改行除去で伝票列ズレ防止(#2)。v24: 発送処理staffShipに通知ON/OFF(notify:false=記録のみ・手動連絡用)を追加。v23: 発送伝票b2_csvを未発送の実注文のみ＋社内テスト(@eda-livestock.com)除外(#4)。v22: LINE↔注文を電話番号で自動連携(lineLogin電話ブリッジ+注文時逆連携 #1再犯防止)。v21: Stripe webhook 非同期キュー化(受信→webhook_queueに積んで即200→1分毎trigger processWebhookQueueが再照会検証&finalizeOrder等を実行)。同期処理の応答遅延によるタイムアウト失敗→自動停止を根治。v20: staff/dashboard 認証＝署名トークン・発送通知冪等化・在庫LockService。v19: 銀行振込=GMOあおぞら手動フロー',
    serverTime: new Date().toISOString(),
    stripeMode: cfg('STRIPE_SECRET_KEY').indexOf('sk_live_') === 0 ? 'live' : 'test'
  });
}

/* ============================================================
   POST: create_checkout (Stripe Checkout — 単品/ギフト)
   ============================================================
   body:
     {
       customer: {email, name, phone, zip, pref, address},
       destinations: [{type, name, tel, zip, pref, address, items:[{...}]}],
       items: [{variantId, title, variant, price, qty}],  // または destinations.items から計算
       subscription: null | {plan: 'starter'|'regular'|'volume'},
       payment_method: 'card' | 'apple' | 'bank',
       coupon_code: optional
     }
*/

/* ============================================================
   📅 守れないお届け希望日を、注文に入れる前に落とす（2026-12-09）
   ------------------------------------------------------------
   決済ページは入力欄の min で「最短(注文日+3)」より前を選びにくくしているが、
   min は選びにくくするだけで、すでに入っている値は止めない。決済ページの控えは
   期限なくお客様の端末に残るので、数日前に選んだお届け日が日をまたいで戻り、
   そのまま注文に入っていた（EDA-20261209-8BAA0B＝12/9 のご注文に 12/9 着の希望日）。
   画面側は checkout.html で直したが、受け取るこちら側でも同じ線を引く。
   線の引き方は「その日に着くには、今日までに出す必要があるか」＝
   希望日 − 輸送日数(西1/東・不明2) < 今日 なら物理的に間に合わない → 希望日を空にする。
   空 = 未指定 = 最短でお届け。こちらで勝手に別の日を作らない。
   ============================================================ */
function sanitizeDestDeliveryDates_(destinations) {
  var today = _jstDayNum(new Date());
  var dropped = [];
  (destinations || []).forEach(function (d) {
    if (!d || !d.delivery || !d.delivery.date) return;
    var wish = _ymdDayNum(d.delivery.date);
    if (wish == null) return;
    if (wish - shipEtaTransitDays_(d.pref) < today) {
      dropped.push(String(d.name || '') + ':' + String(d.delivery.date));
      d.delivery.date = '';
    }
  });
  if (dropped.length) log('delivery_date_dropped', { dests: dropped.join(' / ') });
  return destinations;
}

function createCheckout(body) {
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) throw new Error('Stripe not configured');

  /* 📅 守れないお届け希望日はここで落とす（上の sanitizeDestDeliveryDates_ 参照） */
  sanitizeDestDeliveryDates_(body.destinations);

  // 商品行を集約
  // - stripePriceId があれば Price ID を使用 (Stripe商品マスタと連携)
  // - なければ ad-hoc price_data (互換性維持)
  const lineItems = [];
  const items = collectItems(body);

  // ★ 在庫上限チェック (在庫切れ → 注文受付拒否)
  // products シートから現在在庫を取得して、各 cart item を検証
  try {
    const stockErrors = validateStockBeforeCheckout(items);
    if (stockErrors.length > 0) {
      return jsonResponse({
        ok: false,
        error: 'OUT_OF_STOCK',
        message: '以下の商品は在庫不足のため注文できません:\n' + stockErrors.join('\n'),
        out_of_stock: stockErrors
      });
    }
  } catch (e) {
    // 在庫検証エラーは fail-open (シート未作成時など) → ログだけ
    log('stock_check_warn', { error: e.message });
  }

  /* 🔒 他のお客様がカート確保中の分 (gas/cart_holds.gs)。表示側の「残り○」と同じ数字を
     ここでも押さえる ＝ 表示だけ減らして実際は売る、をやらないための対。 */
  try {
    const heldErrors = cartHoldErrors_(items, body.analytics_session_id);
    if (heldErrors.length > 0) {
      return jsonResponse({
        ok: false, error: 'CART_HELD',
        message: '以下の商品は他のお客様がカートに確保中です:\n' + heldErrors.join('\n'),
        out_of_stock: heldErrors
      });
    }
  } catch (e) { log('cart_hold_check_warn', { error: e.message }); }

  // 🎟️ 顧客クーポン: 正規化 → 許可リスト照合 → LINE10 は「1人1回」ガード。
  //    🔴 Stripe には渡さない（値引きはフロントが単価を書き換え済み＝渡すと二重割引）。
  //    ガードは Stripe セッションを作る前に投げる＝副作用ゼロで止める。
  const custCoupon = normalizeCustomerCoupon_(body);
  if (custCoupon === linkCouponCode_()) {
    assertLinkCouponUnused_((body.customer && body.customer.email) || '');
  }
  /* 🎟️ 有効期限（2026-08-31 追加・CouponExpiry.js）。
     Stripe セッションを作る前に投げる＝副作用ゼロで止める。 */
  assertCouponNotExpired_(custCoupon,
    (body.customer && body.customer.email) || '',
    (body.customer && (body.customer.lineUid || body.customer.line_uid)) || body.lineUid || '');
  items.forEach(it => {
    if (it.stripePriceId) {
      lineItems.push({
        price: it.stripePriceId,
        quantity: it.qty
      });
    } else {
      lineItems.push({
        price_data: {
          currency: 'jpy',
          product_data: { name: it.title + (it.variant ? ' ('+it.variant+')' : '') },
          unit_amount: Math.round(it.price)
        },
        quantity: it.qty
      });
    }
  });

  // 送料・税はチェックアウト側で計算 (Stripe automatic_tax か手動)
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  // ★ ギフトは全部 送料無料: 自宅(非ギフト)アイテムの小計のみで calcShipping を計算する。
  //   gift destination 分は ¥0。全部ギフト → 自宅小計 0 → 送料 0。
  //   destinations に items が無い古いクライアントは従来通り全額で計算 (fail-safe で無料化しない)。
  const _selfKeys = {};
  (body.destinations || []).forEach(function (d) {
    if (d.type !== 'gift') (d.items || []).forEach(function (it) { _selfKeys[(it.title || '') + '|' + (it.variant || '')] = true; });
  });
  const _hasDestItems = (body.destinations || []).some(function (d) { return (d.items || []).length > 0; });
  const _selfSubtotal = _hasDestItems
    ? items.reduce(function (s, it) { return _selfKeys[(it.title || '') + '|' + (it.variant || '')] ? s + it.price * it.qty : s; }, 0)
    : subtotal;
  const _halfShip = isRepeatShipHalf_(
    (body.customer && body.customer.email) || '',
    (body.customer && body.customer.line_uid) || ''
  );
  /* 🚚 freeShip 商品（はじめてセット等）が入っていれば自宅送料も 0 円 */
  const _freeShipItem = hasFreeShipItem_(items);
  /* 🧾 請求リンク(invoice.html): 送料はスタッフが1件ずつ決める（込み=0 / 実額を指定）。
     mode==='invoice' のときだけ invoice_shipping をそのまま使う＝通常の注文の自動計算には触らない。 */
  const shipping = invoiceShippingOverride_(body,
    (_selfSubtotal > 0 && !_freeShipItem) ? calcShipping(_selfSubtotal, body.customer && body.customer.pref, _halfShip) : 0);
  if (shipping > 0) {
    lineItems.push({
      price_data: {
        currency: 'jpy',
        product_data: { name: '送料' },
        unit_amount: shipping
      },
      quantity: 1
    });
  }

  const orderNum = generateOrderNumber();
  const successUrl = cfg('SUCCESS_URL') + '?session_id={CHECKOUT_SESSION_ID}&order=' + encodeURIComponent(orderNum);
  const cancelUrl = cfg('CANCEL_URL');

  // 決済方法 (単発購入のみ・サブスクは create_subscription_checkout でカード固定)
  const methodTypes = ['card'];
  if (body.payment_method === 'bank') methodTypes.push('konbini', 'customer_balance');

  // ★ (B) 保存カード再利用: email から Stripe Customer を紐付け（取得失敗時は従来の customer_email にフォールバック＝無変更）
  let checkoutCustomerId = '';
  try {
    const _ckEmail = (body.customer && body.customer.email) || '';
    if (_ckEmail) checkoutCustomerId = getOrCreateStripeCustomer(_ckEmail, (body.customer && body.customer.name) || '');
  } catch (e) { log('checkout_customer_warn', { error: String(e) }); }

  const checkoutParams = {
    mode: 'payment',
    success_url: successUrl,
    cancel_url: cancelUrl,
    locale: 'ja',
    payment_method_types: methodTypes,
    /* 🔴 Stripe Japan 銀行振込: customer_balance には funding_type と
       bank_transfer.type=jp_bank_transfer の指定が必須 */
    payment_method_options: methodTypes.indexOf('customer_balance') >= 0 ? {
      customer_balance: {
        funding_type: 'bank_transfer',
        bank_transfer: { type: 'jp_bank_transfer' }
      }
    } : undefined,
    customer_email: (body.customer && body.customer.email) || undefined,
    line_items: lineItems,
    metadata: {
      order_number: orderNum,
      mode: body.mode || 'single',
      customer_name: body.customer && body.customer.name,
      customer_phone: body.customer && body.customer.phone,
      line_uid:     (body.customer && body.customer.line_uid) || '',
      line_name:    (body.customer && body.customer.line_name) || '',
      contact_method: (body.customer && body.customer.contact_method) || '',
      coupon_code:  custCoupon,   // 使用クーポン（1人1回判定は orders.metadata_json を走査）
      // 🔴 destinations/items の実体は Stripe metadata に入れない（1値500字制限。lean化しても
      //    9品種11点カートで destinations_json=551字となり決済不能＝2026-07-06 実顧客3連続失敗）。
      //    完全版(delivery込み destinations + items)は recordPendingOrder が pending_orders シートに
      //    order_number/session_id キーで保存 → finalizeOrder が復元して orders 保存・在庫減算・通知に使う。
      delivery_date: (body.delivery && body.delivery.date) || '',   // 後方互換 top-level (最初の発送分・ISO YYYY-MM-DD・未指定は空)
      delivery_time: (body.delivery && body.delivery.time) || ''    // 後方互換 top-level (表示用ラベル文字列)
    }
  };

  /* 🧾 請求リンク経由の注文だけ、控えの目印を Stripe に預ける。
     決済が終わったあと finalizeOrder がこれを読んで、社内の「請求リンク」タブの
     その行に「支払済み」と注文番号を書き戻す。短い2値なので metadata 500字制限に無関係。 */
  if (body.mode === 'invoice') {
    checkoutParams.metadata.invoice_no = String(body.invoice_no || '').slice(0, 40);
    checkoutParams.metadata.invoice_link_id = String(body.invoice_link_id || '').slice(0, 24);
    checkoutParams.metadata.invoice_tax_rate = String(Number(body.invoice_tax_rate) === 10 ? 10 : 8);
  }

  // ★ (B) Customer 紐付け時: 保存カードの再利用UI + 新規カード保存。失敗時(空)は customer_email のまま(無変更)。
  if (checkoutCustomerId) {
    delete checkoutParams.customer_email;            // customer と customer_email は同時指定不可
    checkoutParams.customer = checkoutCustomerId;
    checkoutParams.payment_method_options = checkoutParams.payment_method_options || {};
    checkoutParams.payment_method_options.card = { setup_future_usage: 'off_session' };  // card のみ保存（konbini/bank は対象外）
  }

  // 🎁 デモ期間 100%OFF クーポン自動適用
  // STRIPE_DEMO_COUPON が設定されていれば全注文に適用 (デモ後は空に戻す)
  // 🔴🔴 discounts に載せてよいのは **Script Property 由来の管理者クーポンだけ**（2026-07-26）。
  //   顧客入力(custCoupon)を Stripe coupon ID として渡してはいけない。理由2つ:
  //   ① 値引きはフロントが単価を書き換えて実現済み＝ここで更に引くと二重割引。
  //   ② 顧客が任意の Stripe coupon ID を指定できてしまう（例 定期便用 FIRST50=50%OFF を
  //      単品注文に適用）。旧コードは body.coupon_code をそのまま discounts に渡していたが、
  //      フロントが送るキーが couponCode だったため一度も発火しておらず、実害は出ていない。
  const demoCoupon = cfg('STRIPE_DEMO_COUPON');
  if (demoCoupon) {
    checkoutParams.discounts = [{ coupon: demoCoupon }];
  }

  const params = flattenForm(checkoutParams);

  const res = UrlFetchApp.fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'post',
    payload: params,
    headers: { 'Authorization': 'Bearer ' + STRIPE },
    muteHttpExceptions: true
  });

  const data = JSON.parse(res.getContentText());
  if (data.error) throw new Error('Stripe: ' + data.error.message);

  // pending 注文として記録（items も保存＝finalizeOrder が metadata の代わりにここから復元する）
  recordPendingOrder(orderNum, data.id, body, subtotal, shipping, null, items);

  return jsonResponse({ ok: true, url: data.url, session_id: data.id, order_number: orderNum });
}

/* ============================================================
   銀行振込（GMOあおぞらネット銀行）— 手動振込フロー
   ------------------------------------------------------------
   口座情報は顧客に提示する公開情報（秘密鍵ではない）。
   Script Property（BANK_*）で上書き可、未設定なら既定値。
   ============================================================ */
function bankAccountInfo() {
  return {
    bank:   cfg('BANK_NAME',   'GMOあおぞらネット銀行'),
    branch: cfg('BANK_BRANCH', '法人第二営業部'),
    type:   cfg('BANK_TYPE',   '普通'),
    number: cfg('BANK_NUMBER', '2449808'),
    holder: cfg('BANK_HOLDER', '江田畜産株式会社')
  };
}
function bankAccountText() {
  var b = bankAccountInfo();
  return '銀行名　: ' + b.bank + '\n' +
         '支店名　: ' + b.branch + '\n' +
         '口座種別: ' + b.type + '\n' +
         '口座番号: ' + b.number + '\n' +
         '口座名義: ' + b.holder;
}

/* ============================================================
   POST: create_bank_order (銀行振込 — Stripe を経由しない手動フロー)
   ------------------------------------------------------------
   ・注文を orders に payment_status='awaiting_payment' で直接記録
   ・GMOあおぞら口座 + 振込金額を顧客へ通知（LINE連携時はLINE push / 無ければメール）
   ・在庫は decrement しない（入金確認時 staffConfirmPayment で減算）
   ・スタッフへ「振込待ち」通知メール
   ・売上は payment_status='paid' のみ計上のため未入金は売上に乗らない
   body: createCheckout と同形 + display_total（クーポン適用後の最終合計）
   ============================================================ */
function createBankOrder(body) {
  /* 📅 守れないお届け希望日はここで落とす（カード決済と同じ線。sanitizeDestDeliveryDates_ 参照） */
  sanitizeDestDeliveryDates_(body.destinations);
  const items = collectItems(body);

  // 在庫上限チェック（createCheckout と同一）
  try {
    const stockErrors = validateStockBeforeCheckout(items);
    if (stockErrors.length > 0) {
      return jsonResponse({
        ok: false, error: 'OUT_OF_STOCK',
        message: '以下の商品は在庫不足のため注文できません:\n' + stockErrors.join('\n'),
        out_of_stock: stockErrors
      });
    }
  } catch (e) { log('stock_check_warn', { error: e.message }); }

  /* 🔒 他のお客様がカート確保中の分 (gas/cart_holds.gs)。表示側の「残り○」と同じ数字を
     ここでも押さえる ＝ 表示だけ減らして実際は売る、をやらないための対。 */
  try {
    const heldErrors = cartHoldErrors_(items, body.analytics_session_id);
    if (heldErrors.length > 0) {
      return jsonResponse({
        ok: false, error: 'CART_HELD',
        message: '以下の商品は他のお客様がカートに確保中です:\n' + heldErrors.join('\n'),
        out_of_stock: heldErrors
      });
    }
  } catch (e) { log('cart_hold_check_warn', { error: e.message }); }

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);

  // 送料（createCheckout と同一ロジック: ギフトは無料・自宅小計で判定）
  const _selfKeys = {};
  (body.destinations || []).forEach(function (d) {
    if (d.type !== 'gift') (d.items || []).forEach(function (it) { _selfKeys[(it.title || '') + '|' + (it.variant || '')] = true; });
  });
  const _hasDestItems = (body.destinations || []).some(function (d) { return (d.items || []).length > 0; });
  const _selfSubtotal = _hasDestItems
    ? items.reduce(function (s, it) { return _selfKeys[(it.title || '') + '|' + (it.variant || '')] ? s + it.price * it.qty : s; }, 0)
    : subtotal;
  const _halfShip = isRepeatShipHalf_(
    (body.customer && body.customer.email) || '',
    (body.customer && body.customer.line_uid) || ''
  );
  /* 🚚 freeShip 商品（はじめてセット等）が入っていれば自宅送料も 0 円 */
  const _freeShipItem = hasFreeShipItem_(items);
  /* 🧾 請求リンク(invoice.html): 送料はスタッフが1件ずつ決める（込み=0 / 実額を指定）。
     mode==='invoice' のときだけ invoice_shipping をそのまま使う＝通常の注文の自動計算には触らない。 */
  const shipping = invoiceShippingOverride_(body,
    (_selfSubtotal > 0 && !_freeShipItem) ? calcShipping(_selfSubtotal, body.customer && body.customer.pref, _halfShip) : 0);

  // 振込金額: クライアント計算済みの最終合計（クーポン適用後）を信頼。
  //   入金は Tom が実額照合（アナログ）するため、画面表示との一致を優先。無ければ subtotal+shipping。
  let total = Number(body.display_total);
  if (!total || total <= 0) total = subtotal + shipping;

  // 🎟️ 銀行振込も同じクーポン規則（カード側だけガードすると振込を選ぶだけで再利用できてしまう）
  const custCoupon = normalizeCustomerCoupon_(body);
  if (custCoupon === linkCouponCode_()) {
    assertLinkCouponUnused_((body.customer && body.customer.email) || '');
  }
  /* 🎟️ 有効期限（2026-08-31 追加・CouponExpiry.js）。
     Stripe セッションを作る前に投げる＝副作用ゼロで止める。 */
  assertCouponNotExpired_(custCoupon,
    (body.customer && body.customer.email) || '',
    (body.customer && (body.customer.lineUid || body.customer.line_uid)) || body.lineUid || '');

  const orderNum = generateOrderNumber();
  const cust = body.customer || {};
  const itemsJson = JSON.stringify(items.map(it => ({ title: it.title || it.name || '', variant: it.variant || '', qty: it.qty || 1 })));
  const meta = {
    order_number: orderNum,
    mode: body.mode || 'single',
    customer_name: cust.name || '',
    customer_phone: cust.phone || '',
    line_uid: cust.line_uid || '',
    line_name: cust.line_name || '',
    contact_method: cust.contact_method || '',
    destinations_json: JSON.stringify(body.destinations || []),
    delivery_date: (body.delivery && body.delivery.date) || '',
    delivery_time: (body.delivery && body.delivery.time) || '',
    items_json: itemsJson,
    coupon_code: custCoupon,
    payment_method: 'bank'
  };
  /* 🧾 請求リンク経由なら控えの目印も持たせる（控えの行に書き戻すため） */
  if (body.mode === 'invoice') {
    meta.invoice_no = String(body.invoice_no || '').slice(0, 40);
    meta.invoice_link_id = String(body.invoice_link_id || '').slice(0, 24);
    meta.invoice_tax_rate = String(Number(body.invoice_tax_rate) === 10 ? 10 : 8);
  }

  // orders に直接記録（awaiting_payment）。session_id は擬似値で重複ガード兼用。
  const sh = sheet('orders', [
    'order_number','placed_at','session_id','customer_name','customer_email','customer_phone',
    'mode','total','shipping','payment_status','payment_method',
    'destinations_json','items_json','metadata_json','line_uid','line_name','contact_method'
  ]);
  const pseudoSession = 'bank-' + orderNum;
  const lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) {}
  try {
    sh.appendRow([
      orderNum, new Date(), pseudoSession,
      cust.name || '', cust.email || '', cust.phone || '',
      body.mode || 'single', total, shipping,
      'awaiting_payment', 'bank',
      meta.destinations_json, itemsJson, JSON.stringify(meta),
      cust.line_uid || '', cust.line_name || '', cust.contact_method || ''
    ]);
    // 配送希望日/時間帯（finalizeOrder と同じ名前解決＋テキスト固定で日付ズレ防止）
    try {
      if (meta.delivery_date || meta.delivery_time) {
        var _hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
        var _appended = sh.getLastRow();
        var _ensureCol = function (name) {
          var idx = _hdr.indexOf(name);
          if (idx === -1) { sh.getRange(1, _hdr.length + 1).setValue(name); _hdr.push(name); idx = _hdr.length - 1; }
          return idx + 1;
        };
        if (meta.delivery_date) { var _cd = sh.getRange(_appended, _ensureCol('delivery_date')); _cd.setNumberFormat('@'); _cd.setValue(meta.delivery_date); }
        if (meta.delivery_time) { var _ct = sh.getRange(_appended, _ensureCol('delivery_time')); _ct.setNumberFormat('@'); _ct.setValue(meta.delivery_time); }
      }
      /* 🧾 請求リンク経由なら、注文行に控えの目印を残す（あとで突き合わせできるように） */
      if (meta.invoice_no || meta.invoice_link_id) {
        var _hdr2 = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
        var _row2 = sh.getLastRow();
        var _ensure2 = function (name) {
          var idx = _hdr2.indexOf(name);
          if (idx === -1) { sh.getRange(1, _hdr2.length + 1).setValue(name); _hdr2.push(name); idx = _hdr2.length - 1; }
          return idx + 1;
        };
        if (meta.invoice_no) sh.getRange(_row2, _ensure2('invoice_no')).setValue(meta.invoice_no);
        if (meta.invoice_link_id) sh.getRange(_row2, _ensure2('invoice_link_id')).setValue(meta.invoice_link_id);
        if (meta.invoice_tax_rate) sh.getRange(_row2, _ensure2('invoice_tax_rate')).setValue(meta.invoice_tax_rate);
      }
    } catch (e) { log('delivery_write_error', { order: orderNum, error: e.message }); }
  } finally {
    lock.releaseLock();
  }

  /* 🧾 請求リンクの控えに「申込あり」を書き戻す（まだ入金はされていない） */
  markInvoiceLink_(meta.invoice_link_id, meta.invoice_no, '申込あり（入金待ち・振込）', orderNum);

  // 顧客へ振込案内（LINE連携時は LINE、無ければメール）
  let bankPushed = false;
  const lineUid = (cust.line_uid && String(cust.line_uid).trim()) || lineUidForEmail(cust.email || '');
  if (lineUid) {
    try { bankPushed = sendLinePush(lineUid, [buildBankTransferMessage(cust.name || '', orderNum, total)]); } catch (e) {}
  }
  if (!bankPushed && cust.email) {
    try { sendBankTransferEmail(cust.email, cust.name || '', orderNum, total); } catch (e) { log('bank_email_error', { order: orderNum, error: e.message }); }
  }
  // スタッフへ振込待ち通知
  try { sendStaffBankPendingEmail(orderNum, total, cust); } catch (e) {}

  log('bank_order_created', { order: orderNum, total: total });
  return jsonResponse({ ok: true, order_number: orderNum, total: total, bank: bankAccountInfo() });
}

/* 振込案内 LINE Flex（口座 + 金額 + 入金確認後に発送のフロー説明）。 */
function buildBankTransferMessage(customerName, orderNum, totalYen) {
  var b = bankAccountInfo();
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  return {
    type: 'flex',
    altText: '【江田畜産】ご注文ありがとうございます。お振込先のご案内（' + orderNum + '）',
    contents: {
      type: 'bubble',
      body: {
        type: 'box', layout: 'vertical', spacing: 'md',
        contents: [
          { type: 'text', text: '🏦 お振込先のご案内', weight: 'bold', size: 'md', color: '#2d5016' },
          { type: 'text', text: greeting + '、ご注文ありがとうございます。下記口座へお振込ください。', size: 'sm', color: '#555555', wrap: true },
          { type: 'separator' },
          { type: 'box', layout: 'horizontal', contents: [
            { type: 'text', text: '振込金額', size: 'sm', color: '#888888', flex: 4 },
            { type: 'text', text: '¥' + (totalYen || 0).toLocaleString(), size: 'lg', color: '#C8102E', weight: 'bold', flex: 6, align: 'end' }
          ]},
          { type: 'separator' },
          { type: 'box', layout: 'vertical', spacing: 'xs', contents: [
            { type: 'text', text: b.bank, size: 'sm', color: '#333333', weight: 'bold', wrap: true },
            { type: 'text', text: b.branch + ' / ' + b.type + ' ' + b.number, size: 'sm', color: '#333333', wrap: true },
            { type: 'text', text: '名義: ' + b.holder, size: 'sm', color: '#333333', wrap: true }
          ]},
          { type: 'separator' },
          { type: 'box', layout: 'horizontal', contents: [
            { type: 'text', text: '注文番号', size: 'xs', color: '#888888', flex: 4 },
            { type: 'text', text: orderNum, size: 'xs', color: '#333333', flex: 6, align: 'end', wrap: true }
          ]},
          { type: 'text', text: 'ご入金を確認後、商品を発送いたします（発送時にあらためてご連絡します）。振込手数料はお客様負担にてお願いいたします。', size: 'xxs', color: '#999999', wrap: true, margin: 'md' }
        ]
      }
    }
  };
}

/* 振込案内メール（LINE未連携の顧客向けフォールバック）。 */
function sendBankTransferEmail(email, customerName, orderNum, totalYen) {
  if (!email) return;
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  var amount = '¥' + Number(totalYen || 0).toLocaleString();
  var body =
    greeting + '\n\n' +
    'この度はご注文いただきありがとうございます。\n' +
    '下記の口座へお振込をお願いいたします。ご入金を確認後、商品を発送いたします。\n\n' +
    'ご注文番号: ' + orderNum + '\n' +
    'お振込金額: ' + amount + '\n\n' +
    '【お振込先】\n' +
    bankAccountText() + '\n\n' +
    '※ 振込手数料はお客様のご負担にてお願いいたします。\n' +
    '※ ご入金の確認後、発送のご連絡（追跡番号）をお送りいたします。\n' +
    '※ お振込の際は、お名前（ご注文者様）でお願いいたします。\n\n' +
    '江田畜産株式会社 / backoffice@eda-livestock.com\n' +
    'https://www.eda-livestock.com/';
  MailApp.sendEmail({
    to: email,
    name: BRAND_MAIL.sender,
    subject: '【江田畜産】お振込先のご案内（' + orderNum + '）',
    body: body,
    htmlBody: brandEmailHtml_({
      heroUrl: BRAND_MAIL.heroOrder,
      title: 'お振込先のご案内',
      intro: greeting + '、この度はご注文いただき誠にありがとうございます。<br>下記の口座へお振込をお願いいたします。ご入金の確認後、商品を発送いたします。',
      rows: [['ご注文番号', orderNum], ['お振込金額', amount]],
      boxText: '<span style="font-weight:bold;color:#0F3D2E;">お振込先</span><br>' + String(bankAccountText()).replace(/\n/g, '<br>'),
      note: '※ 振込手数料はお客様のご負担にてお願いいたします。<br>※ お振込の際は、ご注文者様のお名前でお願いいたします。<br>※ ご入金の確認後、発送のご連絡（追跡番号）をお送りいたします。'
    })
  });
}

/* スタッフ向け「振込待ち」通知（入金を実額で照合するアナログ確認の起点）。 */
function sendStaffBankPendingEmail(orderNum, totalYen, cust) {
  var to = staffNotificationRecipients();   /* 田崎＋backoffice 両方（Tom 2026-06-08）*/
  try {
    MailApp.sendEmail({
      to: to,
      subject: '【振込待ち】 ' + orderNum + ' ¥' + Number(totalYen || 0).toLocaleString(),
      body:
        '【銀行振込のご注文 — 入金待ち】\n\n' +
        '注文番号: ' + orderNum + '\n' +
        '振込予定額: ¥' + Number(totalYen || 0).toLocaleString() + '\n' +
        'お客様: ' + ((cust && cust.name) || '') + '\n' +
        'メール: ' + ((cust && cust.email) || '') + '\n' +
        '電話: ' + ((cust && cust.phone) || '') + '\n\n' +
        'GMOあおぞらの入金を確認したら、STAFF ポータルで「入金確認」→「伝票発行（発送）」へ進んでください。\n' +
        '※ 入金確認するまで発送（伝票発行）はできません。'
    });
  } catch (e) { log('staff_bank_email_error', { order: orderNum, error: e.message }); }
}

/* ============================================================
   💰 振込未入金リマインド（v38 / 2026-07-04 Tom承認）
   ・対象: orders の payment_method=bank & payment_status=awaiting_payment
   ・注文から 3〜14日 の窓のみ / 1回だけ（bank_reminder_at 列で冪等）
   ・社内(@eda-livestock.com)・テストは除外
   ・LINE連携済みは LINE（リマインド文＋振込先Flex再送）、無ければメール
   ・?action=diag_bank_reminders でドライラン / setup_bank_reminder でトリガー設置
   ============================================================ */
const BANK_REMINDER_AFTER_DAYS = 3;
const BANK_REMINDER_MAX_DAYS = 14;

function remindPendingBankTransfers(dryRun) {
  dryRun = dryRun === true;   /* trigger のイベントオブジェクト等が渡っても誤ドライラン化しない */
  var sh = sheet('orders');
  var data = sh.getDataRange().getValues();
  if (data.length < 2) return { ok: true, candidates: [], sent: 0, dryRun: dryRun };
  var headers = data[0];
  var idx = function (n) { return headers.indexOf(n); };
  var remIdx = idx('bank_reminder_at');
  if (remIdx === -1 && !dryRun) {
    sh.getRange(1, headers.length + 1).setValue('bank_reminder_at');
    headers.push('bank_reminder_at');
    remIdx = headers.length - 1;
  }
  var now = new Date();
  var out = [], sent = 0;
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (String(row[idx('payment_method')] || '') !== 'bank') continue;
    if (String(row[idx('payment_status')] || '').toLowerCase() !== 'awaiting_payment') continue;
    var em = String(row[idx('customer_email')] || '').toLowerCase().trim();
    if (em.indexOf('@eda-livestock.com') >= 0 || em.indexOf('test@') === 0) continue;
    if (remIdx >= 0 && row[remIdx]) continue;                       /* リマインド済み */
    var placed = row[idx('placed_at')] ? new Date(row[idx('placed_at')]) : null;
    var days = placed ? Math.floor((now - placed) / 86400000) : -1;
    if (days < BANK_REMINDER_AFTER_DAYS || days > BANK_REMINDER_MAX_DAYS) continue;
    var on = row[idx('order_number')], name = row[idx('customer_name')] || '';
    var total = Number(row[idx('total')]) || 0;
    var cand = { order: on, days: days, total: total, via: '' };
    out.push(cand);
    if (dryRun) continue;
    var ok = false;
    var uid = String(row[idx('line_uid')] || '').trim() || lineUidForEmail(em);
    if (uid) {
      try {
        ok = sendLinePush(uid, [
          { type: 'text', text: (name ? name + '様\n' : '') + 'ご注文（' + on + '）のお振込がまだ確認できておりません。お手続きがお済みの場合は行き違いですのでご容赦ください。\nお振込先を改めてお送りいたします🙇' },
          buildBankTransferMessage(name, on, total)
        ]);
        if (ok) cand.via = 'line';
      } catch (e) { log('bank_reminder_line_error', { order: on, error: e.message }); }
    }
    if (!ok && em) {
      try { sendBankReminderEmail(em, name, on, total); ok = true; cand.via = 'email'; }
      catch (e) { log('bank_reminder_email_error', { order: on, error: e.message }); }
    }
    if (ok) {
      sh.getRange(i + 1, remIdx + 1).setValue(new Date());
      sent++;
    }
  }
  log('bank_reminder', { candidates: out.length, sent: sent, dryRun: dryRun });
  return { ok: true, candidates: out, sent: sent, dryRun: dryRun };
}

/* 顧客向け 振込リマインドメール（brandEmailHtml_ 準拠・htmlBody必須） */
function sendBankReminderEmail(email, customerName, orderNum, totalYen) {
  if (!email) return;
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  var amount = '¥' + Number(totalYen || 0).toLocaleString();
  MailApp.sendEmail({
    to: email,
    name: BRAND_MAIL.sender,
    subject: '【江田畜産】お振込のご確認（' + orderNum + '）',
    body:
      greeting + '\n\n' +
      '先日はご注文いただき誠にありがとうございます。\n' +
      'ご注文のお振込がまだ確認できておりません。行き違いの場合はご容赦ください。\n\n' +
      'ご注文番号: ' + orderNum + '\n' +
      'お振込金額: ' + amount + '\n\n' +
      '【お振込先】\n' + bankAccountText() + '\n\n' +
      '※ ご入金の確認後、発送のご連絡（追跡番号）をお送りいたします。\n' +
      '※ ご不明点はこのメールへの返信にてお気軽にご連絡ください。\n\n' +
      '江田畜産株式会社 / backoffice@eda-livestock.com\n' +
      'https://www.eda-livestock.com/',
    htmlBody: brandEmailHtml_({
      heroUrl: BRAND_MAIL.heroOrder,
      title: 'お振込のご確認',
      intro: greeting + '、先日はご注文いただき誠にありがとうございます。<br>ご注文のお振込がまだ確認できておりません。行き違いの場合はご容赦ください。',
      rows: [['ご注文番号', orderNum], ['お振込金額', amount]],
      boxText: '<span style="font-weight:bold;color:#0F3D2E;">お振込先</span><br>' + String(bankAccountText()).replace(/\n/g, '<br>'),
      note: '※ ご入金の確認後、発送のご連絡（追跡番号）をお送りいたします。<br>※ ご不明点はこのメールへの返信にてお気軽にご連絡ください。'
    })
  });
}

/* 日次トリガーの実体（trigger はイベントObjを渡すため wrapper で dryRun 混入を防ぐ） */
function bankReminderDaily() {
  return remindPendingBankTransfers(false);
}

/* トリガー設置（冪等・1回だけ ?action=setup_bank_reminder で実行） */
function setupBankReminderTrigger() {
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'bankReminderDaily'; });
  if (!has) ScriptApp.newTrigger('bankReminderDaily').timeBased().everyDays(1).atHour(10).create();
  return { ok: true, created: !has };
}

/* ============================================================
   POST: create_subscription_checkout (Stripe Subscriptions — 定期便)
   ============================================================
   ⚠ 2026-05-26 リファクタ: 旧仕様（mode=subscription 単発）→ 新仕様（2段構成）
   ・初回決済: Checkout `mode=payment` で初月分を即時課金（決済日は顧客の任意日）
   ・2回目以降: 決済成功 Webhook で Subscription を生成し、billing_cycle_anchor=翌月20日
                  proration_behavior='none' で「毎月20日に強制課金」
   ・配送: 月初(1日)に運用側で発送（Stripe 関与なし）
   ・Tom 指示「翌月の決済は二十日になる。当月は日を問わない。あなたが決済した日」を実装
   ============================================================ */
function createSubscriptionCheckout(body) {
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) throw new Error('Stripe not configured');

  // 2026-05-26: GAS Properties が古い inactive Price ID を保持しているケースに備え、
  //              既知の正しい active Price ID を fallback として明示
  /* === 定期便 新価格 2026-08-30 === */
  // 本州・四国・九州（基準価格）
  const planMap = {
    starter: cfg('STRIPE_PRICE_MINI', 'price_1UA1ExGSkhU1UEciD52SzdAe'),  // ミニ ¥9,280
    regular: cfg('STRIPE_PRICE_PRO',  'price_1UA1GMGSkhU1UEciBOKaOXWT'),  // スターター ¥12,300
    volume:  cfg('STRIPE_PRICE_VIP',  'price_1UA1HKGSkhU1UEciSPZnzKoJ')   // レギュラー ¥21,800
  };
  // 北海道 +¥1,000 / 沖縄 +¥700（ヤマト実費差は北海道¥1,200・沖縄¥280〜580。差額は当社負担）
  const REGION_PRICE = {
    hokkaido: {
      starter: 'price_1UA1FHGSkhU1UEciEd1vN806',  // ミニ 北海道 ¥10,280
      regular: 'price_1UA1GYGSkhU1UEciRlFUb6Ve',  // スターター 北海道 ¥13,300
      volume:  'price_1UA1HVGSkhU1UEcilV5tKDSI'   // レギュラー 北海道 ¥22,800
    },
    okinawa: {
      starter: 'price_1UA1FVGSkhU1UEcidfaEPxmF',  // ミニ 沖縄 ¥9,980
      regular: 'price_1UA1GlGSkhU1UEciITrkTHHe',  // スターター 沖縄 ¥13,000
      volume:  'price_1UA1HjGSkhU1UEciMKE1kuBg'   // レギュラー 沖縄 ¥22,500
    }
  };
  const subPrefRaw = String((body.customer && body.customer.pref) || '').trim();
  const subRegion = /北海道/.test(subPrefRaw) ? 'hokkaido'
                  : /沖縄/.test(subPrefRaw)   ? 'okinawa'
                  : '';
  const priceId = (subRegion && REGION_PRICE[subRegion][body.plan]) || planMap[body.plan];
  if (!priceId) throw new Error('Invalid plan: ' + body.plan);
  if (subRegion) log('subscription_region_price', { pref: subPrefRaw, region: subRegion, plan: body.plan, price: priceId });

  // 防御層: 古い inactive ID を含む Properties 設定でも事故らないよう、
  //          known-bad ID なら active な fallback に強制差し替え
  const KNOWN_BAD_PRICE_IDS = {
    'price_1TWAN1GSkhU1UEciXQJyqNet': 'price_1TbK7DGSkhU1UEciPsf2dA53', // 旧 ¥27,400 → 新 ¥24,400
    'price_1TW750GSkhU1UEciLLw2gqss': 'price_1TbK7DGSkhU1UEciPsf2dA53', // 旧 ¥39,800 → 新 ¥24,400
    'price_1TW74zGSkhU1UEciUiGw5tlq': 'price_1TWAN0GSkhU1UEciNGZHORc3', // 旧ミニ ¥9,800  → 現ミニ ¥6,980
    'price_1TW74zGSkhU1UEci5RQzoKIP': 'price_1UA1GMGSkhU1UEciBOKaOXWT', // 旧スターター ¥19,800 → 新スターター ¥12,300
    // 2026-08-30 値上げ: 旧価格が Script Property に残っていても新価格へ強制差し替え
    'price_1TWAN0GSkhU1UEciNGZHORc3': 'price_1UA1ExGSkhU1UEciD52SzdAe', // 旧ミニ ¥6,980      → 新ミニ ¥9,280
    'price_1TWAN0GSkhU1UEciKod4PGpk': 'price_1UA1GMGSkhU1UEciBOKaOXWT', // 旧スターター ¥12,800 → 新 ¥12,300
    'price_1TbK7DGSkhU1UEciPsf2dA53': 'price_1UA1HKGSkhU1UEciSPZnzKoJ'  // 旧レギュラー ¥24,400 → 新 ¥21,800
  };
  const correctedPriceId = KNOWN_BAD_PRICE_IDS[priceId] || priceId;

  // Stripe Price から金額・プラン名を取得（line_items.price_data 用）
  const priceRes = UrlFetchApp.fetch('https://api.stripe.com/v1/prices/' + correctedPriceId, {
    method: 'get',
    headers: { 'Authorization': 'Bearer ' + STRIPE },
    muteHttpExceptions: true
  });
  const priceObj = JSON.parse(priceRes.getContentText());
  if (priceObj.error) throw new Error('Stripe price retrieval: ' + priceObj.error.message);
  const unitAmount = priceObj.unit_amount;
  const planNames = { starter: 'ミニ', regular: 'スターター', volume: 'レギュラー' };
  const planName = planNames[body.plan] || body.plan;

  // 翌月20日 9:00 JST の Unix timestamp（2回目以降の billing_cycle_anchor）
  // GAS 実行タイムゾーンが Asia/Tokyo 想定。Date() はローカル時刻で計算される
  const now = new Date();
  const next20th = new Date(now.getFullYear(), now.getMonth() + 1, 20, 9, 0, 0);
  const anchorUnix = Math.floor(next20th.getTime() / 1000);

  const orderNum = generateOrderNumber();
  const successUrl = cfg('SUCCESS_URL') + '?session_id={CHECKOUT_SESSION_ID}&order=' + encodeURIComponent(orderNum);
  const cancelUrl = cfg('CANCEL_URL') + '?plan=' + body.plan;

  // 適用クーポン優先順位:
  //   1. body.coupon_code === 'test' / 'テスト' → DEMO100 (100%OFF · ¥0決済) ← 実機テスト用
  //   2. STRIPE_DEMO_COUPON (デモ期間 100%OFF) — 通常は空文字 (本番ローンチ済)
  //   3. STRIPE_COUPON_50OFF (本番 初月50%OFF) ← 通常はこれが適用される
  // ★ どれも duration='once' なので、初回 Checkout 一度きりに適用される
  //    (2回目以降の Subscription billing には適用されない)
  const userCouponInput = String(body.coupon_code || '').trim().toLowerCase();
  // ★ test クーポン(100%OFF=¥0)は本番で無効。Script Property ALLOW_TEST_COUPON='true' の時のみ有効化。
  //   (誰でも coupon欄に 'test' と入れて定期便を¥0にできる穴を塞ぐ。検証時のみ Tom が一時的に ON にする)
  const isTestCoupon = (cfg('ALLOW_TEST_COUPON') === 'true') &&
                       (userCouponInput === 'test' || userCouponInput === 'テスト' || body.coupon_code === 'テスト');
  const demoCoupon = cfg('STRIPE_DEMO_COUPON');
  // ★ 初月50%OFF: Property 未設定でも 'FIRST50' にフォールバック（黙って割引が消える事故を防止）。
  const halfCoupon = cfg('STRIPE_COUPON_50OFF', 'FIRST50');
  /* 🔁 旧カート(Shopify/WIX)からの切り替え（2026-09-10 田崎さん確定＝初回半額）。
     初回半額は新規の方にも既に効いている(halfCoupon)ので、割引そのものは上乗せしない。
     ここでは「誰が切り替えで入ってきたか」を数えられるように記録だけ残す。
     画面から switch_from_legacy が来ても、定期便マスターで「有効・旧カート・肉」を
     サーバ側で照合してからでないと切り替え扱いにならない。 */
  const switchHit = body.switch_from_legacy
    ? legacySubscriberByEmail_(String((body.customer && body.customer.email) || ''))
    : null;
  const isSwitch = !!(switchHit && /肉/.test(switchHit.category || ''));
  const applyCoupon = isTestCoupon ? 'DEMO100' : (demoCoupon || halfCoupon || '');
  if (isSwitch) log('subscription_switch_offer', { email: (body.customer && body.customer.email) || '', from: switchHit.kubun, plan_before: switchHit.plan });

  /* ============================================================
     「今月だけ追加」(アドオン) を初月決済に載せる  ★2026-09-13
     ------------------------------------------------------------
     これまで body.addons は完全に無視されており、申込画面に出ている合計
     (プラン初月半額 + アドオン10%OFF) のうち **プラン分しか請求していなかった**。
     実害: 2026-07-28 EDA-20260728-0485B2 大澤様 ¥3,249 が未請求・未発送。
     ・価格はフロントの申告値を信用せず SUB_ADDONS(サーバ側マスタ)から計算する。
     ・初月50%OFF クーポンはセッション全体に効く＝アドオンまで半額になるため、
       アドオンがある回だけクーポンを使わず、プラン行を割引後の額で作る
       （請求額＝お客様が申込画面で見ている合計、と一致させる）。
     ・アドオン無しの申込は従来と同じ経路をそのまま通る（挙動不変）。
     ============================================================ */
  var subAddonLineItems = [];
  var subAddonItems = [];
  (body.addons || []).forEach(function (a) {
    var m = SUB_ADDONS[a && a.id];
    if (!m) return;                                   // 未知IDは無視（価格改ざん防止）
    var qty = Math.max(1, Math.min(20, Math.floor(Number(a.qty) || 1)));
    var unit = Math.round(m.p * (1 - SUB_ADDON_DISCOUNT));
    subAddonLineItems.push({
      price_data: {
        currency: 'jpy',
        product_data: { name: m.n + '（今月だけ追加・10%OFF）' },
        unit_amount: unit
      },
      quantity: qty
    });
    /* items_json 用。title は products シートの name と完全一致させる
       （decrementStockAfterOrder の突合キー。一致しないと在庫が減らない）。 */
    subAddonItems.push({ title: m.n, variant: '今月だけ追加', qty: qty });
  });
  var subHasAddons = subAddonLineItems.length > 0;

  /* アドオンがある回は 50%OFF クーポンをセッションに載せない。
     割引率は Stripe のクーポン実体から読む（読めない時だけ、サイト表記どおり 50% を使う）。 */
  var subPlanUnitAmount = unitAmount;
  var subPlanLabelSuffix = '';
  var subSkipCoupon = false;
  if (subHasAddons && applyCoupon && !isTestCoupon && !demoCoupon) {
    var pctOff = 50;
    try {
      var cRes = UrlFetchApp.fetch('https://api.stripe.com/v1/coupons/' + encodeURIComponent(applyCoupon), {
        method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
      });
      var cObj = JSON.parse(cRes.getContentText());
      if (cObj && cObj.percent_off) pctOff = Number(cObj.percent_off);
      else if (cObj && cObj.amount_off && unitAmount) pctOff = Math.min(100, cObj.amount_off / unitAmount * 100);
      else log('subscription_addon_coupon_unknown', { coupon: applyCoupon, order: orderNum });
    } catch (e) {
      log('subscription_addon_coupon_lookup_failed', { coupon: applyCoupon, error: e.message });
    }
    subPlanUnitAmount = Math.round(unitAmount * (1 - pctOff / 100));
    subPlanLabelSuffix = '・初月' + Math.round(pctOff) + '%OFF適用済';
    subSkipCoupon = true;
  }
  if (subHasAddons) {
    log('subscription_addons_charged', {
      order: orderNum,
      count: subAddonItems.length,
      addons_total: subAddonLineItems.reduce(function (s, li) { return s + li.price_data.unit_amount * li.quantity; }, 0),
      plan_amount: subPlanUnitAmount,
      coupon_skipped: subSkipCoupon
    });
  }

  /* ============================================================
     「今月だけ追加」(アドオン) を初月決済に載せる  ★2026-09-13
     ------------------------------------------------------------
     これまで body.addons は完全に無視されており、申込画面に出ている合計
     (プラン初月半額 + アドオン10%OFF) のうち **プラン分しか請求していなかった**。
     実害: 2026-07-28 EDA-20260728-0485B2 大澤様 ¥3,249 が未請求・未発送。
     ・価格はフロントの申告値を信用せず SUB_ADDONS(サーバ側マスタ)から計算する。
     ・初月50%OFF クーポンはセッション全体に効く＝アドオンまで半額になるため、
       アドオンがある回だけクーポンを使わず、プラン行を割引後の額で作る
       （請求額＝お客様が申込画面で見ている合計、と一致させる）。
     ・アドオン無しの申込は従来と同じ経路をそのまま通る（挙動不変）。
     ============================================================ */
  var subAddonLineItems = [];
  var subAddonItems = [];
  (body.addons || []).forEach(function (a) {
    var m = SUB_ADDONS[a && a.id];
    if (!m) return;                                   // 未知IDは無視（価格改ざん防止）
    var qty = Math.max(1, Math.min(20, Math.floor(Number(a.qty) || 1)));
    var unit = Math.round(m.p * (1 - SUB_ADDON_DISCOUNT));
    subAddonLineItems.push({
      price_data: {
        currency: 'jpy',
        product_data: { name: m.n + '（今月だけ追加・10%OFF）' },
        unit_amount: unit
      },
      quantity: qty
    });
    /* items_json 用。title は products シートの name と完全一致させる
       （decrementStockAfterOrder の突合キー。一致しないと在庫が減らない）。 */
    subAddonItems.push({ title: m.n, variant: '今月だけ追加', qty: qty });
  });
  var subHasAddons = subAddonLineItems.length > 0;

  /* アドオンがある回は 50%OFF クーポンをセッションに載せない。
     割引率は Stripe のクーポン実体から読む（読めない時だけ、サイト表記どおり 50% を使う）。 */
  var subPlanUnitAmount = unitAmount;
  var subPlanLabelSuffix = '';
  var subSkipCoupon = false;
  if (subHasAddons && applyCoupon && !isTestCoupon && !demoCoupon) {
    var pctOff = 50;
    try {
      var cRes = UrlFetchApp.fetch('https://api.stripe.com/v1/coupons/' + encodeURIComponent(applyCoupon), {
        method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
      });
      var cObj = JSON.parse(cRes.getContentText());
      if (cObj && cObj.percent_off) pctOff = Number(cObj.percent_off);
      else if (cObj && cObj.amount_off && unitAmount) pctOff = Math.min(100, cObj.amount_off / unitAmount * 100);
      else log('subscription_addon_coupon_unknown', { coupon: applyCoupon, order: orderNum });
    } catch (e) {
      log('subscription_addon_coupon_lookup_failed', { coupon: applyCoupon, error: e.message });
    }
    subPlanUnitAmount = Math.round(unitAmount * (1 - pctOff / 100));
    subPlanLabelSuffix = '・初月' + Math.round(pctOff) + '%OFF適用済';
    subSkipCoupon = true;
  }
  if (subHasAddons) {
    log('subscription_addons_charged', {
      order: orderNum,
      count: subAddonItems.length,
      addons_total: subAddonLineItems.reduce(function (s, li) { return s + li.price_data.unit_amount * li.quantity; }, 0),
      plan_amount: subPlanUnitAmount,
      coupon_skipped: subSkipCoupon
    });
  }

  // Checkout in PAYMENT mode (初月分の一回限り課金)
  // setup_future_usage='off_session' で決済カードを保存 → Webhook で Subscription にアタッチ
  const sessionParams = {
    mode: 'payment',
    success_url: successUrl,
    cancel_url: cancelUrl,
    locale: 'ja',
    payment_method_types: ['card'],
    customer_email: body.customer && body.customer.email,
    customer_creation: 'always',  // Customer オブジェクトを必須作成 (Subscription 紐付け用)
    line_items: [{
      price_data: {
        currency: 'jpy',
        product_data: { name: planName + '定期便（初月分）' + subPlanLabelSuffix },
        unit_amount: subPlanUnitAmount
      },
      quantity: 1
    }].concat(subAddonLineItems),
    payment_intent_data: {
      setup_future_usage: 'off_session',
      metadata: {
        plan: body.plan,
        order_number: orderNum,
        recurring_price_id: correctedPriceId,
        billing_anchor: String(anchorUnix),
        sub_mode: 'create_after_payment'
      }
    },
    metadata: {
      order_number: orderNum,
      plan: body.plan,
      mode: 'subscription_first_month',
      recurring_price_id: correctedPriceId,
      billing_anchor: String(anchorUnix),
      is_demo: demoCoupon ? 'true' : 'false',
      // 顧客情報をメタに含める (スタッフ通知メール / orders シート用)
      customer_name: (body.customer && body.customer.name) || '',
      customer_phone: (body.customer && body.customer.phone) || '',
      customer_zip: (body.customer && body.customer.zip) || '',
      customer_pref: (body.customer && body.customer.pref) || '',
      customer_address: (body.customer && body.customer.address) || '',
      destinations_json: JSON.stringify([{
        name: (body.customer && body.customer.name) || '',
        phone: (body.customer && body.customer.phone) || '',
        zip: (body.customer && body.customer.zip) || '',
        pref: (body.customer && body.customer.pref) || '',
        address: (body.customer && body.customer.address) || ''
      }])
    }
  };
  if (isSwitch) sessionParams.metadata.switch_from = switchHit.kubun;
  if (applyCoupon && !subSkipCoupon) {
    sessionParams.discounts = [{ coupon: applyCoupon }];
  }
  const params = flattenForm(sessionParams);

  let res = UrlFetchApp.fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'post',
    payload: params,
    headers: { 'Authorization': 'Bearer ' + STRIPE },
    muteHttpExceptions: true
  });
  let data = JSON.parse(res.getContentText());

  // ★ クーポンが原因で失敗した場合は「割引なし」で1回だけ再試行する。
  //   (例: Stripe live に FIRST50 が存在しない/期限切れ) → 決済自体が不能になるのを防ぐ。
  //   満額のまま黙って通さず、Tom に通知して原因(クーポン未整備)を可視化する。
  if (data.error && applyCoupon && /coupon|promotion|discount|no such/i.test(data.error.message || '')) {
    log('subscription_coupon_failed', { coupon: applyCoupon, error: data.error.message, order: orderNum });
    try {
      MailApp.sendEmail({
        to: cfg('STAFF_NOTIFICATION_EMAIL') || 'tomoki@eda-livestock.com',
        subject: '⚠ 定期便クーポン未適用（割引なしで継続）',
        body: '初月50%OFFクーポン "' + applyCoupon + '" が Stripe で適用できませんでした。\n'
            + 'Error: ' + data.error.message + '\n注文: ' + orderNum + '\n\n'
            + '→ Stripe(本番/liveモード) に Coupon "' + applyCoupon + '" (50%OFF・duration=once) が\n'
            + '  存在・有効かを確認してください。今回は割引なし(満額)で Checkout を継続しました。'
      });
    } catch (e2) {}
    delete sessionParams.discounts;
    res = UrlFetchApp.fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'post',
      payload: flattenForm(sessionParams),
      headers: { 'Authorization': 'Bearer ' + STRIPE },
      muteHttpExceptions: true
    });
    data = JSON.parse(res.getContentText());
  }

  if (data.error) throw new Error('Stripe: ' + data.error.message);

  recordPendingOrder(orderNum, data.id, body, null, 0, 'subscription_first_month', subAddonItems);

  return jsonResponse({ ok: true, url: data.url, session_id: data.id, order_number: orderNum });
}

/* ============================================================
   Webhook 後処理: 初月決済成功 → Subscription を生成（毎月20日 anchor）
   ============================================================
   ・Checkout (mode=payment) で初月課金が完了したら finalizeOrder から呼ばれる
   ・customer / payment_method は決済時に保存済み（setup_future_usage='off_session'）
   ・billing_cycle_anchor を翌月20日に設定し、proration_behavior='none' で
     「anchor まで請求書なし、anchor から毎月20日に自動課金」を実現
   ============================================================ */
/* ============================================================
   🔧 診断: Stripe Webhook 登録 URL を確認 (read-only)
   ============================================================ */
function diagWebhooks() {
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) return jsonResponse({ ok:false, error:'STRIPE_SECRET_KEY not set' });
  const res = UrlFetchApp.fetch('https://api.stripe.com/v1/webhook_endpoints?limit=20', {
    method: 'get',
    headers: { 'Authorization': 'Bearer ' + STRIPE },
    muteHttpExceptions: true
  });
  const data = JSON.parse(res.getContentText());
  if (data.error) return jsonResponse({ ok:false, error: data.error.message });
  return jsonResponse({
    ok: true,
    endpoints: (data.data || []).map(function(w){
      return {
        id: w.id,
        url: w.url,
        status: w.status,
        enabled_events: w.enabled_events,
        created: w.created
      };
    })
  });
}

/* ============================================================
   🔧 失敗オーダー遡及修復: Subscription を手動生成
   ============================================================
   ?action=diag_recover_sub&session_id=cs_live_xxxx
   ・既存 Checkout Session から PaymentIntent を取得
   ・PaymentMethod を保存済 Customer に attach
   ・Subscription を billing_cycle_anchor=翌月20日 で作成
   ============================================================ */
/* ============================================================
   GET ?action=diag_subscriptions — Stripe の全サブスクを live 一覧（読み取り専用・課金しない）
   各 sub: status / email / current_period_end(次回課金日) / amount / interval / 既定PM有無。
   テスト顧客 cus_Uake は is_test=true で除外集計。
   🔴 active なのに has_default_pm=false = 次回課金が失敗する＝要対応。
   ============================================================ */
function diagSubscriptions(params) {
  var STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) return jsonResponse({ ok:false, error:'STRIPE_SECRET_KEY not set' });
  var TEST_CUS = 'cus_UakeKnQRLIzK9x';
  var out = [], startingAfter = '', guard = 0;
  do {
    var url = 'https://api.stripe.com/v1/subscriptions?status=all&limit=100'
            + '&expand[]=data.default_payment_method&expand[]=data.customer';
    if (startingAfter) url += '&starting_after=' + startingAfter;
    var res = UrlFetchApp.fetch(url, { method:'get', headers:{ 'Authorization':'Bearer '+STRIPE }, muteHttpExceptions:true });
    var data = JSON.parse(res.getContentText());
    if (data.error) return jsonResponse({ ok:false, error: data.error.message });
    (data.data || []).forEach(function (s) {
      var cust = (s.customer && typeof s.customer === 'object') ? s.customer : null;
      var pm = (s.default_payment_method && typeof s.default_payment_method === 'object') ? s.default_payment_method : s.default_payment_method;
      var custDefaultPm = cust && cust.invoice_settings && cust.invoice_settings.default_payment_method;
      var item = (s.items && s.items.data && s.items.data[0]) || {};
      var price = item.price || {};
      out.push({
        id: s.id,
        status: s.status,
        created: s.created ? new Date(s.created * 1000).toISOString().slice(0, 10) : '',
        first_payment_session: (s.metadata && s.metadata.first_payment_session) || '',
        is_test: (s.customer === TEST_CUS) || (cust && cust.id === TEST_CUS),
        customer_id: cust ? cust.id : s.customer,
        email: cust ? (cust.email || '') : '',
        current_period_end: s.current_period_end ? new Date(s.current_period_end * 1000).toISOString().slice(0, 10) : '',
        cancel_at_period_end: !!s.cancel_at_period_end,
        amount: (price.unit_amount != null) ? price.unit_amount : '',
        interval: price.recurring ? price.recurring.interval : '',
        has_default_pm: !!(pm || custDefaultPm)
      });
    });
    startingAfter = (data.has_more && data.data.length) ? data.data[data.data.length - 1].id : '';
    guard++;
  } while (startingAfter && guard < 10);
  var real = out.filter(function (x) { return !x.is_test; });
  var realActive = real.filter(function (x) { return x.status === 'active' || x.status === 'trialing' || x.status === 'past_due'; });
  var summary = {
    total: out.length,
    test: out.length - real.length,
    real: real.length,
    real_active: realActive.length,
    real_active_no_pm: realActive.filter(function (x) { return !x.has_default_pm; }).length,
    real_past_due: real.filter(function (x) { return x.status === 'past_due' || x.status === 'unpaid'; }).length
  };
  return jsonResponse({ ok:true, summary: summary, real_subs: real });
}

/* GET ?action=diag_cancel_subscription&id=sub_xxx — 指定サブスクを即時キャンセル（Stripe 実解約・書込）。
   二重サブスクの片方を消す等の運用用。id(sub_) 明示必須。 */
function diagCancelSubscription(params) {
  var STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) return jsonResponse({ ok:false, error:'STRIPE_SECRET_KEY not set' });
  var id = params.id || '';
  if (!/^sub_/.test(id)) return jsonResponse({ ok:false, error:'valid subscription id (sub_...) required' });
  var res = UrlFetchApp.fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(id), {
    method: 'delete', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
  });
  var data = JSON.parse(res.getContentText());
  if (data.error) return jsonResponse({ ok:false, error: data.error.message });
  log('subscription_cancelled_manual', { id: id, status: data.status });
  return jsonResponse({ ok:true, id: data.id, status: data.status });
}

function diagRecoverSubscription(params) {
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) return jsonResponse({ ok:false, error:'STRIPE_SECRET_KEY not set' });
  const sessionId = params.session_id;
  if (!sessionId) return jsonResponse({ ok:false, error:'session_id required' });

  // 1. Checkout Session 取得
  const ses_res = UrlFetchApp.fetch('https://api.stripe.com/v1/checkout/sessions/' + sessionId, {
    method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
  });
  const session = JSON.parse(ses_res.getContentText());
  if (session.error) return jsonResponse({ ok:false, step:'get_session', error: session.error.message });

  const meta = session.metadata || {};
  const recurringPriceId = meta.recurring_price_id;
  const billingAnchor = meta.billing_anchor;
  if (!recurringPriceId) return jsonResponse({ ok:false, step:'metadata', error:'recurring_price_id missing from session metadata', meta: meta });
  if (!session.customer) return jsonResponse({ ok:false, step:'session', error:'session.customer is null', session_keys: Object.keys(session) });
  if (!session.payment_intent) return jsonResponse({ ok:false, step:'session', error:'session.payment_intent is null' });

  // 2. 既存 Subscription があるか確認 (重複生成防止)
  const existing_res = UrlFetchApp.fetch(
    'https://api.stripe.com/v1/subscriptions?customer=' + session.customer + '&limit=5',
    { method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true }
  );
  const existing = JSON.parse(existing_res.getContentText());
  if (existing.data && existing.data.length > 0) {
    return jsonResponse({ ok:false, step:'already_exists', subscriptions: existing.data.map(function(s){ return s.id; }) });
  }

  // 3. PaymentIntent から PaymentMethod 取得
  const pi_res = UrlFetchApp.fetch('https://api.stripe.com/v1/payment_intents/' + session.payment_intent, {
    method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
  });
  const pi = JSON.parse(pi_res.getContentText());
  if (pi.error) return jsonResponse({ ok:false, step:'get_pi', error: pi.error.message });
  const paymentMethodId = pi.payment_method;
  if (!paymentMethodId) return jsonResponse({ ok:false, step:'pi', error:'payment_method missing on PI' });

  // 4. Subscription 作成
  // 2026-05-27: Stripe API は billing_cycle_anchor の unix timestamp を直接受け取らなくなった。
  // billing_cycle_anchor_config[day_of_month]=20 で「毎月20日に anchor」を指定。
  const subParams = {
    customer: session.customer,
    'items[0][price]': recurringPriceId,
    proration_behavior: 'none',
    default_payment_method: paymentMethodId,
    'billing_cycle_anchor_config[day_of_month]': '20',
    'metadata[plan]': meta.plan || '',
    'metadata[order_number]': meta.order_number || '',
    'metadata[first_payment_session]': session.id,
    'metadata[mode]': 'subscription_recurring',
    'metadata[recovered_from]': 'diag_recover_sub'
  };

  const sub_res = UrlFetchApp.fetch('https://api.stripe.com/v1/subscriptions', {
    method: 'post', payload: subParams,
    headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
  });
  const sub = JSON.parse(sub_res.getContentText());
  if (sub.error) return jsonResponse({
    ok: false, step: 'create_sub', error: sub.error.message,
    sent_params: subParams
  });

  return jsonResponse({
    ok: true,
    subscription_id: sub.id,
    status: sub.status,
    customer: sub.customer,
    billing_cycle_anchor: sub.billing_cycle_anchor,
    next_invoice_at: sub.current_period_end
  });
}

/* ============================================================
   🔧 orders 重複行クリーンアップ（①3倍課金の後始末）
   ?action=diag_dedupe_orders            … dry-run（集計のみ・削除しない）
   ?action=diag_dedupe_orders&apply=1    … 実削除（同一 session_id の2行目以降を削除）
   ============================================================
   ・Stripe webhook リトライで finalizeOrder が複数回走り、同じ session_id の
     行が orders シートに2行以上できた分を掃除する。
   ・各 session_id の「最初の1行」を残し、それ以降を削除（下から上へ削除＝行ズレ防止）。
   ・session_id が空の行は対象外（手動投入/旧データを誤削除しない）。
   ・apply 前に必ず dry-run で件数を確認すること。
   ============================================================ */
function diagDedupeOrders(params) {
  var apply = params && (params.apply === '1' || params.apply === 'true');
  var sh = ss().getSheetByName('orders');
  if (!sh) return jsonResponse({ ok:false, error:'orders sheet not found' });
  var data = sh.getDataRange().getValues();
  if (data.length < 3) return jsonResponse({ ok:true, dryRun: !apply, duplicates: 0, note: 'no rows to dedupe' });

  var headers = data[0];
  var sidIdx = headers.indexOf('session_id');
  var onIdx  = headers.indexOf('order_number');
  if (sidIdx === -1) return jsonResponse({ ok:false, error:'session_id column not found' });

  var seen = {};
  var dupRows = []; // 1-based シート行番号
  var dupDetail = [];
  for (var i = 1; i < data.length; i++) {
    var sid = data[i][sidIdx];
    if (!sid) continue; // 空 session_id は触らない
    if (seen[sid]) {
      dupRows.push(i + 1);
      dupDetail.push({ row: i + 1, session_id: sid, order: onIdx >= 0 ? data[i][onIdx] : '' });
    } else {
      seen[sid] = true;
    }
  }

  if (!apply) {
    return jsonResponse({
      ok: true, dryRun: true,
      totalRows: data.length - 1,
      uniqueSessions: Object.keys(seen).length,
      duplicates: dupRows.length,
      sample: dupDetail.slice(0, 20),
      note: 'これは集計のみ。実削除は &apply=1 を付けて再実行。'
    });
  }

  // 実削除: 行ズレ防止のため必ず下から上へ
  dupRows.sort(function(a, b){ return b - a; });
  for (var r = 0; r < dupRows.length; r++) {
    sh.deleteRow(dupRows[r]);
  }
  log('diag_dedupe_orders_applied', { removed: dupRows.length });
  return jsonResponse({ ok:true, dryRun:false, removed: dupRows.length, detail: dupDetail.slice(0, 50) });
}

/* ============================================================
   🔧 Webhook URL を更新 (1-shot 操作)
   ?action=diag_update_webhook&webhook_id=we_xxx&new_url=https://...
   ============================================================ */
function diagUpdateWebhook(params) {
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) return jsonResponse({ ok:false, error:'STRIPE_SECRET_KEY not set' });
  if (!params.webhook_id || !params.new_url) {
    return jsonResponse({ ok:false, error:'webhook_id and new_url required' });
  }
  var res = UrlFetchApp.fetch('https://api.stripe.com/v1/webhook_endpoints/' + params.webhook_id, {
    method: 'post',
    payload: { url: params.new_url },
    headers: { 'Authorization': 'Bearer ' + STRIPE },
    muteHttpExceptions: true
  });
  var data = JSON.parse(res.getContentText());
  if (data.error) return jsonResponse({ ok:false, error: data.error.message });
  return jsonResponse({ ok:true, id: data.id, url: data.url, status: data.status });
}

/* ============================================================
   🔧 Checkout Session を PaymentIntent ID で逆引き
   ?action=diag_find_session&payment_intent=pi_xxx
   ============================================================ */
function diagFindSession(params) {
  var STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!params.payment_intent) return jsonResponse({ ok:false, error:'payment_intent required' });
  var res = UrlFetchApp.fetch(
    'https://api.stripe.com/v1/checkout/sessions?payment_intent=' + params.payment_intent + '&limit=5',
    { method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true }
  );
  var data = JSON.parse(res.getContentText());
  if (data.error) return jsonResponse({ ok:false, error: data.error.message });
  return jsonResponse({
    ok: true,
    sessions: (data.data || []).map(function(s){
      return {
        id: s.id, status: s.status, payment_status: s.payment_status,
        customer: s.customer, metadata: s.metadata, amount_total: s.amount_total
      };
    })
  });
}

function createDelayedSubscription(session, meta) {
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) throw new Error('Stripe not configured');
  if (!session.customer) throw new Error('No customer on session');

  /* 🔴 初回が ¥0 のときは PaymentIntent が作られない（2026-09-10）
     Stripe は合計0円の Checkout では PaymentIntent ではなく SetupIntent を作る。
     旧実装は payment_intent が無いと throw していたので、
     「初回1回分無料」で申し込むとカードだけ保存されて定期便が1本も作られない、
     という事故になっていた（切り替え案内を出す前に発見）。
     → PaymentIntent が無ければ SetupIntent からカードを取る。 */
  var paymentMethodId = '';
  if (session.payment_intent) {
    const piRes = UrlFetchApp.fetch('https://api.stripe.com/v1/payment_intents/' + session.payment_intent, {
      method: 'get',
      headers: { 'Authorization': 'Bearer ' + STRIPE },
      muteHttpExceptions: true
    });
    const pi = JSON.parse(piRes.getContentText());
    if (pi.error) throw new Error('PI retrieval: ' + pi.error.message);
    paymentMethodId = pi.payment_method;
  } else if (session.setup_intent) {
    const siRes = UrlFetchApp.fetch('https://api.stripe.com/v1/setup_intents/' + session.setup_intent, {
      method: 'get',
      headers: { 'Authorization': 'Bearer ' + STRIPE },
      muteHttpExceptions: true
    });
    const si = JSON.parse(siRes.getContentText());
    if (si.error) throw new Error('SI retrieval: ' + si.error.message);
    paymentMethodId = si.payment_method;
    log('subscription_zero_first_month', { session: session.id, customer: session.customer });
  } else {
    throw new Error('No payment_intent / setup_intent on session');
  }
  if (!paymentMethodId) throw new Error('No payment_method on intent');

  // (b) 冪等性ガード: 同一顧客に同じ price の active サブスクが既にあれば二重作成しない。
  //     webhook 二重発火で同一定期便サブスクが2本でき二重課金になる事故(ry ¥6,980×2)の再発防止。fail-open。
  try {
    const existRes = UrlFetchApp.fetch(
      'https://api.stripe.com/v1/subscriptions?customer=' + session.customer + '&status=active&limit=20',
      { method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true }
    );
    const exist = JSON.parse(existRes.getContentText());
    if (exist && exist.data && exist.data.length) {
      const dup = exist.data.filter(function (s) {
        return s.items && s.items.data && s.items.data.some(function (it) { return it.price && it.price.id === meta.recurring_price_id; });
      });
      if (dup.length) {
        log('subscription_create_skipped_dup', { customer: session.customer, existing: dup[0].id, order: meta.order_number });
        return dup[0];
      }
    }
  } catch (e) { /* ガード照会失敗時は従来どおり作成 (fail-open) */ }

  // Subscription 作成 (anchor=毎月20日, proration=none, 初回課金なし)
  // 2026-05-27: Stripe 新API仕様により billing_cycle_anchor_config[day_of_month] を使用
  const subParams = {
    customer: session.customer,
    'items[0][price]': meta.recurring_price_id,
    'billing_cycle_anchor_config[day_of_month]': '20',
    proration_behavior: 'none',
    default_payment_method: paymentMethodId,
    'metadata[plan]': meta.plan,
    'metadata[order_number]': meta.order_number,
    'metadata[first_payment_session]': session.id,
    'metadata[mode]': 'subscription_recurring'
  };

  const res = UrlFetchApp.fetch('https://api.stripe.com/v1/subscriptions', {
    method: 'post',
    payload: subParams,
    headers: { 'Authorization': 'Bearer ' + STRIPE },
    muteHttpExceptions: true
  });
  const sub = JSON.parse(res.getContentText());
  if (sub.error) throw new Error('Subscription create: ' + sub.error.message);

  log('subscription_created_delayed', {
    subscription_id: sub.id,
    customer: session.customer,
    anchor: meta.billing_anchor,
    plan: meta.plan,
    order: meta.order_number
  });

  return sub;
}

/* ============================================================
   POST: LINE Messaging API Webhook（友だち追加 / メッセージ / postback）
   ============================================================
   ・LINE は ?action= を付けず body={ destination, events:[...] } を送る。
   ・friend追加(follow) → 歓迎メッセージ push ＋ customers に会員行を自動作成。
     これが無いと「新規が友だち追加しても会員化されない/連携導線が出ない」状態になる。
   ・前提: LINE Developers Console (Messaging APIチャネル) の Webhook URL を
     この GAS の /exec に向け、Webhookの利用を ON にする（Tom 側設定）。
   ・制約: GAS は x-line-signature ヘッダを読めないため署名検証は不可。
     follow は金銭フローではない(顧客行作成+自分宛pushのみ)ため許容。
   ============================================================ */
function handleLineWebhook(body) {
  try {
    var events = (body && body.events) || [];
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var type = ev && ev.type;
      if (type === 'follow') {
        handleLineFollow_(ev);
      } else if (type === 'unfollow') {
        handleLineUnfollow_(ev);
      } else if (type === 'message') {
        // 友だち追加後にメッセージが来ても無言にならないよう簡易応答（連携導線を案内）
        try {
          var liffId = cfg('LIFF_ID', '1657458587-mz1dR9e6');
          replyLineMessage_(ev.replyToken,
            'お問い合わせありがとうございます。\n' +
            'マイページ（ご注文・配送状況の確認）はこちら:\n' +
            'https://liff.line.me/' + liffId + '/mypage.html');
        } catch (e1) {}
      }
    }
  } catch (e) {
    log('line_webhook_error', { error: e.message });
  }
  // LINE には常に 200 を返す（Verify ボタンの空イベントもここを通る）
  return jsonResponse({ ok: true });
}

/* friend追加: line_uid で customers を引き、無ければ会員行を作成して歓迎 push */
function handleLineFollow_(ev) {
  var uid = ev.source && ev.source.userId;
  if (!uid) return;

  var profile = getLineProfile_(uid) || {};
  var displayName = profile.displayName || '';

  var sh = sheet('customers', ['customer_id','email','name','phone','first_order','last_order','total_spent','order_count','line_uid','line_name','linked_at']);
  var data = sh.getDataRange().getValues();
  var headers = data[0];
  function ensureCol(name) {
    var idx = headers.indexOf(name);
    if (idx === -1) { idx = headers.length; sh.getRange(1, idx + 1).setValue(name); headers.push(name); }
    return idx;
  }
  var lineIdx     = ensureCol('line_uid');
  var nameIdx     = ensureCol('name');
  var lineNameIdx = ensureCol('line_name');
  var linkedAtIdx = ensureCol('linked_at');
  var sourceIdx   = ensureCol('source');

  // 既存 line_uid → 表示名だけ更新して終了（重複作成しない）
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][lineIdx]) === String(uid)) {
      if (displayName) sh.getRange(i + 1, lineNameIdx + 1).setValue(displayName);
      // ブロック後に再追加された人の「ブロック」印を外す (印が残ると永久にブロック中扱いになる)
      if (String(data[i][sourceIdx]) === 'ブロック') sh.getRange(i + 1, sourceIdx + 1).setValue('LINE友だち追加');
      log('line_follow_existing', { uid: uid });
      sendLinePush(uid, [buildFollowWelcomeMessage(displayName)]);
      return;
    }
  }

  // 新規 → 会員行作成（購入0・LINEのみ会員）
  var row = new Array(headers.length).fill('');
  row[headers.indexOf('customer_id')] = Utilities.getUuid();
  row[nameIdx]     = displayName;
  row[lineIdx]     = uid;
  row[lineNameIdx] = displayName;
  row[linkedAtIdx] = new Date();
  row[sourceIdx]   = 'LINE友だち追加';
  row[headers.indexOf('total_spent')] = 0;
  row[headers.indexOf('order_count')] = 0;
  sh.appendRow(row);
  log('line_follow_new', { uid: uid, name: displayName });

  sendLinePush(uid, [buildFollowWelcomeMessage(displayName)]);
}

/* unfollow（ブロック）: source 列にタグを残す（行は消さない） */
function handleLineUnfollow_(ev) {
  var uid = ev.source && ev.source.userId;
  if (!uid) return;
  try {
    var sh = ss().getSheetByName('customers');
    if (!sh) return;
    var data = sh.getDataRange().getValues();
    var headers = data[0];
    var lineIdx = headers.indexOf('line_uid');
    var srcIdx = headers.indexOf('source');
    if (lineIdx === -1) return;
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][lineIdx]) === String(uid)) {
        if (srcIdx >= 0) sh.getRange(i + 1, srcIdx + 1).setValue('ブロック');
        break;
      }
    }
  } catch (e) { log('line_unfollow_error', { error: e.message }); }
}

/* LINE プロフィール取得（Messaging API・LINE_CHANNEL_TOKEN 必須） */
function getLineProfile_(uid) {
  var token = cfg('LINE_CHANNEL_TOKEN');
  if (!token) return null;
  try {
    var res = UrlFetchApp.fetch('https://api.line.me/v2/bot/profile/' + uid, {
      method: 'get', headers: { 'Authorization': 'Bearer ' + token }, muteHttpExceptions: true
    });
    if (res.getResponseCode() === 200) return JSON.parse(res.getContentText());
  } catch (e) { log('get_line_profile_error', { error: e.message }); }
  return null;
}

/* reply（応答トークン使用・LINE_CHANNEL_TOKEN 必須） */
function replyLineMessage_(replyToken, text) {
  var token = cfg('LINE_CHANNEL_TOKEN');
  if (!token || !replyToken) return;
  try {
    UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'post', contentType: 'application/json',
      headers: { 'Authorization': 'Bearer ' + token },
      payload: JSON.stringify({ replyToken: replyToken, messages: [{ type: 'text', text: text }] }),
      muteHttpExceptions: true
    });
  } catch (e) { log('line_reply_error', { error: e.message }); }
}

/* 友だち追加の歓迎メッセージ（マイページ＝LIFF・購入連携＝LIFF の2導線） */
function buildFollowWelcomeMessage(customerName) {
  var liffId = cfg('LIFF_ID', '1657458587-mz1dR9e6');
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  return {
    type: 'flex',
    altText: '友だち追加ありがとうございます — 江田畜産',
    contents: {
      type: 'bubble',
      body: {
        type: 'box', layout: 'vertical', spacing: 'md',
        contents: [
          { type: 'text', text: '友だち追加ありがとうございます🐂', weight: 'bold', size: 'md', color: '#0F3D2E', wrap: true },
          { type: 'text', text: greeting + '、江田畜産の公式LINEへようこそ。ご注文状況の確認・発送のお知らせ・会員限定のご案内をお届けします。', size: 'sm', color: '#666666', wrap: true }
        ]
      },
      footer: {
        type: 'box', layout: 'vertical', spacing: 'sm',
        contents: [
          { type: 'button', style: 'primary', color: '#0F3D2E', height: 'sm',
            action: { type: 'uri', label: 'マイページを開く', uri: 'https://liff.line.me/' + liffId + '/mypage.html' } },
          { type: 'button', style: 'link', height: 'sm',
            action: { type: 'uri', label: 'ご購入歴を連携する', uri: 'https://liff.line.me/' + liffId + '/line-link.html' } }
        ]
      }
    }
  };
}

/* ============================================================
   POST: stripe_webhook  (⚡ 非同期キュー方式 2026-06-05)
   ------------------------------------------------------------
   旧実装は「受信 → Stripe再照会 → finalizeOrder(メール2通/在庫/Lock最大30s)
   → 200」を同期実行していたため応答に十数秒かかり、Stripe のタイムアウトを
   超えて全配信が失敗扱い → 9日連続失敗で 2026-06-05 にエンドポイント自動停止。
   対策: 受信したら webhook_queue に積んで【即 200】を返す。重い処理と
   Stripe 再照会による実在検証は 1分毎の time-trigger processWebhookQueue()
   が裏で実行する。受信応答はシート追記1回のみ＝1秒未満でタイムアウト根治。
   ============================================================ */
var WEBHOOK_QUEUE_HEADERS = ['received_at','event_id','type','raw_json','status','attempts','processed_at','error'];

function handleStripeWebhook(e) {
  const raw = (e && e.postData && e.postData.contents) || '';

  let event;
  try { event = JSON.parse(raw); } catch (err) {
    return jsonResponse({ ok:false, error: 'Invalid JSON' });
  }

  const evId = event && event.id;
  const evType = (event && event.type) || '';

  // Stripe の event 形式だけ受理（実在検証は処理時に再照会で行う）。
  // 形式不正は 200 で静かに捨てる（ここで ok:false を返すと Stripe が無駄にリトライする）。
  if (!evId || String(evId).indexOf('evt_') !== 0) {
    log('stripe_webhook_bad_event', { id: evId, type: evType });
    return jsonResponse({ received: true, ignored: 'bad_event' });
  }

  // キューに積む（重複は処理時に event_id 単位で吸収するので、受信は無条件 append＝最速）
  try {
    const q = sheet('webhook_queue', WEBHOOK_QUEUE_HEADERS);
    q.appendRow([ new Date(), evId, evType, String(raw).slice(0, 45000), 'pending', 0, '', '' ]);
  } catch (qe) {
    // 積めなかった時だけ ok:false(=2xx以外) を返して Stripe にリトライさせ、取りこぼしを防ぐ
    log('stripe_webhook_enqueue_error', { id: evId }, { error: qe.message });
    return jsonResponse({ ok:false, error: 'enqueue failed' });
  }

  log('stripe_webhook_queued', { id: evId, type: evType });
  return jsonResponse({ received: true });   // ⚡ 即 200（Stripe のタイムアウト回避）
}

/* ============================================================
   ⚙ 1分毎の time-trigger が呼ぶ: webhook_queue の pending を検証→処理（重い処理はここ）
   ・event_id 単位の冪等(Stripe リトライ重複を吸収)
   ・Stripe 再照会で実在検証してから本処理 → 偽造を弾く
   ・失敗は最大5回まで pending のまま再試行、超えたら failed
   ============================================================ */
function processWebhookQueue() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;   // 多重起動防止。取れなければ次回 trigger に任せる
  try {
    const q = sheet('webhook_queue', WEBHOOK_QUEUE_HEADERS);
    const data = q.getDataRange().getValues();
    if (data.length < 2) return;
    const H = data[0];
    const cId = H.indexOf('event_id'), cType = H.indexOf('type'), cRaw = H.indexOf('raw_json'),
          cStatus = H.indexOf('status'), cAtt = H.indexOf('attempts'),
          cProc = H.indexOf('processed_at'), cErr = H.indexOf('error');

    // event_id 単位の冪等: 既に done のイベントは再処理しない
    const doneIds = {};
    for (let i = 1; i < data.length; i++) {
      if (data[i][cStatus] === 'done') doneIds[data[i][cId]] = true;
    }

    const MAX_PER_RUN = 50;            // 6分制限対策。通常は数件
    let processed = 0;
    for (let i = 1; i < data.length && processed < MAX_PER_RUN; i++) {
      if (data[i][cStatus] !== 'pending') continue;
      const row = i + 1;
      const evId = data[i][cId];

      if (doneIds[evId]) {             // 同一イベント処理済み → skip(冪等)
        q.getRange(row, cStatus + 1).setValue('done');
        q.getRange(row, cErr + 1).setValue('dup-skip');
        continue;
      }

      const attempts = Number(data[i][cAtt] || 0) + 1;
      q.getRange(row, cAtt + 1).setValue(attempts);

      let verified = null;
      try {
        verified = verifyStripeEvent_(evId, data[i][cRaw]);
      } catch (verr) {
        q.getRange(row, cErr + 1).setValue('verify_err: ' + String(verr.message).slice(0, 200));
      }

      if (!verified) {                 // 偽造 or 一時的な検証失敗
        if (attempts >= 5) {
          q.getRange(row, cStatus + 1).setValue('failed');
          log('webhook_queue_verify_failed', { id: evId, attempts: attempts });
        }
        continue;                      // pending のまま次回再試行（上限5回）
      }

      try {
        dispatchWebhookEvent_(verified);
        doneIds[evId] = true;
        q.getRange(row, cStatus + 1).setValue('done');
        q.getRange(row, cProc + 1).setValue(new Date());
        processed++;
      } catch (err) {
        log('webhook_queue_dispatch_error', { id: evId, type: data[i][cType] }, { error: err.message });
        q.getRange(row, cErr + 1).setValue(String(err.message).slice(0, 300));
        if (attempts >= 5) q.getRange(row, cStatus + 1).setValue('failed');
      }
    }
  } finally {
    lock.releaseLock();
  }
}

/* event.id を Stripe に再照会して実在検証。200 のときだけ取得データ(=正)を返す。
   鍵未設定時は後方互換で raw を信頼（live 運用では鍵必須）。401(鍵不正)/404(偽造)→null。 */
function verifyStripeEvent_(evId, rawFallback) {
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) { try { return JSON.parse(rawFallback); } catch (e) { return null; } }
  if (!evId || String(evId).indexOf('evt_') !== 0) return null;
  const vr = UrlFetchApp.fetch('https://api.stripe.com/v1/events/' + evId, {
    method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
  });
  if (vr.getResponseCode() === 200) return JSON.parse(vr.getContentText());
  return null;
}

/* 検証済みイベントを種類別ハンドラへ振り分け（旧 switch を関数化） */
function dispatchWebhookEvent_(verified) {
  switch (verified.type) {
    case 'checkout.session.completed':    return finalizeOrder(verified.data.object);
    case 'customer.subscription.created': return logSubscriptionCreated(verified.data.object);
    case 'customer.subscription.deleted': return logSubscriptionCancelled(verified.data.object);
    case 'invoice.payment_succeeded':     return logInvoicePaid(verified.data.object);
    default:                              return null;   // 未対応 type は無視
  }
}

/* 🔧 デプロイ後に1回だけ実行: processWebhookQueue の1分毎トリガーを登録（重複登録防止）。
   GAS エディタでこの関数を選んで Run する（裏で処理を回すために必須・1回だけ）。 */
/* ============================================================
   🚚 発送リマインド（着日基準・2026-08 田崎指示で「入金からN日」方式を刷新）
   ------------------------------------------------------------
   狙い: 「入金から2日で発送漏れアラート」だと、お届け希望日が先の注文でも即鳴り、
   逆に希望日直前でも輸送日数を織り込めず“間に合わない”。→ お届け着日(T)から逆算して
   「明日発送してください」を出す方式に変更。

   着日 T の決め方（お届け先ごと）:
     ・希望日あり … destinations[].delivery.date（無ければ注文共通 delivery_date）。buffer=1日
     ・希望日なし … 最短お届け日＝注文日+3日（checkout の min=+3 と一致）。buffer=0日
   地域（宮崎発ヤマト実測・県庁所在地基準）:
     ・西日本＝翌日着（近畿・中国・四国・九州の22県）→ 輸送1日
     ・東日本＝翌々日着（東海以東＋北海道＋沖縄本島の25県）→ 輸送2日（不明県も東扱い＝長い方で安全）
   発送すべき日  shipDeadline = T − 輸送日数 − buffer
   「明日発送」日 alertDay     = shipDeadline − 1
     → 希望日あり: 東=T−4 / 西=T−3（1日余裕で前日着）
     → 希望日なし: 東=T−3 / 西=T−2（最短日はギリギリなので余裕0でジャスト着）
   毎朝8時トリガーで today>=alertDay かつ未発送を検知（＝発送するまで鳴り続ける安全網）。
   定期便(mode=subscription*)は毎月1日発送の別運用のため従来どおり対象外。
   ============================================================ */
// 宮崎発ヤマト「翌日着」＝西日本の22県（これ以外＝東日本＝翌々日着。空欄/不明も東扱い）。
var WEST_NEXTDAY_PREFS = [
  '福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県',   // 九州
  '岡山県','広島県','鳥取県','島根県','山口県',                     // 中国
  '徳島県','香川県','愛媛県','高知県',                             // 四国
  '大阪府','兵庫県','京都府','滋賀県','奈良県','和歌山県'            // 近畿（三重は東海=翌々日=東）
];
// JST暦日を整数(日番号)へ。Date型と 'YYYY-MM-DD' 文字列で同じ基準に揃える。
function _jstDayNum(d) { return Math.floor((d.getTime() + 9 * 3600000) / 86400000); }
function _ymdDayNum(s) {
  var m = String(s || '').slice(0, 10).replace(/\//g, '-').split('-');
  if (m.length < 3 || !m[0] || !m[1] || !m[2]) return null;
  var n = Date.UTC(+m[0], +m[1] - 1, +m[2]);
  return isNaN(n) ? null : Math.floor(n / 86400000);
}
function _dayNumLabel(n) {
  var d = new Date(n * 86400000); // UTC正午境界ではなくUTC 0時＝_ymdDayNum/_jstDayNumと整合
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '(' + ['日','月','火','水','木','金','土'][d.getUTCDay()] + ')';
}

/* ============================================================
   📅 お客様にお伝えする「発送予定日」（2026-09-01 田崎さん決定）
   ------------------------------------------------------------
   決め方（地域別・東西で1日ずらす）:
     ・お届け希望日あり … 希望日(T)の輸送日数＋1日前に発送 → 西=T−2 / 東=T−3
     ・希望日なし(最短) … 起点日+3日に着くように発送       → 西=起点+2 / 東=起点+1
   輸送日数は宮崎発ヤマト実測（WEST_NEXTDAY_PREFS の22県=翌日着 / それ以外=翌々日着。
   空欄・不明は東扱い＝長い方で安全）＝ 社内アラート alertUnshippedOrders と同じ地図を共有。
   起点日: カード決済＝注文日 / 銀行振込＝入金を確認した日。
           未入金のうちは日付を一切出さない（嘘の予定日を言わないため・田崎さん決定）。
   お届け先が複数のときは「一番早く出す日」を1つだけ伝える。
   過去日になったら本日へ丸める（振込確認が遅れた等）。
   🔴 希望日ありの1日(ETA_WISH_BUFFER_DAYS)は、社内アラート alertUnshippedOrders の buffer と
      同じもの＝「お客様にお伝えする日」と「社内が実際に発送する日」を一致させるため
      （2026-09-01 田崎さん決定）。片方だけ動かすと、伝えた日と実際の発送日がまたズレる。
      着日は伝票(b2Rows_ のお届け予定日)で指定しているので、早く出しても受け取り日は変わらない。
   ============================================================ */
/* 希望日ありのときに前倒しする日数。社内アラートの buffer と必ず同じ値にすること。 */
var ETA_WISH_BUFFER_DAYS = 1;
function shipEtaTransitDays_(pref) {
  return WEST_NEXTDAY_PREFS.indexOf(String(pref || '').trim()) >= 0 ? 1 : 2;   // 西=翌日着 / 東・不明=翌々日着
}

/* 発送予定日を日番号で返す。null = 出せない（配送対象の宛先なし／起点日不明）。 */
function shipEtaDayNum_(destinations, orderWishYmd, baseDayNum) {
  var dests = (destinations || []).filter(function (a) { return a && Array.isArray(a.items) && a.items.length > 0; });
  if (!dests.length) return null;                                   // ギフト差出人のみ等＝発送物なし
  var orderWish = _ymdDayNum(orderWishYmd);                         // 注文共通の希望日（宛先ごとが無いとき）
  var today = _jstDayNum(new Date());
  var best = null;
  dests.forEach(function (a) {
    var wish = _ymdDayNum((a.delivery || {}).date) || orderWish;
    var T = wish || (baseDayNum != null ? baseDayNum + 3 : null);    // 希望日なし＝最短(起点+3日着・checkout の min と一致)
    if (T == null) return;
    var buffer = wish ? ETA_WISH_BUFFER_DAYS : 0;                    // 希望日は1日前倒し(社内と同じ) / 最短は余裕0
    var ship = T - shipEtaTransitDays_(a.pref) - buffer;
    if (best === null || ship < best) best = ship;                   // 複数宛先は一番早い発送日
  });
  if (best === null) return null;
  return best < today ? today : best;
}

/* 「9月5日（金）」。通知・マイページの表記をこの1本に統一する。 */
function shipEtaLabel_(dayNum) {
  if (dayNum == null) return '';
  var d = new Date(dayNum * 86400000);
  return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日（' + ['日','月','火','水','木','金','土'][d.getUTCDay()] + '）';
}
/* 'YYYY-MM-DD'。マイページへ機械可読で渡す用。 */
function shipEtaYmd_(dayNum) {
  if (dayNum == null) return '';
  var d = new Date(dayNum * 86400000);
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}

/* orders の1行(オブジェクト)から発送予定日。マイページ・入金確認通知の共通入口。
   出さない条件: 定期便(別運用) / 未入金(嘘になる) / 伝票発行済み(実際の発送案内に切り替わる)。 */
function shipEtaForOrderRow_(o) {
  try {
    if (!o) return null;
    if (String(o.mode || '').indexOf('subscription') === 0) return null;
    if (String(o.payment_status || '').toLowerCase() !== 'paid') return null;
    if (String(o.tracking_number || '').trim()) return null;
    var ds; try { ds = JSON.parse(o.destinations_json || '[]'); } catch (e) { ds = []; }
    var base = o.paid_at   ? _jstDayNum(new Date(o.paid_at))
             : o.placed_at ? _jstDayNum(new Date(o.placed_at)) : null;
    return shipEtaDayNum_(ds, o.delivery_date, base);
  } catch (e) { return null; }
}

/* dryRun=true でメール送信せず本文だけ返す（?action 経由の下見/デバッグ用・Tomの diag_bank_reminders と同様）。 */
function alertUnshippedOrders(dryRun) {
  try {
    var sh = sheet('orders');
    var data = sh.getDataRange().getValues();
    if (data.length < 2) return 'no_orders';
    var headers = data[0];
    var get = function (row, name) { var k = headers.indexOf(name); return k >= 0 ? row[k] : ''; };
    var todayNum = _jstDayNum(new Date());
    var hits = [];
    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      var ps = String(get(row, 'payment_status') || '').toLowerCase();
      if (ps !== 'paid') continue;                                    // 入金済のみ（未入金/その他は対象外）
      if (String(get(row, 'tracking_number') || '').trim()) continue; // 発送済(伝票あり)は対象外
      var em = String(get(row, 'customer_email') || '').toLowerCase();
      if (em.indexOf('@eda-livestock.com') >= 0) continue;            // 社内/テスト除外
      if (String(get(row, 'mode') || '').indexOf('subscription') === 0) continue; // 定期便は別運用
      var placed = get(row, 'placed_at');
      var placedNum = placed ? _jstDayNum(new Date(placed)) : null;
      var orderDate = _ymdDayNum(get(row, 'delivery_date'));          // 注文共通の希望日（フォールバック）
      var ds; try { ds = JSON.parse(get(row, 'destinations_json') || '[]'); } catch (e) { ds = []; }
      var dests = ds.filter(function (a) { return a && Array.isArray(a.items) && a.items.length > 0; });
      if (!dests.length) continue;                                    // 配送対象明細なし（ギフト差出人等）は対象外
      dests.forEach(function (a) {
        var pref = String(a.pref || '').trim();
        var isWest = WEST_NEXTDAY_PREFS.indexOf(pref) >= 0;           // 空欄/不明は false＝東（長い方で安全）
        var transit = isWest ? 1 : 2;                                 // 西=翌日着 / 東=翌々日着
        // 着日 T：希望日（宛先→注文共通）。無ければ 最短＝注文日+3。
        var wishNum = _ymdDayNum((a.delivery || {}).date) || orderDate;
        var hasWish = !!wishNum;
        var T = hasWish ? wishNum : (placedNum != null ? placedNum + 3 : null);
        if (T == null) return;                                        // 着日を確定できない（placed も希望日も無い）
        var buffer = hasWish ? ETA_WISH_BUFFER_DAYS : 0;              // 希望日は1日余裕 / 最短日は余裕0
                                                                      //   お客様へ伝える発送予定日と同じ定数を使う（片方だけズラさない）
        var shipDeadline = T - transit - buffer;                      // この日までに発送
        var alertDay = shipDeadline - 1;                              // 「明日発送」を出す日
        if (todayNum < alertDay) return;                             // まだ早い（希望日が先＝鳴らさない）
        var untilShip = shipDeadline - todayNum;                      // 発送期限まで（日）
        var status = untilShip >= 1 ? '🚚 明日発送' : (untilShip === 0 ? '🚨 本日発送' : '🔴 発送期限超過(' + (-untilShip) + '日遅れ)');
        hits.push({
          on: get(row, 'order_number'), name: a.name || get(row, 'customer_name'),
          region: isWest ? '西' : '東', pref: pref, wish: hasWish,
          arrive: T, ship: shipDeadline, until: untilShip, status: status,
          items: a.items.map(function (it) { return (it.title || '') + (it.variant ? ' ' + it.variant : '') + (it.qty ? '×' + it.qty : ''); }).join(' / ')
        });
      });
    }
    if (!hits.length) { if (!dryRun) log('unshipped_alert', { count: 0 }); return 'none'; }
    hits.sort(function (a, b) { return a.ship - b.ship; });           // 期限が近い/超過を上に
    var overdue = hits.filter(function (h) { return h.until < 0; }).length;
    var body = '【発送リマインド】着日から逆算して「そろそろ発送」の注文が ' + hits.length + ' 件あります' +
      (overdue ? '（うち発送期限超過 ' + overdue + ' 件）' : '') + '。\n' +
      '※東日本=翌々日着・西日本=翌日着で計算。希望日ありは1日余裕、希望日なしは最短(注文+3日)着で算出。\n\n';
    hits.forEach(function (h) {
      body += '・' + h.on + '（' + (h.name || '') + '）' + h.status + '\n' +
        '   ' + h.region + '日本[' + (h.pref || '?') + '] / 着日 ' + _dayNumLabel(h.arrive) +
        '（' + (h.wish ? '希望日' : '最短') + '）→ 発送期限 ' + _dayNumLabel(h.ship) + '\n' +
        '   ' + h.items + '\n\n';
    });
    body += 'STAFFポータルで発送処理してください: https://www.eda-livestock.com/staff.html\n';
    var subject = (overdue ? '🔴' : '🚚') + '【発送リマインド ' + hits.length + '件】' + (overdue ? '期限超過' + overdue + '件あり' : '着日から逆算');
    if (dryRun) return body;
    var to = cfg('STAFF_NOTIFICATION_EMAIL') || 'backoffice@eda-livestock.com';
    MailApp.sendEmail({ to: to, subject: subject, body: body });
    log('unshipped_alert', { count: hits.length, overdue: overdue, orders: hits.map(function (h) { return h.on; }) });
    return 'alerted:' + hits.length;
  } catch (e) { log('unshipped_alert_error', { error: e.message }); return 'error:' + e.message; }
}

/* 毎朝8時に未発送アラートを実行する日次トリガーを設置（冪等）。1回だけ実行すればよい。 */
function setupUnshippedAlertTrigger() {
  var ts = ScriptApp.getProjectTriggers();
  for (var i = 0; i < ts.length; i++) {
    if (ts[i].getHandlerFunction() === 'alertUnshippedOrders') return 'already_exists';
  }
  ScriptApp.newTrigger('alertUnshippedOrders').timeBased().everyDays(1).atHour(8).create();
  return 'created';
}

/* ============================================================
   📋 自動化一覧スプレッドの自動更新 (2026-08-01 田崎要望)
   公式LINE/ECの自動処理を「誰が見ても分かる」言葉で1枚のスプレッドに保つ。
   新しい自動化を足したら AUTOMATION_REGISTRY に1行足すだけ→毎朝6時に自動反映。
   書き出し先=Drive作成のシート(所有 r.tasaki@)。setupは r.tasaki@ で実行すること。
   ============================================================ */
var AUTOMATION_CATALOG_SHEET_ID = '189axg2iFwQcZn6hNc64QJnag8lB_nn4MqCuvdGR2xXo';
// 書き換える対象タブ。ここ以外のタブ（EC変更点/公式LINE変更点/GitHub 等）には一切触れない。
var AUTOMATION_CATALOG_TAB_NAME = '自動化一覧';
// [分類, 機能, いつ動く, 状態, 何をする]。
// 状態=稼働中/停止中(オフ)/手動/未反映/未設置/エラー/裏方。
// 分類=公式LINE(お客様のLINEに届くもの)/EC(サイト・注文まわり)/社内シート(スタッフ用の集計・通知)。
var AUTOMATION_REGISTRY = [
  ['EC', 'マイページの定期便セルフ操作（スキップ・一時停止・プラン変更・商品追加・隔月・解約）', 'お客様がボタンを押した時', '稼働中', 'マイページの定期便タブから、お客様自身が「次回をスキップ／取り消し」「一時停止／再開」「プラン変更」「次回分に商品追加（通常商品のみ・全品5%オフ）」「隔月に変更／毎月に戻す」「解約」を操作できる。押すと画面の表示（次回お届け日・ステータス・プラン名・お届けサイクル）がその場で変わり、backoffice@ へ通知メールが飛び、本番EC注文DBの「subscription_actions」タブに1行記録される。※旧カート(WIX/Shopify)のご契約の方だけは、この通知の代わりに下の「旧カートのお客様の定期便操作を担当へ通知」が1通飛ぶ(2026-12-10)。お届けは毎月1日で計算し、スキップは1回ぶん翌月へ送る。解約は毎月19日以降のお申し出なら翌月のお届けをもって終了、18日までは即終了。2026-09-07追加'],
  ['EC', '旧カート(WIX/Shopify)のお客様の定期便操作を担当へ通知', 'お客様がボタンを押した時', '稼働中', 'マイページの定期便ボタンは、カートに関係なく「定期便マスター」タブに載っている方全員に出る。ところが旧カート(WIX/Shopify)のご契約は、押されても実際の課金・発送には連動しない。そこで旧カートの方が「次回をスキップ／一時停止／隔月に変更／次回分に商品追加／解約」を押したときだけ、担当1人（Code.gs の LEGACY_CART_ALERT_TO。既定 r.tasaki@）へ「手で処理が必要です」と書いたメールを1通送る。このときは従来のスタッフ通知は出さず、新しい1通だけにする（新ECのご契約は従来どおり）。同じ方の同じ操作は10分に1通。プラン変更は対象外（新ECの新プランへ移るため）。送信の控えは本番EC注文DBの「旧カート通知ログ」タブに1行残る（2026-12-11）。2026-12-10追加'],
  ['EC', '旧カート(WIX/Shopify)のお客様のLINE連携を担当へ通知', 'LINE連携した瞬間', '稼働中', '旧カート(WIX/Shopify)のご契約の方がLINE連携を済ませたとき、担当1人（上と同じ LEGACY_CART_ALERT_TO）へ1通送る。「この方のマイページ操作は実契約に連動しません」という注意書き付き。初めて連携したときだけで、連携し直しでは鳴らない。送信の控えは本番EC注文DBの「旧カート通知ログ」タブに1行残る（2026-12-11）。2026-12-10追加'],
  ['EC', '定期便の操作をStripeの請求にも反映', 'お客様がボタンを押した時', '稼働中', '上のセルフ操作に合わせて、実際のStripeの請求も自動で変える。一時停止＝請求停止／再開＝請求再開／スキップ＝次回請求日を1ヶ月後ろへ／取り消し＝1ヶ月戻す／プラン変更＝価格の切替／解約＝即時または期末で解約。安全スイッチは本番EC注文DBの「定期便_決済連動」タブ（B2）。off=何もしない／test=B3に書いたメールの人だけ／on=全員。2026-09-07に on で稼働開始。結果は通知メールの末尾に「Stripe: 〜」として必ず残る'],
  ['公式LINE', '買った人を自動でLINE連携', '注文された瞬間', '稼働中', 'LINE経由で買った人のLINEと注文を自動でひも付け（次から個別に連絡できる）'],
  ['公式LINE', '連携で10%OFFクーポンを配布', 'LINE連携した瞬間', '稼働中', '連携してくれた人に割引クーポンを自動で送る'],
  ['公式LINE', '発送をLINEでお知らせ', '発送処理した時', '稼働中', '「発送しました＋お届け予定日」をLINEに自動送信（未連携の人にはメール）'],
  ['公式LINE', 'お誕生日当日のお祝いメッセージ', '毎日 朝9時', '稼働中', 'マイページで誕生日を登録されたお客様に、その日の朝「お誕生日おめでとうございます」を1通お送りする。あわせて「今月中のご注文に赤身ステーキをお入れします（定期便の方は今月のお届けに自動で）」をご案内する。LINE連携済みの方はLINE、未連携の方はメール（発送通知と同じ振り分け）。同じ方に同じ年は二度送らない。2月29日生まれの方は平年は2月28日に送る。2026-09-07 に送信開始（スイッチ BIRTHDAY_MSG_ENABLED＝ON）。止めたいときは setBirthdayMsgOff を実行。送信の記録は本番EC注文DBの「誕生日メッセージ_送信ログ」タブ。2026-09-07追加'],
  ['社内シート', '定期便のお客様に印をつける', '毎日 朝7時', '稼働中', '本番EC注文DBの「顧客」タブに「定期便」列、「注文」タブに「定期便のお客様」列を自動で作り、定期便をご利用中の方の行に「定期便」と書く。定期便かどうかは「定期便マスターの状態=有効（手管理の名簿。旧サイトからのお客様はここにしか居ない）」と「新ECで定期便のご注文がある」の両方を見て、どちらかに当たれば定期便として扱う。管理画面の注文一覧・発送画面にも同じ判定で「🔁 定期便の方」と出る。単品でご注文された定期便のお客様にも印が付く（梱包時の取り違えを防ぐため）。2026-09-07追加'],
  ['EC', '誕生日プレゼントは月に1回だけ（早い方で渡す）', '発送処理した時', '稼働中', 'お誕生日の月に赤身ステーキをお入れするのは、お一人その月に1回まで。定期便の方が同じ月に単品でも買われた場合に2つ渡ってしまうのを防ぐ。先に発送した箱に入れる決まりで、発送を記録した時点で本番EC注文DBの「誕生日特典_付与ログ」タブに1行残る。同じ月の2件目以降の発送画面は「今月はお渡し済みです。この箱には入れないでください」というグレーの表示に変わる。2026-09-07追加'],
  ['EC', '誕生日プレゼントを「この方に次の1回だけ」渡す指定', 'お客様がご注文した時', '稼働中', 'お誕生月が過ぎてしまった方に、日ごろのお礼として次のご注文で赤身ステーキとお手紙をお入れするための名簿。本番EC注文DBの「誕生日特典_手動付与」タブにメールを1行足すと、その方の次のご注文の発送画面に🎂の同梱指示とお手紙ボタンが出る。発送を記録した時点で「誕生日特典_付与ログ」に入り、名簿の状態が自動で「済」になる＝1回きり。誕生日の日付を書き換える運用はしない。2026-09-09追加'],
  ['EC', '発送予定日のお知らせ', '注文が確定した時／振込は入金確認した時', '稼働中', 'ご注文後すぐ「◯月◯日に発送予定です」をお知らせ（LINE連携済みはLINE・未連携はメール）。マイページの発送準備中カードにも同じ日付を表示。お届け希望日ありは希望日から逆算して1日前倒し（西日本2日前・東日本3日前＝社内の発送リマインドと同じ日）、最短は起点日+3日に着くよう逆算（西日本は起点+2日・東日本は起点+1日）。銀行振込は入金確認まで日付を出さない'],
  ['公式LINE', '一斉配信', 'あなたが送信した時', '手動（自動ではない）', 'LINEの友だち全員やセグメントへ配信。人が押して送る'],
  ['公式LINE', 'かご落ちのLINE催促', '1時間ごと', '稼働中', 'カートに入れて離脱した人へLINEで催促。購入済みの人には送らないよう修正済み'],
  ['公式LINE', '初回クーポン10%OFFの配布と「残り1日」リマインド', '配布=指定日時に1回／リマインド=毎日18時（締切前日だけ実際に送る）', '稼働中', 'LINE連携済みで一度も買っていない人へ、個別トークで①「残り◯日」の配布 ②締切前日の「残り1日」を送る。本文末尾に送信時点の人気商品を3件自動で並べる（定期便・会員限定は除外）。締切は全員共通で1つだけ持つ。送信のたびに購入有無を数え直し、買った人（定期便を含む）は自動で除外。配布とリマインドで別々の送信ログを持ち1人1回。2026-08-31 稼働開始。8/31 18:35に53人へ配布・9/6にリマインド・締切9/7'],
  ['EC', '初回クーポンの有効期限', '注文が作られる時', '稼働中', 'LINE連携特典の10%OFFクーポン(LINE10)に期限を付ける。期限＝「連携日＋7日」と「全員共通の下限日」の遅い方。決済ページは「◯月◯日まで・あと◯日」を表示し、期限切れなら適用を取り消す。本当の防波堤は決済を作るときのショップの裏側での確認（Stripeセッションを作る前に止めるので副作用ゼロ）。連携日が分からない人は止めない。2026-08-31 稼働開始（決済まわりへ反映済み）'],
  ['公式LINE', 'LINE数値（友だち数・属性）を毎朝記録', '毎朝7時', '稼働中', 'LINEから友だち数・ターゲットリーチ・ブロック数を取り「友達推移」タブの手入力列を自動で埋める。性別/年代/地域は「LINE属性」タブへ、配信種別ごとの件数は「LINE配信実績_日別API」タブへ。2026-08-22に自動実行の設定済み（初回で抜けていた8/20が埋まった）'],
  ['公式LINE', '顧客名簿（LINE連携）の自動更新', '毎日 朝7時', '稼働中', 'LINE連携した顧客を重複整理し、購入額の多い順に名簿シートへ毎日作り直す（この自動処理が正・手で書き換えても翌日消える）'],
  ['社内シート', 'VIP内・割引客の自動判定', '毎日 朝7時', '稼働中', '「値引き＋セット」で買っている金額の割合が45%以上の人を自動で拾い、SNS運用管理シートの「VIP_割引客判定」タブに毎日作り直す。新EC分は注文明細×商品価格で自動計算、Shopify(旧サイト)分は自動取得できないため「Shopify購入_スナップショット」タブの実測値を読む（月1回 手で取り直す）。2026-09-05追加'],
  ['公式LINE', '配信ごとの開封率・クリックを毎朝記録', '毎朝10時ごろ', '稼働中', 'LINEマネージャー画面から配信ごとの開封率・ECクリック・売上を取り「LINE開封_自動」タブに毎朝まとめる（ブラウザ操作のためPC/アプリ起動中に実行するローカル定期タスク）。2026-08-23追加＝LINEのログインが切れている時はシートを書き換えずに中止し、r.tasaki@ へメールで知らせる（2026-08-09〜08-23はログイン切れのまま黙って止まり、2週間分の数字が古いままだった）'],
  ['公式LINE', '配信ログへの数字の自動記入', '毎日1回（SNS運用管理シートの毎時処理の中で）', '稼働中', '配信ログ（1配信＝1行の正の記録）に、開封数・LINEのクリック数・配信後の注文件数・売上・配信リンクのクリック数を毎日自動で入れる。これまで人が手で書き写していた作業。開封とクリックは4〜6日かけて伸びるので直近10日ぶんを毎日取り直す。同じ時間帯に2本出した回は注文と売上を共通の窓で数え、その行に「合算値なので足し算しない」と注記する。開封数だけはLINEマネージャーにログインしないと取れないため「LINE開封_自動」タブ経由で、3日以上取れていなければ r.tasaki@ へメールで知らせる。今すぐ回したいときはSNS運用管理シートのメニュー「ECマーケ更新 ＞ 配信ログの数字を今すぐ更新」。2026-09-13追加'],
  ['EC', '発送リマインド', '毎朝8時', '稼働中', 'お客様の到着希望日から逆算して「そろそろ発送して」を社内に通知（東日本は4日前・西日本は3日前）'],
  ['EC', '振込のお願い催促', '毎朝10時', '稼働中', '銀行振込を選んだのに未入金の人を見つけてリマインドを送る'],
  ['EC', '発送リストを自動更新', '30分ごと', '稼働中', '発送すべき注文を、伝票印刷用の一覧に常に最新化する'],
  ['社内シート', '販売実績（売れた数）の集計', '30分ごと', '稼働中', '注文明細から商品ごとの「売れた数」を数え、本番EC注文DBの「販売実績_自動」タブに作り直す。セットは中身(BOM)に展開して数えるので、ロット台帳の販売数を在庫からの逆算ではなく実売から出せる。EC外の出庫は入らない。2026-09-05追加'],
  ['EC', '在庫の自動引き算', '商品が売れた時', '稼働中', '売れると在庫数が自動で減る'],
  ['EC', '在庫スナップショットの更新（サイトを速くするための控え）', '10分ごと', '稼働中', 'サイトの在庫表示がGASの応答（1.8〜4.3秒）を待たなくて済むよう、同じ在庫の中身を eda-livestock.com 側のファイル public/data/stock-snapshot.json に書き出しておく。動かしているのは GAS ではなく GitHub Actions のワークフロー stock-snapshot（リポジトリ edywagyu/eda-livestock-web の .github/workflows/stock-snapshot.yml）。10分ごとに在庫を取り直し、中身が変わったときだけ反映する（GitHub Pages のビルド上限に当てないため）。在庫の合計が0／在庫0の点数が前回より20点以上増えた／商品が10件未満、のときは壊れた応答とみなして更新しない。止まると GitHub から管理者へ失敗メールが飛ぶ。さらにサイト側は、この控えが45分より古いと使わずGASの正本を待つ（古い在庫は出ない）ので、お客様への見え方は従来どおりに戻るだけ。そのとき本番EC注文DBの events タブに stock_snapshot_stale が1行残る。2026-11-15追加'],
  ['EC', '注文確認メール', '注文が入った時', '稼働中', 'お客様に確認メールを自動送信'],
  ['EC', '振込案内メール', '銀行振込を選んだ時', '稼働中', '振込先の案内を自動送信'],
  ['EC', '限定品の自動終了', '締切が来た時', '稼働中', '「〇日まで」の限定商品を、締切で表示ごと自動で消す'],
  ['EC', 'カートの残り個数表示', '常時', '稼働中', '在庫の残りをリアルタイムで見せる'],
  ['EC', '決済の取りこぼし防止', '1分ごと・6時間ごと', '裏方（お客様には見えない）', '支払い情報を二重チェックして注文の記録漏れを防ぐ'],
  ['EC', '購入時アンケート（回答で鶏むね1個プレゼント）', '購入完了時（お客様が回答した時）', '稼働中', '購入完了ページの3問アンケートに回答されると、専用スプレッドに赤い行で記録し、スタッフへ通知メール。お礼に次回発送で鶏むね1個を同梱。'],
  ['EC', '鶏ムネ特典の同梱もれ防止', '30分ごと', '稼働中', 'アンケートに答えてくれた人の「次に発送する注文」に🐔の印を自動でつける。管理画面の発送画面に「鶏ムネ1個（無料）を同梱してください」と赤く出て、本番の注文データにも印が入る。入れたら回答シートの「鶏むね同梱」を『同梱済』に変えると30分以内に印が消える。判定は購入時アンケート専用の仕組み（所有 r.tasaki@）側にあり、ショップ本体の裏側は関与しない'],
  ['EC', '商品一覧を売れ行き順に自動並べ替え', '常時（ページを開くたび）', '稼働中', '直近の売れ行き（購入・カート投入）を集計して商品一覧の並び順を自動で決める。売り切れは末尾、COMING SOONは最後尾。'],
  ['社内シート', 'SNS/EC管理シートの自動更新', '1時間ごと', '稼働中', 'EC売上ダッシュボードと「今月の目標」を作り直し、日付の入ったタブを新しい順に並べ替える'],
  ['社内シート', 'やることリストの毎朝メール', '毎朝8時', 'エラー（届いていない）', '期限切れ・7日以内のタスクを一覧にしてメール送信。メール送信の権限が未承認のため毎朝失敗している（要・承認のやり直し）'],
  ['社内シート', '定期便の解約ワード検知', '毎日 朝7時', '未設置（動いていない）', '問い合わせに「解約・キャンセル・退会」等の言葉が出たら担当へ通知する。コードはあるがトリガーが設置されていない'],
  ['社内シート', 'この一覧表の自動更新', '毎朝6時', '稼働中', 'この表をショップの裏側の登録簿から毎朝作り直す。2026-08-22に自動実行の設定済み（以後は自動化を追加・変更すると翌朝この表に反映される）'],
  ['EC', '「今売れている人気商品」バナー', '常時（ページを開くたび）', '稼働中', 'ショップトップの上部に、直近14日の売れ行き上位5商品をバナーで出す。売り切れ・非公開・販売期間切れ・そのページに無い商品は自動で外す'],
  ['公式LINE', '配信・リッチメニューのクリックを「誰が」まで記録', 'お客様がリンクを押した時', '稼働中', '配信リンク（クリック計測用の中継ページ）とリッチメニューのクリックを記録する。LINE連携済みの人は誰が押したかまで分かる（2026-08-21まで連携IDの取得キーが間違っており、誰が押したかは一度も残っていなかった）'],
  ['社内シート', 'クリックを「誰が・いつ・どれ」で集計', '1時間ごと', '稼働中', '記録されたクリックを本番EC注文DBの「クリック_明細」（1クリック=1行・LINE名つき）と「クリック_サマリ」（人別/リンク別/曜日別/時間帯別）に集計する。2026-08-22に自動実行の設定済み'],
  ['EC', '今月のまとめを管理画面に表示', '管理画面のホームを開くたび', '稼働中', '今月の売上・注文数・仕入れ額・粗利を、単品と定期便に分けてホーム画面に出す。仕入れ額は「今月売れた分の原価」で、単品はロット台帳の「原価/パック」×販売数（同じ商品でもロットで原価が変わるので注文日時点で最新のロットを使う）、定期便は「定期便損益」タブの当月行から計算する。ギフト注文は単品に含める。原価が登録されていない商品があれば品名と個数を画面に警告として出す'],
  ['EC', '定期便の当月行を自動作成', '毎月1日 朝7時', '稼働中', '「定期便損益」タブに当月の行を、定期便マスターで有効な人のぶんだけ前月の行をまるごとコピーして作る（原価・販売価格・利益の計算式がそのまま引き継がれる）。作ったあと「商品を選定してください」というメールが1通届く。解約した人の行は作らず、新規の人は住所と配送料の確認が要ることをお知らせする'],
  ['社内シート', 'Stripe手数料の請求書を自動で取ってくる', '毎月5日 朝10時（取れなかった時だけ翌6日も）', '稼働中', 'Stripeの画面から前月分の決済手数料の請求書（インボイス＝適格請求書）をダウンロードし、「領収書_Stripe_（前月末日）（EC・◯月分 決済手数料 適格請求書 KHU1UECI-年-月）.pdf」という名前に直して、その月の経理フォルダ（デスクトップの「◯◯◯◯◯◯_経理アップロード用」）に入れる。中身を開いて手数料の金額と登録番号（Tから始まる番号）を読み取って報告する。Stripeの発行は毎月5日（過去17本中16本が5日・1本だけ6日）。ブラウザ操作のためPC/アプリ起動中に実行するローカル定期タスク。2026-09-04追加'],
  ['公式LINE', '送料半額「残り1日」のお知らせ', '毎日10時（期限の前日に当たる人だけ送る）', '稼働中', '1回しか買っていない人へ、送料半額（2回目のご注文だけの特典）の期限が翌日に迫った日に1通だけ送る。LINE連携済みはLINE・未連携はメール。前回お届けから40日を過ぎた人には送らない（もう失効しているので案内すると嘘になる）。同じ人へ二度送らない。2026-09-07 送信開始'],
  ['公式LINE', '初回お届け1週間後の「ご感想」', '毎日11時', '稼働中', '初めて買った人へ、お届けから7日目（10日目まで）に感想をたずねる1通を送る。目的は返信をもらうことで、次回特典の案内は最後の1行だけ。LINE連携済みはLINE・未連携はメール。2回目以降の人には送らない。同じ人へ二度送らない。2026-09-07 送信開始'],
  ['公式LINE', '自動配信の予告メール（社内向け）', '毎朝8時', '稼働中', '今日どの自動配信が誰に飛ぶかを、LINEの表示名とご注文の名前を並べた表にして担当（r.tasaki@）へ1通送る。判定は実際に送るのと同じ処理を通すので、予告と実際がずれない。カゴ落ちだけは当日その場で発生して朝には決まらないため、これまで送った全件と、その後どうなったか（売れた／カートから外した／カートに残っている）と配信リンクを開いたかを出す。LINEに既読・未読を取る仕組みは無いのでリンクのクリックで代用。2026-09-07追加'],
  ['EC', '売り切れ商品の予約受付と「次回最短お届け日」', '在庫が0になった時／お客様がページを開くたび', '稼働中', '売り切れても買えなくせず、予約でご注文を受ける。在庫が0になった日を自動で記録し、商品ページと商品一覧に「次回最短お届け日＝0になった日＋9日」を出す（加工7日＋出荷準備＋配送。全国どこでも同じ日付）。ボタンは通常商品と同じでそのままカートに入り、ご入金は注文時。ご注文手続きではその日より前の日付を選べなくし、日付を指定しない方には注意書きで日付を伝える。在庫が1以上に戻れば表示・日付制限・注意書きが全部自動で消える。記録が無い／過ぎている場合は「今日＋9日」に読み替えて過去日は出さない。2026-09-07追加'],
  ['社内シート', '毎晩21時「今日やったこと」レポート', '毎晩21時', '稼働中', 'その日1日に何が起きたかを1通にまとめて担当（r.tasaki@）へ送る。上段＝システムが記録している事実の自動集計（ご注文件数・売上・はじめての方かリピーターか・商品ページの閲覧・カートに入れた人・決済でつまずいた回数・お問い合わせ／公式LINEの自動送信の内訳・配信リンクのクリック・LINE連携した人数）。下段＝本番EC注文DBの「作業ログ」タブに書いた、その日のクロードの作業。売上は税込・単品とギフトのみで定期便と社内注文は除く。20時のダイジェスト（誰に何が飛んだかの名簿）とは役割が違う。2026-09-07追加'],
  ['EC', '入荷した肉を在庫に反映', 'ロット台帳のメニューを押した時', '稼働中', 'ロット台帳で「入荷済」にチェックを入れた行を、メニュー「📦 入荷 → 在庫に反映する」を押した時だけ、その歩留（パック数）を商品の在庫に足す。何度押しても二重に足さず、足した商品と、飛ばした行＋その理由（歩留が未記入／商品名が一致しない／もう反映済み）が一覧で出る。反映の記録は「反映日時」「反映数」の2列に残り、チェックを外して「反映を取り消す」を押すと足した分だけ戻る。2026-09-10にこの形へ作り直した（それまではチェックした瞬間に足す方式で、セルのコピペや一括操作で二重加算や無反応が起きていた）'],
];

/* 一覧スプレッドを AUTOMATION_REGISTRY の内容で書き換える（毎朝トリガー＋setupから呼ばれる）。 */
function syncAutomationCatalog() {
  try {
    var ss = SpreadsheetApp.openById(AUTOMATION_CATALOG_SHEET_ID);
    // ⚠️ 同じスプレッドに「EC変更点」「公式LINE変更点」「GitHub」など手で育てるタブが同居している。
    // 位置(getSheets()[0])で掴むとタブ並べ替え1つで別タブを全消しするので、必ず名前で掴む。
    var sh = ss.getSheetByName(AUTOMATION_CATALOG_TAB_NAME);
    if (!sh) { sh = ss.getSheets()[0]; sh.setName(AUTOMATION_CATALOG_TAB_NAME); }
    sh.clear();
    var head = ['分類', '機能', 'いつ動く', '状態', '何をする'];
    sh.getRange(1, 1, 1, 5).setValues([head]).setFontWeight('bold').setBackground('#0F3D2E').setFontColor('#FFFFFF');
    sh.getRange(2, 1, AUTOMATION_REGISTRY.length, 5).setValues(AUTOMATION_REGISTRY);
    var stamp = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm');
    sh.getRange(AUTOMATION_REGISTRY.length + 3, 1).setValue('最終更新: ' + stamp + '（毎日自動更新。自動化を追加・変更するとこの表に反映されます）');
    sh.setFrozenRows(1);
    try { sh.autoResizeColumns(1, 5); } catch (e) {}
    log('automation_catalog_sync', { rows: AUTOMATION_REGISTRY.length });
    return 'synced ' + AUTOMATION_REGISTRY.length + ' rows @' + stamp;
  } catch (e) { log('automation_catalog_error', { error: e.message }); return 'error:' + e.message; }
}

/* 1回だけ実行(r.tasaki@で): 毎朝6時トリガーを設置＋即時反映。 */
function setupAutomationCatalog() {
  var ts = ScriptApp.getProjectTriggers();
  for (var i = 0; i < ts.length; i++) {
    if (ts[i].getHandlerFunction() === 'syncAutomationCatalog') return 'already_exists / ' + syncAutomationCatalog();
  }
  ScriptApp.newTrigger('syncAutomationCatalog').timeBased().everyDays(1).atHour(6).create();
  return 'created / ' + syncAutomationCatalog();
}

function setupWebhookQueueTrigger() {
  const ts = ScriptApp.getProjectTriggers();
  for (let i = 0; i < ts.length; i++) {
    if (ts[i].getHandlerFunction() === 'processWebhookQueue') return 'already_exists';
  }
  ScriptApp.newTrigger('processWebhookQueue').timeBased().everyMinutes(1).create();
  return 'created';
}

/* ============================================================
   🛰 Stripe events ポーリング (2026-06-13)
   webhook は GAS /exec の 302 リダイレクトで Stripe 側「失敗」扱い→自動停止する構造問題がある。
   その保険として time-trigger で Stripe events API を定期取得し、未処理イベントを webhook_queue に
   積んで processWebhookQueue へ委譲する（処理経路・冪等は webhook と完全共通）。
   webhook が生きていれば同じ event_id は done 済→ dup-skip で二重なし。
   特に定期便2回目(invoice.payment_succeeded)・解約(subscription.deleted)は success_url を通らない
   ため、webhook 停止時はこのポーリングが唯一の取りこぼし防止経路になる。
   ============================================================ */
function pollStripeEvents() {
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) return 'no_key';
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 'busy';
  let fetched = 0;
  try {
    const TYPES = ['checkout.session.completed', 'customer.subscription.created',
                   'customer.subscription.deleted', 'invoice.payment_succeeded'];
    let url = 'https://api.stripe.com/v1/events?limit=100';
    TYPES.forEach(function (t) { url += '&types[]=' + encodeURIComponent(t); });
    const cursor = PROPS.getProperty('STRIPE_POLL_CURSOR');     // 前回処理済みの最新 event id
    if (cursor) url += '&ending_before=' + encodeURIComponent(cursor);   // それより新しいものだけ
    else url += '&created[gte]=' + (Math.floor(new Date().getTime() / 1000) - 2 * 86400);  // 初回は直近2日に限定

    const res = UrlFetchApp.fetch(url, {
      method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    if (code === 400 && cursor) {   // cursor が失効(古すぎ等)→クリアして次回フォールバック
      PROPS.deleteProperty('STRIPE_POLL_CURSOR');
      log('stripe_poll_cursor_reset', { cursor: cursor });
      return 'cursor_reset';
    }
    if (code !== 200) { log('stripe_poll_error', {}, { code: code, body: res.getContentText().slice(0, 200) }); return 'err_' + code; }

    const body = JSON.parse(res.getContentText());
    const events = (body && body.data) || [];     // created 降順
    if (!events.length) { log('stripe_poll', { fetched: 0 }); return 'none'; }

    const q = sheet('webhook_queue', WEBHOOK_QUEUE_HEADERS);
    // 古い順に積む(処理順を webhook と揃える)。重複は processWebhookQueue が event_id で吸収。
    for (let i = events.length - 1; i >= 0; i--) {
      const ev = events[i];
      q.appendRow([new Date(), ev.id, ev.type || '', JSON.stringify(ev).slice(0, 45000), 'pending', 0, '', 'via:poll']);
    }
    PROPS.setProperty('STRIPE_POLL_CURSOR', events[0].id);   // 最新(先頭)を次回 cursor に
    fetched = events.length;
    log('stripe_poll', { fetched: fetched, newest: events[0].id });
  } finally {
    lock.releaseLock();
  }
  // 積んだ分を即処理(1分 trigger を待たない)
  try { processWebhookQueue(); } catch (e) { log('stripe_poll_process_error', {}, { error: e.message }); }
  return 'ok:' + fetched;
}

/* 🔧 1回だけ実行: pollStripeEvents を6時間毎に回す time-trigger を登録(重複防止) */
function setupStripePollTrigger() {
  const ts = ScriptApp.getProjectTriggers();
  for (let i = 0; i < ts.length; i++) {
    if (ts[i].getHandlerFunction() === 'pollStripeEvents') return 'already_exists';
  }
  ScriptApp.newTrigger('pollStripeEvents').timeBased().everyHours(6).create();
  return 'created';
}

function finalizeOrder(session) {
  // pending_orders から該当を引いてきて、完了処理
  const sh = sheet('orders', [
    'order_number','placed_at','session_id','customer_name','customer_email','customer_phone',
    'mode','total','shipping','payment_status','payment_method',
    'destinations_json','items_json','metadata_json','line_uid','line_name','contact_method'
  ]);
  const meta = session.metadata || {};
  const orderNum = meta.order_number || ('SESSION-' + session.id.slice(-8));
  const total = session.amount_total || 0;

  // 🔴 v39: Stripe metadata 1値500字制限の根治。新方式のセッションは destinations/items の実体を
  //    metadata に持たない → pending_orders から session_id で復元して meta に詰め直す。
  //    meta は session.metadata と同一参照のため、下流の在庫減算(decrementStockAfterOrder)・
  //    スタッフ通知(sendStaffNotificationEmail)・purchase イベント(logPurchaseEvent)・
  //    metadata_json 列保存もそのまま復元値を読む。旧セッション(metadata に実体あり)は無変更で通る。
  //    pending_orders の destinations_json は delivery 込みの完全版＝deliveries_json 再マージ不要。
  try {
    if (!meta.destinations_json || !meta.items_json) {
      const pending = pendingOrderRow_(session.id, meta.order_number || '');
      if (pending) {
        if (!meta.destinations_json && pending.destinations_json) meta.destinations_json = String(pending.destinations_json);
        if (!meta.items_json && pending.items_json) meta.items_json = String(pending.items_json);
      }
    }
  } catch (e) { log('pending_restore_error', { session: session.id, error: e.message }); }

  // ★ 冪等性ガード: Stripe は webhook を複数回配信する(リトライ仕様)。ガードが無いと
  //   配信回数ぶん「確認メール・スタッフ通知・orders行追加・在庫減算」が多重実行される。
  //   (2026-05-30 EDA-20260530-DC5B5E で確認メール4通/在庫4重減算/orders重複行が発生)
  //   ScriptLock で check→append を直列化し、同一 session_id が既に処理済みなら即 200 で返す。
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (lockErr) {
    log('finalize_lock_timeout', { session: session.id });
    return jsonResponse({ ok: false, error: 'lock timeout' });
  }
  try {
    const existingRows = sh.getDataRange().getValues();
    for (var r = 1; r < existingRows.length; r++) {
      if (existingRows[r][2] === session.id) {   // col index 2 = session_id
        log('finalize_duplicate_skipped', { session: session.id, order: existingRows[r][0] });
        return jsonResponse({ ok: true, duplicate: true, order: existingRows[r][0] });
      }
    }

    // items_json を確実に保存: metadata.items_json が空(ギフト等で商品が destinations 側)なら
    //   destinations[].items から導出して記録する（旧コードは存在しないキー line_items_json を読み空保存だった）
    var itemsJsonOut = meta.items_json || meta.line_items_json || '[]';
    try {
      var _pj = JSON.parse(itemsJsonOut);
      if (!Array.isArray(_pj) || _pj.length === 0) {
        var _dd = JSON.parse(meta.destinations_json || '[]'); var _arr = [];
        (_dd || []).forEach(function (d) { (d.items || []).forEach(function (it) { _arr.push({ title: it.title || it.name || '', variant: it.variant || '', qty: it.qty || it.quantity || 1 }); }); });
        if (_arr.length) itemsJsonOut = JSON.stringify(_arr);
      }
    } catch (e) { /* itemsJsonOut はそのまま */ }

    // 🔴 お届け先ごとの希望日時を destinations に再マージ（Stripeでは lean 保存 + deliveries_json 別キー）。b2Rows_ が addr.delivery を読む。
    var destinationsOut = meta.destinations_json || '[]';
    try {
      var _dArr = JSON.parse(meta.destinations_json || '[]');
      var _vArr = JSON.parse(meta.deliveries_json || '[]');
      if (Array.isArray(_dArr) && Array.isArray(_vArr) && _vArr.length) {
        _dArr.forEach(function (d, i) { if (_vArr[i] && (_vArr[i].d || _vArr[i].t)) d.delivery = { date: _vArr[i].d || '', time: _vArr[i].t || '' }; });
      }
      /* 📅 ここでもう一度見る。決済ページを開いてから実際にお支払いが済むまでに
         日が変わると、注文を作った時点では間に合った希望日が間に合わなくなるため
         （Stripe のセッションは数日生きる）。sanitizeDestDeliveryDates_ 参照。 */
      if (Array.isArray(_dArr)) destinationsOut = JSON.stringify(sanitizeDestDeliveryDates_(_dArr));
    } catch (e) { /* lean のまま (後方互換) */ }

    sh.appendRow([
      orderNum,
      new Date(),
      session.id,
      meta.customer_name || '',
      session.customer_details && session.customer_details.email,
      meta.customer_phone || '',
      meta.mode || 'single',
      total,
      0, // shipping calculated separately
      session.payment_status,
      (session.payment_method_types && session.payment_method_types[0]) || 'card',
      destinationsOut,
      itemsJsonOut,
      JSON.stringify(meta),
      meta.line_uid || '',   // ★ LINE 連携: orders に line_uid を直接記録
      meta.line_name || '',
      meta.contact_method || ''
    ]);

    // 配送希望日/時間帯を orders に記録。列が無ければ row1 に追加 (staffShip の tracking_number と同じ防御)。
    //   appendRow は固定列のため、後付け列(tracking_number等)とのズレを避けて名前解決で書く。
    //   日付は setNumberFormat('@') で強制テキスト → Sheets の日付自動変換による前日ズレ(JST→UTC)を防止。
    try {
      if (meta.delivery_date || meta.delivery_time) {
        var _hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
        var _appended = sh.getLastRow();
        var _ensureCol = function (name) {
          var idx = _hdr.indexOf(name);
          if (idx === -1) { sh.getRange(1, _hdr.length + 1).setValue(name); _hdr.push(name); idx = _hdr.length - 1; }
          return idx + 1;
        };
        if (meta.delivery_date) { var _cd = sh.getRange(_appended, _ensureCol('delivery_date')); _cd.setNumberFormat('@'); _cd.setValue(meta.delivery_date); }
        if (meta.delivery_time) { var _ct = sh.getRange(_appended, _ensureCol('delivery_time')); _ct.setNumberFormat('@'); _ct.setValue(meta.delivery_time); }
      }
      /* 🧾 請求リンク経由なら、注文行に控えの目印を残す（あとで突き合わせできるように） */
      if (meta.invoice_no || meta.invoice_link_id) {
        var _hdr2 = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
        var _row2 = sh.getLastRow();
        var _ensure2 = function (name) {
          var idx = _hdr2.indexOf(name);
          if (idx === -1) { sh.getRange(1, _hdr2.length + 1).setValue(name); _hdr2.push(name); idx = _hdr2.length - 1; }
          return idx + 1;
        };
        if (meta.invoice_no) sh.getRange(_row2, _ensure2('invoice_no')).setValue(meta.invoice_no);
        if (meta.invoice_link_id) sh.getRange(_row2, _ensure2('invoice_link_id')).setValue(meta.invoice_link_id);
        if (meta.invoice_tax_rate) sh.getRange(_row2, _ensure2('invoice_tax_rate')).setValue(meta.invoice_tax_rate);
      }
    } catch (e) { log('delivery_write_error', { order: orderNum, error: e.message }); }
  } finally {
    lock.releaseLock();
  }

  /* 🧾 請求リンクの控えに結果を書き戻す */
  markInvoiceLink_(meta.invoice_link_id, meta.invoice_no,
    (String(session.payment_status || '').toLowerCase() === 'paid' ? '支払済み（カード）' : '申込あり（' + (session.payment_status || '確認中') + '）'),
    orderNum);

  // 顧客への受注通知 (①注文確定):
  //   LINE 連携済み → LINE で簡潔に送り、メールは送らない (Tom 指示: LINE繋がってる方はメールNG)。
  //   未連携、または LINE 送信失敗時 → メールで送る (顧客が無通知になるのを防ぐフォールバック)。
  //   line_uid は決済metadata優先。無ければ email で customers を逆引き
  //   (LINE友だちだがWeb経由でemail決済した既存客もメールにしないため)。
  var custEmailForLine = (session.customer_details && session.customer_details.email) || '';
  var lineUid = (meta.line_uid && String(meta.line_uid).trim()) || lineUidForEmail(custEmailForLine) || lineUidByPhone_(meta.customer_phone);

  // 発送予定日（カード決済＝この時点で入金済みなので注文確定と同時に伝える）。
  //   銀行振込は入金確認まで出さない（staffConfirmPayment 側で送る）。定期便は毎月1日発送の別運用。
  var shipEta = '';
  try {
    if (String(session.payment_status || '').toLowerCase() === 'paid' &&
        String(meta.mode || '').indexOf('subscription') !== 0) {
      var _etaDests; try { _etaDests = JSON.parse(destinationsOut || '[]'); } catch (e) { _etaDests = []; }
      shipEta = shipEtaLabel_(shipEtaDayNum_(_etaDests, meta.delivery_date, _jstDayNum(new Date())));
    }
  } catch (e) { log('ship_eta_error', { order: orderNum, error: e.message }); }

  var linePushed = false;
  if (lineUid) {
    linePushed = sendLinePush(lineUid, [buildOrderConfirmMessage(
      meta.customer_name || '', orderNum, total, shipEta
    )]);
  }
  if (!linePushed) {
    sendCustomerReceiptEmail(session, orderNum, shipEta);
  }
  // スタッフ通知は常にメール (社内オペ用)
  sendStaffNotificationEmail(session, orderNum);

  // 顧客マスタ upsert (LINE 連携情報も保存)
  upsertCustomer({
    email: session.customer_details && session.customer_details.email,
    name: meta.customer_name,
    phone: meta.customer_phone,
    line_uid: lineUid || '',
    line_name: meta.line_name || '',
    last_order: orderNum,
    last_order_total: total,
    last_order_at: new Date()
  });

  // ★ 在庫を decrement (payment_status='paid' のみ)
  if (session.payment_status === 'paid') {
    try {
      decrementStockAfterOrder(session, meta);
    } catch (e) {
      log('stock_decrement_error', { error: e.message, order: orderNum });
    }
  }

  // ★ 定期便初月決済完了の場合: Subscription を生成（毎月20日 anchor）
  //    Tom 指示「翌月の決済は二十日になる。当月は日を問わない」を実装
  if (meta.mode === 'subscription_first_month' && session.payment_status === 'paid') {
    try {
      createDelayedSubscription(session, meta);
    } catch (e) {
      log('subscription_create_error', {
        error: e.message,
        session: session.id,
        order: orderNum
      });
      // 失敗してもオーダー記録は完了させる。Tom に email でアラート推奨
      try {
        MailApp.sendEmail({
          to: cfg('STAFF_NOTIFICATION_EMAIL') || 'tomoki@eda-livestock.com',
          subject: '⚠ 定期便Subscription生成失敗',
          body: 'Order: ' + orderNum + '\nSession: ' + session.id + '\nError: ' + e.message +
                '\n\n手動で Stripe Dashboard から Subscription 作成が必要です。'
        });
      } catch (e2) {}
    }
  }

  /* 📊 Analytics: purchase イベント記録 */
  try { logPurchaseEvent(session); } catch (e) {}

  return jsonResponse({ ok:true, order: orderNum });
}

/* ============================================================
   注文確定後に products シートの stock を減算
   ・metadata に items_json があれば使う (未保存の場合は line_items から取得)
   ・1つ=1, 2つセット=2, 3つセット=3 …「Nつセット/N個セット」を N として換算
   ============================================================ */
/* ============================================================
   口数（1注文行が何口ぶんか）の唯一の判定。
   「3つセット【5%オフ】」「5つセット」= N 口。在庫減算・カート確保・
   画面とメールの「計◯袋」表示の全部がこの1関数を見る。
   ここを変えると売り越す。変えるときは product.html の unitsOf も揃える。
   ============================================================ */
function variantUnits_(variant) {
  if (!variant) return 1;
  var m = String(variant).match(/([2-9])\s*(?:つ|個)\s*セット/);
  if (m) return Number(m[1]);
  if (String(variant).indexOf('3つ') >= 0) return 3;
  if (String(variant).indexOf('2つ') >= 0) return 2;
  return 1;
}

/* 商品の数え方（袋／枚／個）。products シートの variant「1袋 200g」「1枚 200g」から読む。
   「5つセット ×2」が何袋なのかをメールと管理画面で言い切るためだけに使う。
   products に無い商品（定期便ボックス等）は「個」。 */
var _unitWordCache_ = null;
function unitWordForTitle_(title) {
  if (!_unitWordCache_) {
    _unitWordCache_ = {};
    try {
      var sh = ss().getSheetByName('products');
      var d = sh.getDataRange().getValues();
      var ni = d[0].indexOf('name'), vi = d[0].indexOf('variant');
      if (ni >= 0 && vi >= 0) {
        for (var i = 1; i < d.length; i++) {
          var nm = String(d[i][ni] || ''); if (!nm) continue;
          var m = String(d[i][vi] || '').match(/^\s*1\s*(袋|枚|個|本|箱|パック)/);
          _unitWordCache_[nm] = m ? m[1] : '個';
        }
      }
    } catch (e) {}
  }
  return _unitWordCache_[String(title || '')] || '個';
}

/* 「×2（計10袋）」の尻尾。1口商品（セットでない）のときは何も足さない。 */
function packCountSuffix_(it) {
  var qty = Number(it && it.qty) || 1;
  var units = variantUnits_(it && it.variant) * qty;
  return units !== qty ? '（計' + units + unitWordForTitle_(it && it.title) + '）' : '';
}

function decrementStockAfterOrder(session, meta) {
  const sh = ss().getSheetByName('products');
  if (!sh) return;
  const data = sh.getDataRange().getValues();
  if (data.length < 2) return;
  const headers = data[0];
  const titleIdx = headers.indexOf('name');
  const stockIdx = headers.indexOf('stock');
  if (titleIdx === -1 || stockIdx === -1) return;

  /* 口数の判定は variantUnits_ 1本に寄せた（旧・各関数内のコピーは廃止） */
  function variantUnits(variant) { return variantUnits_(variant); }

  let items = [];
  try {
    items = JSON.parse(meta.items_json || '[]');
  } catch (e) {}
  if (!items.length) return;

  // title ごとに必要ユニットを集計
  const unitsByTitle = {};
  const subOn = subStockEnabled_();
  items.forEach(it => {
    const t = it.title || it.name || '';
    const u = variantUnits(it.variant) * (it.qty || 1);
    /* 🍱 定期便ボックスは products に行が無いので、ここで中身の単品へ展開する。
       初回(checkout.session.completed)も継続(invoice.payment_succeeded)も
       この関数を通るので、1か所で両方に効く。 */
    const planComps = subOn ? planComponentsForTitle_(t) : null;
    if (planComps) {
      planComps.forEach(c => {
        const n = c.name;
        if (!n) return;
        unitsByTitle[n] = (unitsByTitle[n] || 0) + u * (Number(c.qty) || 1);
      });
      log('sub_stock_expand', { title: t, units: u });
      return;
    }
    unitsByTitle[t] = (unitsByTitle[t] || 0) + u;
  });

  // 🧩 BOM: セット商品はセット行ではなく構成品の stock を減らす
  const consumedByTitle = expandBundles_(unitsByTitle, data, headers);

  // products シートの該当行を減算
  for (let i = 1; i < data.length; i++) {
    const title = data[i][titleIdx];
    const consumed = consumedByTitle[title];
    if (consumed > 0) {
      const cur = Number(data[i][stockIdx]) || 0;
      const next = Math.max(0, cur - consumed);
      sh.getRange(i + 1, stockIdx + 1).setValue(next);
      /* 📅 ここで0に落ちた＝予約の起点。次回最短お届け日はこの日付から数える */
      stampSoldOutAt_(sh, headers, i + 1, cur, next);
    }
  }
}

function logSubscriptionCreated(sub) {
  const sh = sheet('subscriptions', [
    'subscription_id','customer_id','plan','status','started_at','current_period_end','metadata_json'
  ]);
  sh.appendRow([
    sub.id,
    sub.customer,
    (sub.metadata && sub.metadata.plan) || '',
    sub.status,
    new Date(sub.created * 1000),
    new Date(sub.current_period_end * 1000),
    JSON.stringify(sub.metadata || {})
  ]);
  return jsonResponse({ ok:true });
}

function logSubscriptionCancelled(sub) {
  const sh = sheet('subscriptions');
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === sub.id) {
      sh.getRange(i+1, 4).setValue('cancelled');
      sh.getRange(i+1, 7).setValue(JSON.stringify({ cancelled_at: new Date() }));
      break;
    }
  }
  return jsonResponse({ ok:true });
}

function logInvoicePaid(inv) {
  // 監査用: invoices タブに毎月課金の記録(従来どおり)
  const sh = sheet('invoices', ['invoice_id','subscription_id','customer','amount_paid','paid_at']);
  sh.appendRow([inv.id, inv.subscription || '', inv.customer || '', inv.amount_paid, new Date(inv.created * 1000)]);

  // 🔴 2026-06-13: 定期便2回目以降のボックスを orders に立てる(発送リスト+売上計上)。
  //   これが無いと「課金されたのに発送されない/売上に乗らない」(invoices タブに残るだけ)。
  //   初月は Checkout(finalizeOrder)が別 session_id で記録済→ここは inv.id を冪等キーに二重防止。
  try { recordSubscriptionRenewalOrder_(inv); }
  catch (e) { log('sub_renewal_order_error', { invoice: inv.id }, { error: e.message }); }

  return jsonResponse({ ok:true });
}

/* ============================================================
   🔁 定期便の継続課金(invoice.payment_succeeded)から orders に発送注文を1行立てる (2026-06-13)
   ・guard: subscription 紐付き かつ 実課金(amount_paid>0) のみ
   ・冪等: orders.session_id == inv.id 既存なら skip(ScriptLock で直列化)
   ・配送先 = 初回注文(subscription.metadata.order_number)の destinations から復元
   ・中身   = subscription_plans(price_id 一致)の name/spec を「{plan} 定期便」1明細に
   ・通知   = 顧客(LINE優先/失敗時メール) + スタッフ(発送依頼メール)
   ・在庫減算: PLAN_BOM で中身の単品を減らす(2026-08-31 から有効)。
     止めるときは Script Property SUB_STOCK_DECREMENT='false'
   ============================================================ */
function recordSubscriptionRenewalOrder_(inv) {
  if (!inv || !inv.subscription) return;              // サブスク以外の invoice は対象外
  if (!(Number(inv.amount_paid) > 0)) return;         // 0円(初回スキップ等)は対象外

  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) return;

  const ORDER_HEADERS = ['order_number','placed_at','session_id','customer_name','customer_email','customer_phone',
    'mode','total','shipping','payment_status','payment_method',
    'destinations_json','items_json','metadata_json','line_uid','line_name','contact_method'];
  const sh = sheet('orders', ORDER_HEADERS);

  const lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) { log('sub_renewal_lock_timeout', { invoice: inv.id }); return; }
  try {
    // 冪等: この invoice を既に orders 化済みなら skip(session_id 列に inv.id を入れている)
    const rows = sh.getDataRange().getValues();
    const H = rows[0];
    const cSess = H.indexOf('session_id');
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][cSess] === inv.id) { log('sub_renewal_dup_skip', { invoice: inv.id, order: rows[i][0] }); return; }
    }

    // subscription を引いて初回注文番号・price_id を得る
    const subRes = UrlFetchApp.fetch('https://api.stripe.com/v1/subscriptions/' + encodeURIComponent(inv.subscription), {
      method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
    });
    const sub = JSON.parse(subRes.getContentText());
    const subMeta = (sub && sub.metadata) || {};
    const firstOrderNum = subMeta.order_number || '';
    let priceId = '';
    try { priceId = inv.lines.data[0].price.id; } catch (e) {}
    if (!priceId) { try { priceId = sub.items.data[0].price.id; } catch (e) {} }

    // プラン定義(name/spec)を price_id で解決
    let planName = subMeta.plan || '定期便', planSpec = '';
    try {
      const pData = ss().getSheetByName('subscription_plans').getDataRange().getValues();
      const pH = pData[0];
      const cPrice = pH.indexOf('stripePriceId'), cName = pH.indexOf('name'), cSpec = pH.indexOf('spec');
      for (let i = 1; i < pData.length; i++) {
        if (priceId && pData[i][cPrice] === priceId) { planName = pData[i][cName] || planName; planSpec = pData[i][cSpec] || ''; break; }
      }
    } catch (e) {}

    // 初回注文行から配送先・顧客情報を復元
    let firstRow = null;
    if (firstOrderNum) { for (let i = 1; i < rows.length; i++) { if (rows[i][0] === firstOrderNum) { firstRow = rows[i]; break; } } }
    const gf = function (name) { const k = H.indexOf(name); return (firstRow && k >= 0) ? firstRow[k] : ''; };

    const custName = gf('customer_name') || '';
    const custEmail = gf('customer_email') || (inv.customer_email || '');
    const custPhone = gf('customer_phone') || '';
    const lineUidFirst = gf('line_uid') || '';
    const lineName = gf('line_name') || '';
    const contact = gf('contact_method') || '';

    // 配送先: 初回 destinations の住所を流用し、items を「{plan} 定期便」1明細に差し替え
    const boxTitle = planName + ' 定期便' + (planSpec ? '（' + planSpec + '）' : '');
    const boxItems = [{ title: boxTitle, variant: '定期便', qty: 1 }];
    let destinations;
    try {
      destinations = JSON.parse(gf('destinations_json') || '[]');
      if (!Array.isArray(destinations) || !destinations.length) throw new Error('no dest');
      destinations = destinations.map(function (d) { return Object.assign({}, d, { items: boxItems }); });
    } catch (e) {
      destinations = [{ type: 'self', name: custName, items: boxItems }];   // 住所不明でも未発送アラートに乗せる
    }

    const total = Number(inv.amount_paid) || 0;
    const newOrderNum = 'EDA-' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd') + '-' + String(inv.id).slice(-6).toUpperCase();

    sh.appendRow([
      newOrderNum, new Date(), inv.id, custName, custEmail, custPhone,
      'subscription_renewal', total, 0, 'paid', 'card',
      JSON.stringify(destinations), JSON.stringify(boxItems),
      JSON.stringify({ source: 'invoice.payment_succeeded', invoice: inv.id, subscription: inv.subscription, plan: planName, first_order: firstOrderNum, cycle: true }),
      lineUidFirst, lineName, contact
    ]);
    log('sub_renewal_order_created', { invoice: inv.id, order: newOrderNum, total: total, plan: planName });

    // 通知: 顧客(LINE優先・失敗時メール) + スタッフ(発送依頼)
    let uid = lineUidFirst || lineUidForEmail(custEmail) || lineUidByPhone_(custPhone);
    let pushed = false;
    if (uid) { try { pushed = sendLinePush(uid, [buildOrderConfirmMessage(custName, newOrderNum, total)]); } catch (e) {} }
    if (!pushed && custEmail) {
      try {
        MailApp.sendEmail({
          to: custEmail,
          name: '江田畜産',   /* 指定しないと差出人が実行者の個人名で出る */
          subject: '【江田畜産】定期便のお届け準備を開始しました',
          body: custName + ' 様\n\n定期便（' + boxTitle + '）のお届け準備を開始しました。\n注文番号: ' + newOrderNum + '\n\n発送まで今しばらくお待ちください。\n\n江田畜産｜EDA WAGYU'
        });
      } catch (e) {}
    }
    try {
      MailApp.sendEmail({
        to: cfg('STAFF_NOTIFICATION_EMAIL') || 'backoffice@eda-livestock.com',
        subject: '🔁【定期便ボックス発送依頼】' + custName + '様 ' + planName,
        body: '定期便の継続課金が確定しました。発送をお願いします。\n\n注文番号: ' + newOrderNum + '\nお客様: ' + custName + '（' + custEmail + '）\nプラン: ' + boxTitle + '\n金額: ¥' + total + '\n\nSTAFFポータル: https://www.eda-livestock.com/staff.html'
      });
    } catch (e) {}

    try { upsertCustomer({ email: custEmail, name: custName, phone: custPhone, line_uid: uid || '', line_name: lineName, last_order: newOrderNum, last_order_total: total, last_order_at: new Date() }); } catch (e) {}
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================
   GET: order_status
   ============================================================ */
function orderStatus(sessionId) {
  if (!sessionId) return jsonResponse({ ok:false, error: 'session_id required' });

  // まず orders から探す
  const sh = sheet('orders');
  const data = sh.getDataRange().getValues();
  const headers = data[0];
  for (let i = 1; i < data.length; i++) {
    if (data[i][2] === sessionId) {
      const order = {};
      headers.forEach((h, idx) => { order[h] = data[i][idx]; });
      return jsonResponse({ ok:true, order: order });
    }
  }

  // 見つからなければ Stripe から取得
  const STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE) return jsonResponse({ ok:false, error: 'Not found and Stripe not configured' });

  const res = UrlFetchApp.fetch('https://api.stripe.com/v1/checkout/sessions/' + sessionId, {
    headers: { 'Authorization': 'Bearer ' + STRIPE },
    muteHttpExceptions: true
  });
  const session = JSON.parse(res.getContentText());
  if (session.error) return jsonResponse({ ok:false, error: session.error.message });

  // 🔴 Webhook 補完 (v35 2026-06-12): 決済完了済みなのに orders 未記録＝Stripe webhook が
  //   GAS /exec の 302 リダイレクトで失敗しているケース。お客様が必ず通る「ありがとうページ」
  //   (order-complete.html が叩く ?action=order_status) で finalizeOrder を実行し、注文記録・
  //   通知・在庫・定期便生成まで確定させる。finalizeOrder は session_id 単位で冪等(ScriptLock＋
  //   既存チェック)なので、webhook 復活時に両方走っても二重記録しない。未払い(銀行振込待ち等)は確定しない。
  if (session.payment_status === 'paid') {
    try {
      finalizeOrder(session);
      const after = sheet('orders').getDataRange().getValues();
      const ahdr = after[0];
      for (var k = 1; k < after.length; k++) {
        if (after[k][2] === session.id) {
          var ord = {}; ahdr.forEach(function (h, idx) { ord[h] = after[k][idx]; });
          return jsonResponse({ ok: true, order: ord, finalized: true });
        }
      }
    } catch (e) {
      log('orderstatus_finalize_error', { session: sessionId }, { error: e.message });
    }
  }

  return jsonResponse({
    ok: true,
    order: {
      session_id: session.id,
      order_number: (session.metadata && session.metadata.order_number) || sessionId,
      payment_status: session.payment_status,
      total: session.amount_total,
      customer_email: session.customer_details && session.customer_details.email,
      mode: (session.metadata && session.metadata.mode) || 'single'
    }
  });
}

/* ============================================================
   POST: submit_order / submit_quiz / submit_survey / log_subscription_application
   ============================================================ */
function submitOrder(body) {
  const sh = sheet('pre_orders', ['ts','order_number','mode','customer_json','destinations_json','total','quiz_json']);
  sh.appendRow([
    new Date(),
    body.order_number || '',
    body.mode || 'single',
    JSON.stringify(body.customer || {}),
    JSON.stringify(body.destinations || []),
    body.total || 0,
    JSON.stringify(body.quiz || null)
  ]);
  return jsonResponse({ ok:true });
}

function submitQuiz(body) {
  const sh = sheet('quiz_responses', ['ts','session_id','fam','freq','meat','use','budget','answers_json']);
  sh.appendRow([
    new Date(),
    body.sessionId || '',
    body.fam || '',
    body.freq || '',
    body.meat || '',
    body.use || '',
    body.budget || '',
    JSON.stringify(body.answers || [])
  ]);
  return jsonResponse({ ok:true });
}

function submitSurvey(body) {
  const sh = sheet('survey_responses', ['ts','session_id','order_number','organic','source','meats_json']);
  sh.appendRow([
    new Date(),
    body.session_id || '',
    body.order_number || '',
    body.organic || '',
    body.source || '',
    JSON.stringify(body.meats || [])
  ]);
  return jsonResponse({ ok:true });
}

function logClientError(body) {
  const sh = sheet('client_errors', ['ts','type','message','url','source','line','col','stack','ua']);
  sh.appendRow([
    new Date(),
    body.type || '',
    (body.message || '').slice(0, 500),
    body.url || '',
    body.source || '',
    body.line || '',
    body.col || '',
    (body.stack || '').slice(0, 2000),
    (body.ua || '').slice(0, 300)
  ]);
  return jsonResponse({ ok:true });
}

/* 定期便の「今月だけ追加」(アドオン) のマスタ。subscription.html の ADDONS と対応。
   価格は定価。お客が見るのは 10%OFF 後なので、記録もそちらに揃える。 */
var SUB_ADDONS = {
  'sirloin':        { n: 'サーロインステーキ', p: 3400 },
  'red-meat':       { n: '赤身ステーキ',       p: 3400 },
  'cube':           { n: 'サイコロステーキ',   p: 1800 },
  'wagyu-slice':    { n: '赤身スライス',       p: 2600 },
  'kiriotoshi':     { n: '切り落とし',         p: 1600 },
  'yakiniku':       { n: 'バラ焼肉',           p: 1500 },
  'offal':          { n: 'ホルモン',           p:  840 },
  'hamburg':        { n: 'ハンバーグ',         p:  760 },
  'wagyu-minced':   { n: 'ミンチ',             p: 1350 },
  'roast-beef':     { n: 'ローストビーフ',     p: 7400 },
  'raw-ham':        { n: '生ハム',             p: 1250 },
  'chicken-breast': { n: '平飼い鶏 ムネ',      p:  920 },
  'chicken-thigh':  { n: '平飼い鶏 モモ',      p:  980 },
  'chicken-minced': { n: '平飼い鶏 ミンチ',    p:  800 }
};
var SUB_ADDON_DISCOUNT = 0.10;  // 定期便と同時購入で 10%OFF

var SUB_APP_HEADERS = ['ts','plan','customer_json','addons_json','追加購入','追加金額','お客様名'];

/* アドオン配列 → 人が読める1行 + 合計金額。
   フロントが price を送ってきていればそれを使い、無ければマスタから 10%OFF で計算する。 */
function subAddonSummary(addons) {
  var list = (addons && addons.length) ? addons : [];
  var parts = [], total = 0;
  for (var i = 0; i < list.length; i++) {
    var a = list[i] || {};
    var m = SUB_ADDONS[a.id] || {};
    var name = a.name || m.n || a.id || '(不明)';
    var qty  = Number(a.qty) || 1;
    var unit = (a.price !== undefined && a.price !== null && a.price !== '')
             ? Number(a.price)
             : (m.p ? Math.round(m.p * (1 - SUB_ADDON_DISCOUNT)) : 0);
    parts.push(name + '×' + qty);
    total += unit * qty;
  }
  return { text: parts.join(' / '), total: total, count: list.length };
}

function logSubscriptionApplication(body) {
  const sh = sheet('subscription_applications', SUB_APP_HEADERS);
  /* 既存シートは4列で作られている。見出しを足す（何度走らせても同じ結果になる）。 */
  if (sh.getLastColumn() < SUB_APP_HEADERS.length) {
    sh.getRange(1, 1, 1, SUB_APP_HEADERS.length).setValues([SUB_APP_HEADERS]);
    sh.setFrozenRows(1);
  }
  const cust = body.customer || {};
  const sum  = subAddonSummary(body.addons);
  sh.appendRow([
    new Date(),
    body.plan || '',
    JSON.stringify(cust),
    JSON.stringify(body.addons || []),
    sum.text,
    sum.total,
    cust.name || ''
  ]);
  /* 追加購入があった申込は、シートを開いた瞬間に気づけるよう赤背景＋太字にする。 */
  if (sum.count > 0) {
    sh.getRange(sh.getLastRow(), 1, 1, SUB_APP_HEADERS.length)
      .setBackground('#F8D7DA')
      .setFontWeight('bold');
  }
  return jsonResponse({ ok:true });
}

/* 既に入っている行にも「追加購入」「追加金額」「お客様名」を埋め、
   アドオン有りの行を赤くする。何度実行しても同じ結果になる。 */
function backfillSubscriptionAddons() {
  const sh = sheet('subscription_applications', SUB_APP_HEADERS);
  if (sh.getLastColumn() < SUB_APP_HEADERS.length) {
    sh.getRange(1, 1, 1, SUB_APP_HEADERS.length).setValues([SUB_APP_HEADERS]);
    sh.setFrozenRows(1);
  }
  const last = sh.getLastRow();
  if (last < 2) return { ok:true, rows:0, marked:0 };
  const data = sh.getRange(2, 1, last - 1, 4).getValues();
  const out = [], marked = [];
  for (var i = 0; i < data.length; i++) {
    var cust = {}, addons = [];
    try { cust = JSON.parse(data[i][2] || '{}'); } catch (e) {}
    try { addons = JSON.parse(data[i][3] || '[]'); } catch (e) {}
    var sum = subAddonSummary(addons);
    out.push([sum.text, sum.total, cust.name || '']);
    if (sum.count > 0) marked.push(i + 2);
  }
  sh.getRange(2, 5, out.length, 3).setValues(out);
  for (var j = 0; j < marked.length; j++) {
    sh.getRange(marked[j], 1, 1, SUB_APP_HEADERS.length)
      .setBackground('#F8D7DA').setFontWeight('bold');
  }
  return { ok:true, rows: out.length, marked: marked.length };
}

/* GET staff_subscription_addons — 管理画面の「定期便の追加購入」一覧。
   追加購入があった申込だけを新しい順に返す。 */
function staffSubscriptionAddons() {
  const sh = sheet('subscription_applications', SUB_APP_HEADERS);
  const last = sh.getLastRow();
  if (last < 2) return jsonResponse({ ok:true, rows: [] });
  const data = sh.getRange(2, 1, last - 1, 4).getValues();
  const rows = [];
  for (var i = 0; i < data.length; i++) {
    var addons = [];
    try { addons = JSON.parse(data[i][3] || '[]'); } catch (e) {}
    if (!addons.length) continue;
    var cust = {};
    try { cust = JSON.parse(data[i][2] || '{}'); } catch (e) {}
    var sum = subAddonSummary(addons);
    rows.push({
      ts: data[i][0],
      plan: data[i][1],
      name: cust.name || '',
      email: cust.email || '',
      phone: cust.phone || '',
      items: sum.text,
      total: sum.total,
      count: sum.count
    });
  }
  rows.reverse();  /* 新しい順 */
  return jsonResponse({ ok:true, rows: rows });
}

/* ============================================================
   POST: request_otp / verify_otp (マイページ認証)
   ============================================================ */
/* ✉️ ログインコード送信のガード（2026-09-10 追加）
   以前は「誰のアドレスにでも」【江田畜産】ログイン用 6桁コードを送っていた。
   いたずらや自動プログラムで無関係の人に送られると迷惑メール報告が積み上がり、
   注文確認メールや発送メールまで迷惑メール扱いされる（Gmailの1日の送信上限も食い潰す）。
   → ①注文者/顧客として登録のあるアドレスにだけ送る
     ②同じアドレスへは60秒に1回・24時間に10回まで
   画面には常に同じ「送りました」を返す（登録の有無を外から判別させないため）。 */
function isKnownCustomerEmail_(email) {
  const target = String(email || '').trim().toLowerCase();
  if (!target) return false;
  try {
    const sh = ss().getSheetByName('customers');
    if (sh) {
      const data = sh.getDataRange().getValues();
      if (data.length >= 2) {
        const idx = data[0].indexOf('email');
        if (idx !== -1) {
          for (let i = 1; i < data.length; i++) {
            if (String(data[i][idx] || '').trim().toLowerCase() === target) return true;
          }
        }
      }
    }
  } catch (e) { /* customers が読めなければ orders で判定する */ }
  try {
    const osh = ss().getSheetByName('orders');
    if (osh) {
      const od = osh.getDataRange().getValues();
      if (od.length >= 2) {
        const oi = od[0].indexOf('customer_email');
        if (oi !== -1) {
          for (let i = 1; i < od.length; i++) {
            if (String(od[i][oi] || '').trim().toLowerCase() === target) return true;
          }
        }
      }
    }
  } catch (e) { /* noop */ }
  /* ③ 旧カート(Shopify/WIX)の名簿。LegacyCustomers.js（本番GASのみ・公開リポジトリには置かない） */
  try {
    if (typeof legacyCustomerByEmail_ === 'function' && legacyCustomerByEmail_(target)) return true;
  } catch (e) { /* noop */ }
  return false;
}

function otpThrottled_(sh, email) {
  const target = String(email || '').trim().toLowerCase();
  try {
    const data = sh.getDataRange().getValues();
    const now = Date.now();
    let within24h = 0;
    for (let i = data.length - 1; i >= 1; i--) {
      if (String(data[i][0] || '').trim().toLowerCase() !== target) continue;
      const issued = new Date(data[i][2]).getTime() - 10*60*1000; // expires_at は発行時刻+10分
      if (isNaN(issued)) continue;
      const age = now - issued;
      if (age > 24*60*60*1000) break;   // これより前は全部24時間より古い
      if (age < 60*1000) return true;   // 60秒に1回
      within24h++;
      if (within24h >= 10) return true; // 24時間に10回
    }
  } catch (e) { /* 読めないときは止めない */ }
  return false;
}

function requestOtp(body) {
  if (!body.email) throw new Error('email required');
  const sh = sheet('otps', ['email','otp','expires_at','used']);
  /* 送っても送らなくても同じ返事を返す（登録の有無を外から判別させない） */
  const silentOk = jsonResponse({ ok:true, expires_in: 600 });
  if (otpThrottled_(sh, body.email)) return silentOk;
  if (!isKnownCustomerEmail_(body.email)) return silentOk;
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  sh.appendRow([body.email, otp, new Date(Date.now() + 10*60*1000), false]); // 10分有効

  MailApp.sendEmail({
    to: body.email,
    name: BRAND_MAIL.sender,
    subject: '【江田畜産】ログイン用 6桁コード',
    body: '江田畜産マイページ ログイン用コード:\n\n' + otp + '\n\n' +
          'このコードは 10 分間有効です。\n心当たりがない場合はこのメールを破棄してください。\n\n' +
          '江田畜産株式会社\nhttps://eda-livestock.com/'
  });
  return jsonResponse({ ok:true, expires_in: 600 });
}

function verifyOtp(body) {
  // フロントは "code" を送るが旧仕様 "otp" もサポート
  const code = body.code || body.otp;
  if (!body.email || !code) throw new Error('email and code required');
  const sh = sheet('otps');
  const data = sh.getDataRange().getValues();
  for (let i = data.length - 1; i >= 1; i--) {
    if (data[i][0] === body.email && String(data[i][1]) === String(code) && !data[i][3] && new Date(data[i][2]) > new Date()) {
      sh.getRange(i+1, 4).setValue(true); // used
      const orders = getOrdersByEmail(body.email);
      const customer = getCustomerByEmail(body.email, orders);
      /* 2026-09-10: 発行しっぱなしだった合言葉を sessions タブに保管する */
      const token = authIssue_(body.email, 'otp', AUTH_DEFAULT_DAYS);
      attachCardToCustomer(customer, orders);
      return jsonResponse({ ok:true, success: true, token: token, customer: customer, orders: orders });
    }
  }
  return jsonResponse({ ok:false, success: false, error: 'Invalid or expired OTP' });
}

function getOrdersByEmail(email) {
  try {
    const sh = sheet('orders');
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return [];
    const headers = data[0];
    const emailIdx = headers.indexOf('customer_email');
    if (emailIdx === -1) return [];
    const orders = [];
    for (let i = 1; i < data.length; i++) {
      if (data[i][emailIdx] === email) {
        const o = {};
        headers.forEach((h, idx) => { o[h] = data[i][idx]; });
        // 注文明細を items にパース。🔴 orders シートの列名は items_json で o.items は存在しないため
        //   items_json を読む（旧コードは o.items を見ており mypage/LINE/OTP で明細が常に空だった。2026-06-08修正）。
        if (typeof o.items_json === 'string' && o.items_json) {
          try { o.items = JSON.parse(o.items_json); } catch (_) { o.items = []; }
        } else if (typeof o.items === 'string') {
          try { o.items = JSON.parse(o.items); } catch (_) { o.items = []; }
        }
        // mypage は o.status を見るが orders シートは payment_status 列のみ → 正規化して補完。
        //   発送済(伝票番号あり or payment_status=shipped/delivered)→ shipped/delivered、それ以外は pending(発送準備中)。
        //   これが無いと「発送前なのに発送済」誤表示・履歴バッジが常に準備中、になる(配送希望日機能で顕在化)。
        var _ps = String(o.payment_status || '').toLowerCase();
        o.status = (_ps === 'shipped' || _ps === 'delivered') ? _ps : (o.tracking_number ? 'shipped' : 'pending');
        /* 2026-12-09: 旧カート(WIX/Shopify)から移した過去のお届けは payment_status='legacy'。
           売上集計は paid/shipped/delivered だけを数えるので二重計上にならず、
           マイページでは「お届け済み」として履歴に並ぶ。未発送アラート(paidのみ)にも乗らない。 */
        if (_ps.indexOf('legacy') === 0) { o.status = 'delivered'; o.is_legacy = true; }
        // 発送前の注文に「発送予定日」を添える（マイページの発送準備中カードで表示）。
        //   通知（LINE/メール）と同じ shipEtaForOrderRow_ を使う＝言った日と画面の日がズレない。
        var _eta = shipEtaForOrderRow_(o);
        o.ship_eta = shipEtaYmd_(_eta);
        o.ship_eta_label = shipEtaLabel_(_eta);
        orders.push(o);
      }
    }
    return orders.reverse().slice(0, 50);
  } catch (e) {
    return [];
  }
}

function getCustomerByEmail(email, ordersHint) {
  /* 旧カート定期便の方に切り替え案内を出す。中身は従来どおり getCustomerByEmailBase_ */
  return attachSwitchOffer_(getCustomerByEmailBase_(email, ordersHint));
}

function getCustomerByEmailBase_(email, ordersHint) {
  // customers マスタから取得 (なければ orders から集計)
  try {
    const sh = ss().getSheetByName('customers');
    if (sh) {
      const data = sh.getDataRange().getValues();
      if (data.length >= 2) {
        const headers = data[0];
        const emailIdx = headers.indexOf('email');
        for (let i = 1; i < data.length; i++) {
          if (data[i][emailIdx] === email) {
            const c = {};
            headers.forEach((h, idx) => { c[h] = data[i][idx]; });
            // 集計情報を ordersHint から補完
            if (ordersHint && ordersHint.length) {
              c.total_orders = ordersHint.length;
              c.total_spent = ordersHint.reduce((s, o) => s + (Number(o.total) || 0), 0);
            }
            return c;
          }
        }
      }
    }
  } catch (e) { /* fallthrough */ }
  // orders だけから生成
  const orders = ordersHint || getOrdersByEmail(email);
  /* 旧カート(Shopify/WIX)の名簿にあればお名前を使う。
     無いと「メールの@より前」がそのままお名前として画面に出てしまう。 */
  let legacyHit = null;
  try { if (typeof legacyCustomerByEmail_ === 'function') legacyHit = legacyCustomerByEmail_(email); } catch (e) {}
  const c = { email: email, name: (legacyHit && legacyHit.name) || email.split('@')[0] };
  if (legacyHit) c.legacy_src = legacyHit.src;
  c.total_orders = orders.length;
  c.total_spent = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  // 直近注文の名前を使う
  if (orders.length && orders[0].customer_name) c.name = orders[0].customer_name;
  return c;
}

/* ============================================================
   カード情報を Stripe から取得（マイページ表示用）
   - 注文の session_id（cs_...）から Checkout Session → PaymentIntent →
     PaymentMethod / Charge の card を取得し brand/last4/exp を返す。
   - CacheService で session 単位にキャッシュ（カード情報は不変・6h）。
   - 取得不可なら null（マイページは「カード未登録」へフォールバック）。失敗しても決して throw しない。
   ============================================================ */
function getCardInfoFromOrders(orders) {
  try {
    if (!orders || !orders.length) return null;
    var STRIPE = cfg('STRIPE_SECRET_KEY');
    if (!STRIPE) return null;
    // 最新の注文（getOrdersByEmail は reverse 済 = 先頭が最新）から cs_ セッションを探す
    var sessionId = '';
    for (var i = 0; i < orders.length; i++) {
      var sid = String((orders[i] || {}).session_id || '');
      if (sid.indexOf('cs_') === 0) { sessionId = sid; break; }
    }
    if (!sessionId) return null;
    var cache = CacheService.getScriptCache();
    var ckey = 'cardinfo_' + sessionId;
    var hit = cache.get(ckey);
    if (hit) { try { return JSON.parse(hit); } catch (e) {} }
    var url = 'https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sessionId) +
              '?expand[]=payment_intent.payment_method&expand[]=payment_intent.latest_charge';
    var res = UrlFetchApp.fetch(url, { method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true });
    var session = JSON.parse(res.getContentText());
    if (!session || session.error) return null;
    var pi = session.payment_intent || {};
    var card = (pi.payment_method && pi.payment_method.card) ||
               (pi.latest_charge && pi.latest_charge.payment_method_details && pi.latest_charge.payment_method_details.card) || null;
    if (!card || !card.last4) return null;
    var mm = card.exp_month ? ('0' + card.exp_month).slice(-2) : '';
    var yy = card.exp_year ? String(card.exp_year).slice(-2) : '';
    var info = { brand: card.brand || '', last4: String(card.last4), exp: (mm && yy) ? (mm + '/' + yy) : '' };
    try { cache.put(ckey, JSON.stringify(info), 21600); } catch (e) {}
    return info;
  } catch (e) {
    return null;
  }
}

/* customer に card_brand/card_last4/card_exp を付与（既にあれば何もしない・失敗しても customer をそのまま返す） */
function attachCardToCustomer(customer, orders) {
  /* マイページの定期便タブ用。LINEログイン経由でも必ず定期便が出るよう、
     customer を返す全経路が通るこの関数で付ける（2026-09-07）。 */
  try {
    if (customer && customer.subscription === undefined) {
      customer.subscription = subscriptionForCustomer_(customer.email || '', orders);
    }
  } catch (_se) {
    if (customer) customer.subscription_error = String((_se && _se.message) || _se);
  }
  try {
    if (!customer || customer.card_last4) return customer;
    // 保存カード(Stripe Customer の payment method)優先 → 無ければ直近注文の charge から
    var ci = (customer.email ? getSavedCardForEmail(customer.email) : null) || getCardInfoFromOrders(orders);
    if (ci && ci.last4) {
      customer.card_brand = ci.brand;
      customer.card_last4 = ci.last4;
      customer.card_exp = ci.exp;
    }
  } catch (e) {}
  return customer;
}

/* email から Stripe Customer を検索（無ければ作成）。cus_ id を返す。失敗時は ''。 */
function getOrCreateStripeCustomer(email, name) {
  var STRIPE = cfg('STRIPE_SECRET_KEY');
  if (!STRIPE || !email) return '';
  var listRes = UrlFetchApp.fetch('https://api.stripe.com/v1/customers?email=' + encodeURIComponent(email) + '&limit=1', {
    method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
  });
  var list = JSON.parse(listRes.getContentText());
  if (list && list.data && list.data.length) return list.data[0].id;
  var createRes = UrlFetchApp.fetch('https://api.stripe.com/v1/customers', {
    method: 'post', payload: flattenForm({ email: email, name: name || '' }),
    headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
  });
  var created = JSON.parse(createRes.getContentText());
  return (created && created.id) ? created.id : '';
}

/* (A) Stripe Customer に保存されたカード(既定 payment method / card)を返す。
   - マイページ表示の最優先ソース（顧客が start_card_setup や決済で保存したカード）。
   - 取得不可なら null。CacheService 300s（カード変更後の鮮度を確保）。失敗しても throw しない。 */
function getSavedCardForEmail(email) {
  try {
    var STRIPE = cfg('STRIPE_SECRET_KEY');
    if (!STRIPE || !email) return null;
    var cache = CacheService.getScriptCache();
    var ckey = 'savedcard_' + email;
    var hit = cache.get(ckey);
    if (hit) { try { var p = JSON.parse(hit); return p && p.__none ? null : p; } catch (e) {} }
    var listRes = UrlFetchApp.fetch('https://api.stripe.com/v1/customers?email=' + encodeURIComponent(email) + '&limit=1', {
      method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
    });
    var list = JSON.parse(listRes.getContentText());
    if (!list || !list.data || !list.data.length) { cache.put(ckey, JSON.stringify({ __none: true }), 300); return null; }
    var cus = list.data[0];
    var card = null;
    var pmId = cus.invoice_settings && cus.invoice_settings.default_payment_method;
    if (pmId) {
      var pmRes = UrlFetchApp.fetch('https://api.stripe.com/v1/payment_methods/' + pmId, {
        method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
      });
      var pm = JSON.parse(pmRes.getContentText());
      if (pm && pm.card) card = pm.card;
    }
    if (!card) {
      var pmsRes = UrlFetchApp.fetch('https://api.stripe.com/v1/payment_methods?customer=' + cus.id + '&type=card&limit=1', {
        method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
      });
      var pms = JSON.parse(pmsRes.getContentText());
      if (pms && pms.data && pms.data.length) card = pms.data[0].card;
    }
    if (!card || !card.last4) { cache.put(ckey, JSON.stringify({ __none: true }), 300); return null; }
    var mm = card.exp_month ? ('0' + card.exp_month).slice(-2) : '';
    var yy = card.exp_year ? String(card.exp_year).slice(-2) : '';
    var info = { brand: card.brand || '', last4: String(card.last4), exp: (mm && yy) ? (mm + '/' + yy) : '' };
    cache.put(ckey, JSON.stringify(info), 300);
    return info;
  } catch (e) {
    return null;
  }
}

/* ============================================================
   POST start_card_setup { email, line_uid, return_url }
   - 顧客が自分でカードを登録/差し替えできるよう、Stripe Checkout(mode=setup)の
     ホスト画面 URL を発行する。カード番号は Stripe 側でのみ入力＝当社は非保持(PCI安全)。
   - email から Stripe Customer を検索/作成し、そこへ紐付ける(将来の決済で再利用可)。
   - 返り値: { ok:true, url }。失敗は { ok:false, error }。
   ============================================================ */
function startCardSetup(body) {
  try {
    var email = (body && body.email) ? String(body.email).trim() : '';
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return jsonResponse({ ok:false, error:'メールアドレスが不正です' });
    }
    var STRIPE = cfg('STRIPE_SECRET_KEY');
    if (!STRIPE) return jsonResponse({ ok:false, error:'STRIPE_SECRET_KEY 未設定' });

    // 1) email で Stripe Customer を検索（無ければ作成）
    var cusId = '';
    var listRes = UrlFetchApp.fetch('https://api.stripe.com/v1/customers?email=' + encodeURIComponent(email) + '&limit=1', {
      method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
    });
    var list = JSON.parse(listRes.getContentText());
    if (list && list.data && list.data.length) {
      cusId = list.data[0].id;
    } else {
      var nm = '';
      try { var c = getCustomerByEmail(email, null); nm = (c && c.name) || ''; } catch (e) {}
      var createRes = UrlFetchApp.fetch('https://api.stripe.com/v1/customers', {
        method: 'post', payload: flattenForm({ email: email, name: nm }),
        headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
      });
      var created = JSON.parse(createRes.getContentText());
      if (created.error) return jsonResponse({ ok:false, error:'Stripe(customer): ' + created.error.message });
      cusId = created.id;
    }

    // 2) 戻り先(mypage)。クライアント指定を優先・http(s) のみ許可。
    var ret = (body && body.return_url) ? String(body.return_url) : '';
    if (!/^https?:\/\//i.test(ret)) ret = cfg('CANCEL_URL') || 'https://www.eda-livestock.com/mypage.html';
    var sep = (ret.indexOf('?') >= 0) ? '&' : '?';

    // 3) mode=setup の Checkout Session を生成 → ホスト画面 URL を返す
    var params = flattenForm({
      mode: 'setup',
      customer: cusId,
      payment_method_types: ['card'],
      locale: 'ja',
      success_url: ret + sep + 'card=saved',
      cancel_url: ret + sep + 'card=cancel'
    });
    var res = UrlFetchApp.fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'post', payload: params,
      headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true
    });
    var data = JSON.parse(res.getContentText());
    if (data.error) return jsonResponse({ ok:false, error:'Stripe(session): ' + data.error.message });
    log('start_card_setup', { email: email, customer: cusId });
    return jsonResponse({ ok:true, url: data.url });
  } catch (e) {
    return jsonResponse({ ok:false, error: String(e) });
  }
}

/* GET ?action=customer_lookup&email=xxx (Token認証推奨だが、デモ用に直接ルックアップも可) */
function customerLookup(params) {
  const email = params.email;
  if (!email) return jsonResponse({ success:false, message:'email required' });
  // S3: email形式の検証（不正値・ワイルドカード的入力を弾く）
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email).trim())) {
    return jsonResponse({ success:false, message:'invalid email' });
  }
  const requestUid = params.line_uid ? String(params.line_uid).trim() : '';
  try {
    var _lk = CacheService.getScriptCache().get('lookup_' + String(email).toLowerCase());
    if (_lk) return ContentService.createTextOutput(_lk).setMimeType(ContentService.MimeType.JSON);
  } catch (_c) {}
  const orders = getOrdersByEmail(email);
  const customer = getCustomerByEmail(email, orders);
  // S3 IDOR対策（任意・既定OFF）: ENFORCE_LOOKUP_UID=true のとき、
  //   line_uid 登録済みの顧客は一致する line_uid が無いと照会できない。
  //   既定OFF=従来どおりemailのみで照会可（決済直後の非LINEフォールバックを壊さない）。
  //   LINE導線が安定したら true にして本人確認を強制する。
  if (customer && (cfg('ENFORCE_LOOKUP_UID') === 'true')) {
    const storedUid = customer.line_uid ? String(customer.line_uid).trim() : '';
    if (storedUid && storedUid !== requestUid) {
      log('customer_lookup_denied', { email: email, reason: 'uid_mismatch' });
      return jsonResponse({ success:false, message:'verification required', code:'UID_REQUIRED' });
    }
  }
  log('customer_lookup', { email: email, withUid: !!requestUid });
  attachCardToCustomer(customer, orders);
  try { if (customer) customer.subscription = subscriptionForCustomer_(email, orders); }
  catch (_e) { if (customer) customer.subscription_error = String((_e && _e.message) || _e); }   /* マイページの定期便タブ */
  try { CacheService.getScriptCache().put('lookup_' + String(email).toLowerCase(),
        JSON.stringify({ success:true, customer: customer, orders: orders }), 60); } catch (_c) {}   /* 60秒だけ覚えて表示を速く */
  return jsonResponse({ success:true, customer: customer, orders: orders });
}

/* ============================================================
   POST: skip_subscription / cancel_subscription
   ============================================================ */
/* ============================================================
   旧カート(WIX/Shopify)のお客様の操作を1アドレスへ通知
   ------------------------------------------------------------
   2026-12-10 田崎さん決定。
   新ECのマイページは「定期便マスター」タブにメールが載っていれば
   カートに関係なくセルフ操作のボタンを出す。ところが旧カート
   (WIX / Shopify)のご契約は、押されても実際の課金・発送に一切
   連動しない（このコードから Wix / Shopify を触る経路は無い）。
   気づかないまま放置されると「操作したのに止まっていない」になるので、
   旧カートのお客様が触ったときだけ、担当1人に1通だけ飛ばす。

   ・宛先は LEGACY_CART_ALERT_TO の1箇所だけ。変えるときはそこを直す。
   ・旧カートのときは「新しい通知1通だけ」。従来のスタッフ通知は出さない
     （田崎さん指示。判定は "メールを送れたか" ではなく "旧カートか" で行う。
       連打よけで送信を見送った回も従来通知を出さない＝連打で鳴り続けない）。
   ・新ECのご契約は従来どおり。ここは一切さわらない。
   ============================================================ */

/* 🔸 通知先はこの1行だけ。変更はここを書き換える。 */
var LEGACY_CART_ALERT_TO = 'r.tasaki@eda-livestock.com';

/* 送信の控え。2026-12-11 に「GAS は送信を完了したのに受信箱のどこにも無い」が起きた。
   原因は追えなかった（GCP未連携でCloudログが無い）ので、メールに頼らず表にも残す。
   ここが埋まっていれば、メールが届かなくても誰がいつ何を押したかは分かる。 */
var LEGACY_CART_LOG_TAB = '旧カート通知ログ';
var LEGACY_CART_LOG_HEADERS = ['日時', 'お客様名', 'メール', 'カート', '操作', '対象', '送信結果'];

/* 1行足す。失敗しても通知やお客様の操作は止めない。 */
function legacyCartLogRow_(info, email, actionLabel, detail, result) {
  try {
    var sh = sheet(LEGACY_CART_LOG_TAB, LEGACY_CART_LOG_HEADERS);
    sh.appendRow([
      Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss'),
      (info && info.name) || '',
      String(email || ''),
      (info && info.cart) || '',
      String(actionLabel || ''),
      String(detail || ''),
      String(result || '')
    ]);
  } catch (e) {
    try { log('legacy_cart_log_error', { email: email, error: e && e.message }); } catch (e2) {}
  }
}

/* 定期便マスターの「区分」を引く。
   WIX / shopify なら { cart:'WIX'|'Shopify', name:'…' }、新EC・該当なし・解約済みは null。 */
function legacyCartForEmail_(email) {
  try {
    var em = String(email || '').trim().toLowerCase();
    if (!em) return null;
    var sh = ss().getSheetByName('定期便マスター');
    if (!sh) return null;
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return null;
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iMail = h.indexOf('メール'), iKbn = h.indexOf('区分'),
        iName = h.indexOf('名前'), iCancel = h.indexOf('解約日');
    var iState = h.indexOf('状態');
    if (iMail < 0 || iKbn < 0) return null;

    /* 🔴 同じメールが複数行にあることがある（旧カートで停止 → 新ECで再契約 など）。
       先頭行で決めると、移行済みの方を旧カート扱いしてしまう（例: 高橋和也さんは
       Shopify停止行と新EC有効行の2行）。そこで
       「解約日が空 かつ 状態=有効」の行を優先して1行選ぶ。

       ⚠ ここはメール一致だけ。subscriptionForCustomer_ はメールで外れたとき
          「メール欄が空の行を氏名一致で拾う」フォールバックを持つが、こちらには無い
          （氏名は注文から引くため、この関数には渡ってこない）。
          つまり定期便マスターのメール欄が空の旧カート行は拾えず、従来通知のままになる。
          2026-12-10 時点の実データでは WIX 9行・shopify 14行すべてメールが入っており
          取り落ちは0件。将来メール欄が空の旧カート行を足すときは、ここも直すこと。 */
    var cands = [];
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iMail] || '').trim().toLowerCase() !== em) continue;
      cands.push({
        kbn:   String(d[i][iKbn] || '').trim().toLowerCase(),
        name:  iName >= 0 ? String(d[i][iName] || '').trim() : '',
        state: iState >= 0 ? String(d[i][iState] || '').trim() : '',
        cancelled: iCancel >= 0 ? !!String(d[i][iCancel] || '').trim() : false
      });
    }
    if (!cands.length) return null;

    var pick = null;
    for (var c = 0; c < cands.length; c++) {
      if (!cands[c].cancelled && cands[c].state.indexOf('有効') >= 0) { pick = cands[c]; break; }
    }
    if (!pick) return null;                     /* 有効な行が無い＝解約済み・停止中 → 通知しない */

    /* 区分の表記ゆれを吸収する（実データは WIX / shopify / 新EC の3種だが、
       手入力の列なので「Wix（停止）」のような書き方が将来入りうる）。
       どれにも当たらない値は、黙って新EC扱いにせずログに残して気づけるようにする。 */
    if (pick.kbn.indexOf('wix') >= 0)     return { cart: 'WIX',     name: pick.name };
    if (pick.kbn.indexOf('shopify') >= 0) return { cart: 'Shopify', name: pick.name };
    if (pick.kbn.indexOf('新ec') < 0 && pick.kbn !== '新ec' && pick.kbn.indexOf('新') !== 0) {
      log('legacy_cart_unknown_kbn', { email: em, kbn: pick.kbn });
    }
    return null;                                                          /* 新EC */
  } catch (e) {
    log('legacy_cart_lookup_error', { email: email, error: e && e.message });
    return null;                                   /* 読めないときは従来通知にまかせる */
  }
}

/* セルフ操作の通知。
   戻り値 true = 旧カートのお客様だった（＝呼び出し側は従来のスタッフ通知を出さない）。
   送信できたかどうかでは分けない。連打よけで見送った回も true を返す。 */
function legacyCartAlert_(email, actionLabel, detailLines) {
  var info = legacyCartForEmail_(email);
  if (!info) return false;                         /* 新EC → 従来どおり */
  /* 🔴 try の外で持つ。中で宣言すると、キャッシュ取得など送信より前で落ちた回に
     undefined のまま catch に入り、送ってもいないのに「送信失敗」と記録してしまう。 */
  var _sent = false;
  try {
    /* 連打よけ: 同じ方・同じ操作は10分に1通だけ。
       記録(subscription_actions)と画面表示は従来どおり毎回動く。 */
    var ck = 'lca_' + String(email).trim().toLowerCase() + '_' + actionLabel;
    var cache = CacheService.getScriptCache();
    if (cache.get(ck)) {
      log('legacy_cart_alert_skipped', { email: email, action: actionLabel, reason: '10分以内の重複' });
      return true;
    }

    /* 送信は MailApp のまま（2026-12-11 田崎さん判断）。
       GmailApp にすれば Gmail の「送信済み」に残って追跡しやすくなるが、
       GmailApp が要求するスコープは https://mail.google.com/ の1本だけで、
       これはメールボックス全体の読み書きを含む。誰でも叩けるウェブアプリに
       付ける権限としては大きすぎる。追跡は下の「旧カート通知ログ」タブで足りる。 */
    var _detail = (detailLines || []).join(' ／ ');
    MailApp.sendEmail({
      to: LEGACY_CART_ALERT_TO,
      subject: '【要手配・' + info.cart + '】定期便 ' + actionLabel + '／' + (info.name || email),
      body: [
        'お客様名: ' + (info.name || '(定期便マスターに氏名なし)'),
        'メール:   ' + email,
        'カート:   ' + info.cart,
        '操作:     ' + actionLabel,
        '操作日時: ' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm')
      ].concat(detailLines || []).concat([
        '',
        '─────────────────────────────',
        '⚠ この操作は ' + info.cart + ' の実際のご契約には連動していません。',
        '   課金も発送も止まりません。' + info.cart + ' の管理画面と',
        '   「定期便マスター」タブを手で直してください。',
        '─────────────────────────────'
      ]).join('\n')
    });
    _sent = true;                                  /* ここを過ぎたら送信は済んでいる */
    /* 送れたときだけ連打よけを立てる。先に立てると、送信に失敗した回まで
       「送った」ことにしてしまう。 */
    cache.put(ck, '1', 600);
    log('legacy_cart_alert_sent', { email: email, cart: info.cart, action: actionLabel });
    legacyCartLogRow_(info, email, actionLabel, _detail, '送信');
  } catch (e) {
    /* 権限切れ・日次上限などで送れなかった回。黙って消すと課金も発送も止まらないまま
       誰も気づけないので、従来のスタッフ通知に落とす（この回は送れていないので二重にならない）。 */
    log('legacy_cart_alert_error', { email: email, action: actionLabel, error: e && e.message });
    legacyCartLogRow_(info, email, actionLabel, (detailLines || []).join(' ／ '),
                      _sent ? '送信済み(後続で失敗): ' + (e && e.message) : '失敗: ' + (e && e.message));
    /* 送信そのものは済んでいて、そのあとの処理(cache.put など)で落ちた回は
       従来通知を出さない。出すと2通になる。 */
    return _sent;
  }
  return true;
}

/* LINE連携が済んだときの通知。初回連携のときだけ呼ぶこと（lineLinkAccount 側で判定）。 */
function legacyCartLinkAlert_(email, displayName) {
  var info = legacyCartForEmail_(email);
  if (!info) return;
  try {
    /* こちらも MailApp のまま（理由は legacyCartAlert_ と同じ）。 */
    MailApp.sendEmail({
      to: LEGACY_CART_ALERT_TO,
      subject: '【' + info.cart + '】LINE連携が完了しました／' + (info.name || email),
      body: [
        'お客様名:   ' + (info.name || '(定期便マスターに氏名なし)'),
        'LINE表示名: ' + (displayName || '(なし)'),
        'メール:     ' + email,
        'カート:     ' + info.cart,
        '連携日時:   ' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm'),
        '',
        '─────────────────────────────',
        '⚠ この方は旧カート(' + info.cart + ')のご契約です。',
        '   マイページのセルフ操作（スキップ・一時停止・隔月・商品追加・解約）は',
        '   実際のご契約に連動しません。操作が入ったら手で処理してください。',
        '─────────────────────────────'
      ].join('\n')
    });
    log('legacy_cart_link_alert_sent', { email: email, cart: info.cart });
    legacyCartLogRow_(info, email, 'LINE連携', 'LINE表示名: ' + (displayName || '(なし)'), '送信');
  } catch (e) {
    log('legacy_cart_link_alert_error', { email: email, error: e && e.message });
    legacyCartLogRow_(info, email, 'LINE連携', 'LINE表示名: ' + (displayName || '(なし)'),
                      '失敗: ' + (e && e.message));
  }
}

function skipSubscription(body) {
  // 実 Stripe で skip するなら 次回 invoice の period_end 操作が必要だが
  // シンプル運用: スタッフへメール通知 + シート記録
  const sh = sheet('subscription_actions', ['ts','email','action','subscription_id','note']);
  var _pause = /pause/i.test(String(body.reason || body.note || ''));
  var _target = _pause ? null : subNextDeliveryForEmail_(body.email || '');
  var _targetYmd = _target ? _subYmd_(_target) : '';
  var _after = _target ? _subYmd_(new Date(_target.getFullYear(), _target.getMonth() + 1, 1)) : '';
  sh.appendRow([new Date(), body.email || '', _pause ? 'pause' : 'skip', body.subscription_id || '',
    (_pause ? '一時停止' : '対象:' + _targetYmd) + ((body.note || body.reason) ? ' / ' + (body.note || body.reason) : '')]);
  subCacheClear_(body.email || '');

  var _stripe = subStripeApply_(_pause ? 'pause' : 'skip', body.email || '');

  /* 旧カート(WIX/Shopify)のお客様は新しい通知1通だけ。新ECは従来どおり。 */
  var _legacy = legacyCartAlert_(body.email || '', _pause ? '一時停止' : '次回をスキップ', [
    _pause ? '対象:     一時停止（再開のご連絡まで）'
           : '対象:     ' + _targetYmd + ' のお届け（次回は ' + _after + '）',
    '備考:     ' + (body.note || body.reason || '(なし)')
  ]);
  if (!_legacy) MailApp.sendEmail({
    to: cfg('STAFF_NOTIFICATION_EMAIL') || 'tomoki@eda-livestock.com',
    subject: _pause ? '【江田畜産】定期便 一時停止申請' : '【江田畜産】定期便スキップ申請',
    body: '顧客: ' + body.email + '\n対象: ' + (_pause ? '一時停止（再開のご連絡まで）' : _targetYmd + ' のお届けをスキップ → 次回は ' + _after) + '\n備考: ' + (body.note || body.reason || '(なし)') + '\n\nStripe: ' + _stripe
  });
  if (_subStripeFailed_(_stripe)) return _subStripeFailJson_('スキップ／一時停止');
  return jsonResponse({ ok:true, next_delivery: _after });
}

function cancelSubscription(body) {
  var email = String((body && body.email) || '').trim();
  if (!email) return jsonResponse({ ok:false, error: 'email required' });
  var reason = String((body && body.reason) || '').trim();

  /* 締めの決まり: 毎月19日以降のお申し出は「翌月のお届けをもって終了」、18日までは「即終了」 */
  var today = new Date();
  var day = Number(Utilities.formatDate(today, 'Asia/Tokyo', 'd'));
  var lateInMonth = day >= 19;

  var lastDelivery = '';
  var mode, endText;
  if (lateInMonth) {
    mode = 'cancel_period_end';
    lastDelivery = _subYmd_(subNextDeliveryForEmail_(email));
    endText = lastDelivery + ' のお届けを最後に終了';
  } else {
    mode = 'cancel_now';
    endText = 'すぐに終了（次回のお届けはありません）';
  }

  var sh = sheet('subscription_actions', ['ts','email','action','subscription_id','note']);
  sh.appendRow([new Date(), email, mode, String((body && body.subscription_id) || ''),
    endText + (reason ? ' / 理由:' + reason : '')]);
  subCacheClear_(email);

  var _sx = subStripeApply_(mode, email);

  /* 旧カート(WIX/Shopify)のお客様は新しい通知1通だけ。新ECは従来どおり。 */
  var _legacyCxl = legacyCartAlert_(email, '解約', [
    '終了時期: ' + endText,
    '理由:     ' + (reason || '(未記入)')
  ]);
  if (!_legacyCxl) MailApp.sendEmail({
    to: cfg('STAFF_NOTIFICATION_EMAIL') || 'tomoki@eda-livestock.com',
    subject: '【江田畜産】定期便 解約申請',
    body: 'お客様: ' + email + '\n終了時期: ' + endText + '\n理由: ' + (reason || '(未記入)') +
          '\n\nStripe: ' + _sx
  });
  if (_subStripeFailed_(_sx)) return _subStripeFailJson_('解約');
  return jsonResponse({ ok:true, cancel_note: endText, last_delivery: lastDelivery,
    message: lateInMonth ? ('承りました。' + lastDelivery + ' のお届けを最後に終了します。')
                         : '承りました。次回のお届けはありません。' });
}

/* ============================================================
   GET: public_products / dashboard / line_friends
   ============================================================ */
function publicProducts() {
  // products シートがあれば返す、なければ空配列
  try {
    const sh = ss().getSheetByName('products');
    if (sh) {
      const data = sh.getDataRange().getValues();
      const headers = data[0];
      const products = data.slice(1).map(row => {
        const p = {}; headers.forEach((h, idx) => p[h] = row[idx]);
        return p;
      });
      return jsonResponse({ ok:true, products });
    }
  } catch (e) {}
  return jsonResponse({ ok:true, products: [] });
}

/* 全カタログを1回で返す (shop.html の起動時取得を効率化) */
function publicCatalog() {
  const out = { ok: true, products: [], gifts: [], plans: [] };
  try {
    const sh = ss().getSheetByName('products');
    if (sh) {
      const data = sh.getDataRange().getValues();
      const headers = data[0];
      out.products = data.slice(1).map(row => {
        const p = {}; headers.forEach((h, i) => p[h] = row[i]);
        return p;
      });
    }
  } catch (e) {}
  try {
    const sh = ss().getSheetByName('gifts');
    if (sh) {
      const data = sh.getDataRange().getValues();
      const headers = data[0];
      out.gifts = data.slice(1).map(row => {
        const g = {}; headers.forEach((h, i) => g[h] = row[i]);
        return g;
      }).filter(g => g.published === true || g.published === 'TRUE' || g.published === 'true');
    }
  } catch (e) {}
  try {
    const sh = ss().getSheetByName('subscription_plans');
    if (sh) {
      const data = sh.getDataRange().getValues();
      const headers = data[0];
      out.plans = data.slice(1).map(row => {
        const p = {}; headers.forEach((h, i) => p[h] = row[i]);
        return p;
      }).filter(p => p.published === true || p.published === 'TRUE' || p.published === 'true');
    }
  } catch (e) {}
  return jsonResponse(out);
}

/* 経営サマリー（今月売上・注文件数）。
   🔴 売上ルール（2026-05-31 「売上ズレ事件」の恒久対策。詳細 memory/project_eda_dashboard_accuracy.md）:
     1) 同一 order_number の重複行（Stripe webhook 多重発火の名残）は二重計上しない。
     2) 届け先（destinations_json）の無い注文＝テスト/未完了（実際に発送できない）は売上に計上しない。
     3) フロント(dashboard.html)は更にこの集計に頼らず、画面表示中の実注文から売上を再集計する
        （GAS の /exec→googleusercontent リダイレクト応答がキャッシュされ古い値を返すため）。
     4) 金額は必ず Stripe を一次ソースとして照合してから「正しい」と判断する。
   ※ ¥9,440 表示の真因＝実注文¥3,040 ＋ テスト決済¥6,400(顧客cus_Uake) の合算だった。 */
/* ダッシュボード用: 実 active サブスクの件数と MRR(月額合計・円)を Stripe 実態から算出。
   テスト顧客 cus_Uake 除外。年額は /12 で月次換算。CacheService 600s。失敗時は {count:0,mrr:0}。
   （旧実装は activeSub/mrr を 0 ハードコードで定期便収益が一切反映されなかった。2026-06-02 修正） */
function getActiveSubsSummary() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('active_subs_summary');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var out = { count: 0, mrr: 0 };
  try {
    var STRIPE = cfg('STRIPE_SECRET_KEY');
    if (!STRIPE) return out;
    var TEST_CUS = 'cus_UakeKnQRLIzK9x';
    var startingAfter = '', guard = 0;
    do {
      var url = 'https://api.stripe.com/v1/subscriptions?status=active&limit=100';
      if (startingAfter) url += '&starting_after=' + startingAfter;
      var res = UrlFetchApp.fetch(url, { method: 'get', headers: { 'Authorization': 'Bearer ' + STRIPE }, muteHttpExceptions: true });
      var data = JSON.parse(res.getContentText());
      if (data.error) break;
      (data.data || []).forEach(function (s) {
        if (s.customer === TEST_CUS) return;
        out.count++;
        var item = (s.items && s.items.data && s.items.data[0]) || {};
        var price = item.price || {};
        var amt = Number(price.unit_amount) || 0;
        var interval = (price.recurring && price.recurring.interval) || 'month';
        out.mrr += (interval === 'year') ? Math.round(amt / 12) : amt;
      });
      startingAfter = (data.has_more && data.data.length) ? data.data[data.data.length - 1].id : '';
      guard++;
    } while (startingAfter && guard < 10);
    cache.put('active_subs_summary', JSON.stringify(out), 600);
  } catch (e) { /* fail-open: 0 */ }
  return out;
}

function dashboardSummary(params) {
  const range = params.range || '30d';
  const days = parseInt(range) || 30;
  const since = new Date(Date.now() - days*24*60*60*1000);

  const ordersData = sheet('orders').getDataRange().getValues();
  let revenue = 0, orderCount = 0, customers = {};
  const seenOrders = {}; // 同一 order_number の重複行(webhook多重発火の名残)を二重計上しない
  for (let i = 1; i < ordersData.length; i++) {
    const onum = ordersData[i][0];
    if (onum && seenOrders[onum]) continue;
    if (onum) seenOrders[onum] = true;
    // 届け先の無い注文(=テスト/未完了。実際に発送できない)は売上に計上しない
    var _hasDest = false;
    try { var _dj = JSON.parse(ordersData[i][11] || '[]'); _hasDest = Array.isArray(_dj) && _dj.length > 0; } catch (e) {}
    if (!_hasDest) continue;
    // 社内/テスト注文(@eda-livestock.com)は売上から除外（alertUnshippedOrders と同基準・実態化 2026-06-16）
    var _email = String(ordersData[i][4] || '').toLowerCase();
    if (_email.indexOf('@eda-livestock.com') >= 0) continue;
    const placedAt = new Date(ordersData[i][1]);
    // 入金済(paid)に加え、発送済(shipped)・着荷(delivered)も売上計上する。
    // 🔴 発送処理で payment_status が paid→shipped に変わると売上から消える過小バグの修正(2026-06-16)。
    //    'paid'限定だと発送が進むほどダッシュボード売上が減る逆転現象になっていた。
    var _ps = String(ordersData[i][9] || '').toLowerCase();
    if (placedAt >= since && (_ps === 'paid' || _ps === 'shipped' || _ps === 'delivered')) {
      revenue += Number(ordersData[i][7]) || 0;
      orderCount++;
      customers[ordersData[i][4]] = true;
    }
  }

  const _subs = getActiveSubsSummary(); // 実 active サブスク(Stripe・cus_Uake除外)
  const _lineFriends = getLineFriendCount(); // LINE 友だち数(targetedReaches・1hキャッシュ)。未設定/エラーは0
  const _uniqueBuyers = Object.keys(customers).length; // 期間内の実購入ユニーク顧客数(届け先あり・paid・dedup済)
  // LINE転換率 = 期間内の実購入客 / LINE友だち（新サイト基準。Wix/Shopify移行途中のため低めに出る・実値）
  const _lineConvRate = _lineFriends > 0 ? Math.round((_uniqueBuyers / _lineFriends) * 1000) / 10 : 0;

  return jsonResponse({
    ok: true,
    overview: {
      revenue: revenue,
      revenueDelta: 0,
      orders: orderCount,
      avg: orderCount ? Math.round(revenue / orderCount) : 0,
      activeSub: _subs.count,
      subDelta: 0,
      mrr: _subs.mrr,
      line: _lineFriends,
      lineDelta: 0,
      lineConvRate: _lineConvRate,
      quiz: sheet('quiz_responses').getLastRow() - 1,
      quizDelta: 0,
      quizRate: 0
    }
  });
}

/* ============================================================
   LINE 友だち数 — Messaging API Insight 連携
   ============================================================
   Endpoint:
     GET https://api.line.me/v2/bot/insight/followers?date=YYYYMMDD
   Returns:
     { status: 'ready'|'unready', followers, targetedReaches, blocks }
   注:
     - 当日データは提供されない (前日までの集計値)
     - data.status === 'ready' の時のみ有効
     - 1時間 CacheService で API レート対策
   ============================================================ */
/* LINE 友だち数(targetedReaches)取得の本体。{count,date,cached} または {count:0,date:null,error} を返す。
   1時間キャッシュ('line_friends_count'={count,date})を lineFriends() と dashboardSummary で共用する。 */
function getLineFriendData() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('line_friends_count');
  if (cached) {
    try {
      var c = JSON.parse(cached);
      return { count: c.count, date: c.date, cached: true };
    } catch (e) {}
  }
  var token = cfg('LINE_CHANNEL_TOKEN');
  if (!token) {
    return { count: 0, date: null, error: 'LINE_CHANNEL_TOKEN not set' };
  }
  try {
    // 当日データは提供されないので 1〜2 日前まで遡って 'ready' なものを使う
    var dateStr = null;
    var data = null;
    for (var back = 1; back <= 3; back++) {
      var d = new Date();
      d.setDate(d.getDate() - back);
      var yyyy = d.getFullYear();
      var mm = ('0' + (d.getMonth() + 1)).slice(-2);
      var dd = ('0' + d.getDate()).slice(-2);
      var ds = yyyy + mm + dd;
      var res = UrlFetchApp.fetch(
        'https://api.line.me/v2/bot/insight/followers?date=' + ds,
        {
          method: 'get',
          headers: { 'Authorization': 'Bearer ' + token },
          muteHttpExceptions: true
        }
      );
      if (res.getResponseCode() !== 200) continue;
      var body = JSON.parse(res.getContentText() || '{}');
      if (body && body.status === 'ready') {
        data = body;
        dateStr = ds;
        break;
      }
    }
    if (!data) {
      return { count: 0, date: null, error: 'LINE insight data not ready' };
    }
    // targetedReaches = ブロック除外の有効フォロワー (公式に「友だち」と呼ばれる数)
    // followers = 累計 (ブロック含む)
    var count = (typeof data.targetedReaches === 'number') ? data.targetedReaches : (data.followers || 0);
    // 1 時間キャッシュ
    cache.put('line_friends_count', JSON.stringify({ count: count, date: dateStr }), 3600);
    return { count: count, date: dateStr };
  } catch (e) {
    return { count: 0, date: null, error: e.message };
  }
}

/* LINE 友だち数を数値で返す（dashboardSummary 用）。未設定/エラー/未ready は 0。 */
function getLineFriendCount() {
  return getLineFriendData().count || 0;
}

/* GET ?action=line_friends — 外部API互換の jsonResponse（ok/count/friends/date/cached） */
function lineFriends() {
  var d = getLineFriendData();
  if (d.error && !d.count) {
    return jsonResponse({ ok: false, count: 0, friends: 0, error: d.error });
  }
  return jsonResponse({ ok: true, count: d.count, friends: d.count, date: d.date, cached: !!d.cached });
}

/* ============================================================
   Helpers
   ============================================================ */

function collectItems(body) {
  if (body.items && body.items.length) return body.items;
  const items = [];
  (body.destinations || []).forEach(d => {
    (d.items || []).forEach(i => items.push(i));
  });
  return items;
}

/* ============================================================
   在庫検証: products シートから現在在庫を取得して
   カート内の各 item が在庫を超えないかチェック
   返り値: error メッセージ配列 (空 = OK, 非空 = 在庫不足)
   ============================================================ */
/* ============================================================
   📅 予約注文 — 「在庫が0になった日」(products.soldOutAt) の押印
   ------------------------------------------------------------
   2026-09-07 田崎さん決定。売り切れた商品は買えなくするのではなく、
   「次回最短お届け日 = 0になった日 + 9日」を出して予約で受ける。
   その起点になる日付をここで記録する。

   ・在庫が 1以上 → 0 に落ちた瞬間に今日の日付を書く
   ・在庫が 0 → 1以上 に戻ったら消す（表示も指定日の下限も注意書きも全部消える）
   ・列が無ければ右端に 'soldOutAt' を自動で作る。publicCatalog は
     ヘッダーをそのまま返すので、GAS の他の変更なしでフロントに届く。

   🔴 日付は文字列 'YYYY-MM-DD' で書く。Date を入れるとスプシのタイムゾーン変換で
      前日にずれることがある（ロット台帳で実際に起きている）。
   ============================================================ */
function _soldOutAtCol_(sh, headers) {
  var idx = headers.indexOf('soldOutAt');
  if (idx !== -1) return idx;
  var col = headers.length + 1;
  sh.getRange(1, col).setValue('soldOutAt');
  headers.push('soldOutAt');
  return headers.length - 1;
}
function _todayIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
}
/* row は1始まりのシート行番号。prevStock→nextStock の遷移で押印/消去する */
function stampSoldOutAt_(sh, headers, row, prevStock, nextStock) {
  try {
    var idx = _soldOutAtCol_(sh, headers);
    var cell = sh.getRange(row, idx + 1);
    if (nextStock <= 0 && prevStock > 0) {
      cell.setNumberFormat('@');
      cell.setValue(_todayIso_());
    } else if (nextStock > 0) {
      if (String(cell.getValue() || '') !== '') cell.setValue('');
    }
  } catch (e) {
    log('soldoutat_stamp_error', { row: row, error: e.message });
  }
}

/* 予約注文を受け付けるか。Script Property PREORDER_ENABLED = 'true' で有効。
   🔴 既定は false。フロント(product/products/checkout)をマージする前に true にすること。
      逆順にすると「カートに入るのに決済で弾かれる」状態になる。 */
function preorderEnabled_() { return String(cfg('PREORDER_ENABLED', 'false')) === 'true'; }

function validateStockBeforeCheckout(items) {
  const errors = [];
  try {
    const sh = ss().getSheetByName('products');
    if (!sh) return errors; // sheet 未作成時は fail-open
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return errors;
    const headers = data[0];
    const titleIdx = headers.indexOf('name');
    const variantIdIdx = headers.indexOf('variantId');
    const stockIdx = headers.indexOf('stock');
    if (titleIdx === -1 || stockIdx === -1) return errors;

    // 商品ごとの「ユニット消費」を集計 (1つ=1, 2つセット=2 …「Nつ/N個セット」= N)
    /* 口数の判定は variantUnits_ 1本に寄せた（旧・各関数内のコピーは廃止） */
    function variantUnits(variant) { return variantUnits_(variant); }
    const cartUnitsByTitle = {};
    items.forEach(it => {
      const t = it.title || it.name || '';
      const units = variantUnits(it.variant) * (it.qty || 1);
      cartUnitsByTitle[t] = (cartUnitsByTitle[t] || 0) + units;
    });

    // 🧩 BOM: セット商品は構成品に展開してから在庫を見る
    const needByTitle = expandBundles_(cartUnitsByTitle, data, headers);

    // products シートの stock と比較
    for (let i = 1; i < data.length; i++) {
      const title = data[i][titleIdx];
      const stock = Number(data[i][stockIdx]) || 0;
      const needed = needByTitle[title] || 0;
      /* 📅 在庫0の品は「売り切れ」ではなく「予約」として通す（フロントの
         preorder.js / checkCartStock と同じ規則）。在庫が1以上あるのに
         数が足りないケース（残り1点に2点）は従来どおり弾く。 */
      if (needed > 0 && stock <= 0 && preorderEnabled_()) {
        log('preorder_accepted', { title: title, qty: needed });
        continue;
      }
      if (needed > 0 && needed > stock) {
        errors.push(`「${title}」: 在庫 ${stock} 点 / 注文 ${needed} 点 (${needed - stock} 点 不足)`);
      }
    }
  } catch (e) {
    log('stock_validate_error', { error: e.message });
  }
  return errors;
}

/* ============================================================
   🚚 リピート送料半額（2026-08-23 田崎さん決定）
   ------------------------------------------------------------
   前回の「お届け日」から REPEAT_SHIP_DAYS 日以内に再注文したら、自宅分の送料を半額にする。
   参考にしたのは秋川牧園の「定期利用サポート」（前回配達から30日以内で送料が下がる）。
   狙い＝定期便で縛らずに購入間隔だけ縮める。江田畜産の実測の再購入間隔は中央値52日なので、
   既定 40 日にすると「放っておけば52日後に来る人」を前倒しできる。

   🔴 フロント checkout.html の送料表示ロジック（renderSummary 内）と**必ず対で維持する**。
      片方だけ変えると「画面は¥550・請求は¥1,100」になる。
      LINE10 クーポンで実際に起きた事故（フロントとバックの片側だけ実装）と同じ形。
   🔴 起点は orders の delivery_date（お届け日）。空の行は placed_at で代用する。
      customers シートの last_order は**日付ではなく注文番号**（EDA-YYYYMMDD-XXXXXX）なので使わない。
   🔴 対象外: 定期便（mode が subscription で始まる注文）／¥11,000以上（元から送料無料）／
      未入金・キャンセル・失敗の注文（前回実績として数えない）。

   スイッチ（Script Property）:
     REPEAT_SHIP_HALF = 'true'  … 有効化。既定 'false'（＝従来どおり全額）。
       フロントを本番反映する前に true にすると表示と請求がズレるので、
       サイト側マージ → 動作確認 → true の順で入れること。
     REPEAT_SHIP_DAYS = '40'    … 日数。既定 40。
   ============================================================ */
function repeatShipEnabled_() { return String(cfg('REPEAT_SHIP_HALF', 'false')) === 'true'; }
function repeatShipDays_()    { return Number(cfg('REPEAT_SHIP_DAYS', '40')) || 40; }
/* 引く額。'free' 以外は全部 'half' 扱い（設定ミスで勝手に無料にしない fail-safe） */
function repeatShipRate_()    { return String(cfg('REPEAT_SHIP_RATE', 'half')) === 'free' ? 'free' : 'half'; }
/* 何回目のご注文に付ける特典か（2026-09-08 田崎さん指示で 2回目 → 5回目へ移動）。
   「5回目に付く」＝支払い済みの注文が4件ある人の次の注文が対象。
   1未満やゴミが入ったら 5 に倒す（全員一致してしまう 0 を避ける fail-safe）。 */
function repeatShipStage_()   { var n = Number(cfg('REPEAT_SHIP_STAGE', '5')); return (n >= 1) ? n : 5; }

/* この人の直近の「お届け日」を day number で返す（無ければ null）。
   email と line_uid のどちらか一致で本人とみなす（別メールで買われた場合は検知できない＝
   normalizeCustomerCoupon_ の「1人1回」ガードと同じ限界）。 */
function lastDeliveryDayNum_(email, lineUid) {
  var em  = String(email  || '').trim().toLowerCase();
  var uid = String(lineUid || '').trim();
  if (!em && !uid) return null;

  var sh = sheet('orders');
  var rows = sh.getDataRange().getValues();
  if (rows.length < 2) return null;
  var h = rows[0];
  var iMail = h.indexOf('customer_email');
  var iUid  = h.indexOf('line_uid');
  var iMode = h.indexOf('mode');
  var iDd   = h.indexOf('delivery_date');
  var iAt   = h.indexOf('placed_at');
  var iPay  = h.indexOf('payment_status');

  var best = null;
  for (var r = 1; r < rows.length; r++) {
    var row = rows[r];
    var mine = (em  && iMail >= 0 && String(row[iMail] || '').trim().toLowerCase() === em) ||
               (uid && iUid  >= 0 && String(row[iUid]  || '').trim() === uid);
    if (!mine) continue;
    if (iMode >= 0 && String(row[iMode] || '').indexOf('subscription') === 0) continue;  // 定期便は数えない
    if (iPay >= 0) {
      var st = String(row[iPay] || '').trim();
      if (st === 'awaiting_payment' || st === 'canceled' || st === 'failed') continue;   // 未確定の注文は数えない
    }
    var n = iDd >= 0 ? _ymdDayNum(row[iDd]) : null;                       // お届け日（ISO文字列）
    if (n === null && iAt >= 0 && row[iAt] instanceof Date) n = _jstDayNum(row[iAt]);  // 無ければ注文日で代用
    if (n === null && iAt >= 0) n = _ymdDayNum(row[iAt]);
    if (n === null) continue;
    if (best === null || n > best) best = n;
  }
  return best;
}

/* 送料半額の対象か。決済作成（createCheckout / createBankOrder）と
   表示用API（repeat_shipping）の両方がこの1本を呼ぶ＝判定を二重に書かない。 */
function isRepeatShipHalf_(email, lineUid) {
  if (!repeatShipEnabled_()) return false;
  try {
    /* 🚨 2026-08-26 田崎さん指示: 送料半額は「2回目のご注文」だけの特典。
       1回目のお届けから40日以内に2回目を出さなければ**失効**し、以降の注文には付かない
       （特典階段そのものは進むので、3回目は従来どおり鶏モモになる）。
       実体の数え方は RepeatShipReminder.js の repeatShipPaidOrderCount_ 1本
       ＝通知の対象者と請求の判定が必ず同じ人になるようにする。 */
    if (repeatShipPaidOrderCount_(email, lineUid) !== repeatShipStage_() - 1) return false;
    var last = lastDeliveryDayNum_(email, lineUid);
    if (last === null) return false;
    var days = _jstDayNum(new Date()) - last;
    return days >= 0 && days <= repeatShipDays_();
  } catch (e) {
    log('repeat_ship_error', { error: e.message });
    return false;   // 判定に失敗したら通常送料（fail-safe：勝手に値引きしない）
  }
}

/* GET ?action=repeat_shipping&email=...&line_uid=...
   決済ページが送料表示を決めるために叩く。返すのは真偽と日数だけで、
   氏名・住所・注文履歴は一切返さない（customer_lookup と違い個人情報を出さない）。 */
function repeatShippingCheck(params) {
  var email = String((params && params.email)    || '').trim();
  var uid   = String((params && params.line_uid) || '').trim();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return jsonResponse({ ok: false, error: 'invalid email' });
  }
  if (!repeatShipEnabled_()) return jsonResponse({ ok: true, enabled: false, half: false });
  var limit = repeatShipDays_();
  var rate  = repeatShipRate_();    /* 'half' | 'free' — 画面の表示額を請求と一致させるために返す */
  var stage = repeatShipStage_();   /* 何回目の特典か。マイページの階段表示がこれに追従する */
  /* 🔴 half は請求(isRepeatShipHalf_)と同じ条件で返す。「2回目だけ」の条件を
     ここに入れ忘れると、3回目以降の人の画面に半額と出て請求は満額になる
     （LINE10 でフロントとバックがズレた事故と同じ形）。 */
  var count = repeatShipPaidOrderCount_(email, uid);
  var eligible = (count === stage - 1);             // 次の注文が特典の回(既定5回目)にあたる人か
  var last = lastDeliveryDayNum_(email, uid);
  if (last === null) {
    return jsonResponse({ ok: true, enabled: true, half: false, rate: rate, stage: stage, limit: limit, orders: count, eligible: eligible });
  }
  var days = _jstDayNum(new Date()) - last;
  var within = (days >= 0 && days <= limit);
  var deadline = new Date((last + limit) * 86400000 - 9 * 3600000);
  return jsonResponse({
    ok: true, enabled: true,
    half: (eligible && within),
    rate: rate,
    stage: stage,
    eligible: eligible,
    orders: count,
    days: days, limit: limit,
    daysLeft: Math.max(0, limit - days),
    deadline: Utilities.formatDate(deadline, 'Asia/Tokyo', 'yyyy-MM-dd')
  });
}

/* 🚚 商品ごとの「これが入っていれば送料無料」（2026-09-09 田崎さん決定）
   products シートの freeShip 列が TRUE の商品が1点でもカートにあれば、
   その注文の自宅送料を 0 円にする。初回向けの「はじめてセット」用。
   ・ギフト分の送料はもともと 0 円なので、効くのは自宅分だけ
   ・freeShip 列が無い／読めないときは false を返す＝従来どおり送料を頂く(fail-safe)
   ・照合キーは products の name と カートの title（在庫判定・BOM と同じ完全一致） */
function hasFreeShipItem_(items) {
  try {
    const sh = ss().getSheetByName('products');
    if (!sh) return false;
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return false;
    const headers = data[0];
    const nameIdx = headers.indexOf('name');
    const freeIdx = headers.indexOf('freeShip');
    if (nameIdx === -1 || freeIdx === -1) return false;
    const free = {};
    for (var r = 1; r < data.length; r++) {
      var v = String(data[r][freeIdx]).trim().toLowerCase();
      if (v === 'true' || v === '1') free[String(data[r][nameIdx]).trim()] = true;
    }
    return (items || []).some(function (it) { return !!free[String((it && it.title) || '').trim()]; });
  } catch (e) {
    log('free_ship_check_warn', { error: e.message });
    return false;
  }
}

function calcShipping(subtotal, pref, halfOff) {
  if (subtotal >= 11000) return 0; // ¥11,000以上 送料無料
  // 北海道/沖縄は追加料金
  var base = (pref === '北海道' || pref === '沖縄県') ? 2200 : 1100;
  // 🚚 リピート送料半額（2026-08-23）: 前回のお届け日から N 日以内の再注文は半額。
  //    ¥11,000以上は上で 0 円になっているので、ここは「送料が発生する注文」だけが通る。
  if (!halfOff) return base;
  return repeatShipRate_() === 'free' ? 0 : base / 2;
}

/* ============================================================
   🧾 請求リンク(invoice.html)の送料
   ------------------------------------------------------------
   お電話・LINEで受けた個別のご注文にスタッフが金額を付けて送るリンク。
   送料は「商品代金に込み(0円)」か「実額を別でもらう」かをスタッフが
   1件ずつ決めるので、EC の自動計算(calcShipping)を使わない。

   ・body.mode === 'invoice' かつ body.invoice_shipping が 0以上の数値の
     ときだけ、その額を採用する。それ以外は計算済みの値をそのまま返す
     ＝通常の注文(single/gift/subscription)の挙動は一切変わらない。
   ============================================================ */
function invoiceShippingOverride_(body, computed) {
  if (!body || body.mode !== 'invoice') return computed;
  var v = Number(body.invoice_shipping);
  if (!isFinite(v) || v < 0) return computed;
  return Math.round(v);
}

function flattenForm(obj, prefix) {
  const result = {};
  function walk(o, parent) {
    Object.keys(o).forEach(k => {
      const val = o[k];
      const key = parent ? parent + '[' + k + ']' : k;
      if (val === null || val === undefined) return;
      if (Array.isArray(val)) {
        val.forEach((v, i) => {
          if (typeof v === 'object') walk(v, key + '[' + i + ']');
          else result[key + '[' + i + ']'] = String(v);
        });
      } else if (typeof val === 'object') {
        walk(val, key);
      } else {
        result[key] = String(val);
      }
    });
  }
  walk(obj, prefix);
  return result;
}

function recordPendingOrder(orderNum, sessionId, body, subtotal, shipping, mode, items) {
  const sh = sheet('pending_orders', [
    'created_at','order_number','session_id','mode','customer_json','destinations_json','subtotal','shipping','total'
  ]);
  sh.appendRow([
    new Date(),
    orderNum,
    sessionId,
    mode || 'single',
    JSON.stringify(body.customer || {}),
    JSON.stringify(body.destinations || []),
    subtotal || 0,
    shipping || 0,
    (subtotal || 0) + (shipping || 0)
  ]);
  // 🔴 items_json は後付け列（既存シートは9列）。appendRow の固定列に足すと列ズレするため
  //    ensureCol 方式で名前解決して追記行に書く。finalizeOrder の復元元（Stripe metadata 500字対策）。
  if (items && items.length) {
    try {
      const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      let idx = hdr.indexOf('items_json');
      if (idx === -1) { sh.getRange(1, hdr.length + 1).setValue('items_json'); idx = hdr.length; }
      sh.getRange(sh.getLastRow(), idx + 1).setValue(JSON.stringify(items.map(function (it) {
        return { title: it.title || it.name || '', variant: it.variant || '', qty: it.qty || 1 };
      })));
    } catch (e) { log('pending_items_write_error', { order: orderNum, error: e.message }); }
  }
}

/* pending_orders から session_id（無ければ order_number）で1件引く。最新行優先（末尾から走査）。
   finalizeOrder が destinations/items を復元する読み出し口（Stripe metadata 500字対策）。 */
function pendingOrderRow_(sessionId, orderNum) {
  const sh = ss().getSheetByName('pending_orders');
  if (!sh) return null;
  const data = sh.getDataRange().getValues();
  if (data.length < 2) return null;
  const headers = data[0];
  const sIdx = headers.indexOf('session_id');
  const oIdx = headers.indexOf('order_number');
  for (let i = data.length - 1; i >= 1; i--) {
    if ((sessionId && sIdx >= 0 && data[i][sIdx] === sessionId) ||
        (orderNum && oIdx >= 0 && data[i][oIdx] === orderNum)) {
      const row = {};
      headers.forEach(function (h, j) { if (h) row[h] = data[i][j]; });
      return row;
    }
  }
  return null;
}

/* 🔎 顧客の名寄せキー (2026-08-31)
   customers に同じ人の行が2つできるのを防ぐための照合キー。
   email: 前後の空白を除去して小文字化 / phone: 数字だけにして 81→0 に統一。
   電話は「9047241063」「090-412-09138」「819047241063」のような表記ゆれが実データにある。 */
function custEmailKey_(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}

/* 🎂 誕生日を必ず 'MM-DD' の文字列にそろえる。
   受け取る形が3通りあるため1箇所で吸収する:
     ①マイページから 'MM-DD'（本来の形）
     ②'YYYY-MM-DD'（将来 年つきで送られてきた場合）
     ③Date オブジェクト（シートが日付として解釈してしまった古い行）
   どれでもない/空なら '' を返す（＝未登録）。 */
function normBirthday_(v) {
  if (v == null || v === '') return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    return ('0' + (v.getMonth() + 1)).slice(-2) + '-' + ('0' + v.getDate()).slice(-2);
  }
  var s = String(v).trim();
  var m = s.match(/(\d{1,2})\s*[-\/月]\s*(\d{1,2})/);   /* 'MM-DD' も 'YYYY-MM-DD' も末尾2つを拾う */
  if (s.match(/^\d{4}[-\/]/)) m = s.slice(5).match(/(\d{1,2})\s*[-\/月]\s*(\d{1,2})/) || m;
  if (!m) return '';
  var mo = Number(m[1]), da = Number(m[2]);
  if (!(mo >= 1 && mo <= 12) || !(da >= 1 && da <= 31)) return '';
  return ('0' + mo).slice(-2) + '-' + ('0' + da).slice(-2);
}

/* 🎂 顧客シートに書くときの形。年が分かれば 'YYYY-MM-DD'、分からなければ 'MM-DD'。
   2026-09-09 にマイページで生まれた年もお伺いするようにしたため、年を落とさず残す。
   ★プレゼントの判定・お祝いメッセージは今までどおり normBirthday_（MM-DD）だけを見る。
     年は「何年生まれか」を知るためだけに置いてある。 */
function normBirthdayFull_(v) {
  var mmdd = normBirthday_(v);
  if (!mmdd) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return mmdd;   /* 年は当てにならないので落とす */
  var y = String(v).trim().match(/^(\d{4})\s*[-\/年]/);
  if (!y) return mmdd;
  var yr = Number(y[1]);
  if (!(yr >= 1900 && yr <= new Date().getFullYear())) return mmdd;
  return yr + '-' + mmdd;
}

/* ============================================================
   定期便のお客様かどうか（3か所から使う共通の判定）
   ------------------------------------------------------------
   使う場所（判定はここ1箇所だけ。増やさない）:
     ・誕生日メッセージの文面の出し分け（BirthdayGreeting.gs）
     ・顧客シート / 注文シートの「定期便」列（markSubscribers）
     ・管理画面の注文一覧・発送画面のバッジ（staffOrders が is_subscriber を返す）
   “正”が2つあるので両方を見て、どちらかに当たれば定期便とみなす:
     ①「定期便マスター」の 状態=有効 … 手管理の名簿でこれが正
        （WIX/Shopify 時代からのお客様は新ECの注文が無いのでここにしか居ない）
        照合はお名前。空白は詰めて比べる（SubscriptionMonthRows と同じやり方）
     ② orders に mode が subscription… のご注文がある … 新ECのお客様
        こちらはメール/line_uid で確実に照合できる
   🔴 外したときに困るのは「定期便の方に “ご注文ください” と送ってしまう」方なので、
      迷ったら定期便側（＝ご注文へ誘導しない方）に倒す作りにしている。
   ⚠️ ①はお名前での照合なので、同姓同名や表記ゆれには当たらないことがある。
      ②（新ECのご注文）で当たる方はそちらで確実に拾える。
   ============================================================ */
function subNormName_(v) { return String(v || '').replace(/[\s　]/g, ''); }

function subscriberIndex_() {
  var out = { byEmail: {}, byUid: {}, byName: {} };

  /* ① 定期便マスター（手管理・状態=有効） */
  try {
    var ms = ss().getSheetByName('定期便マスター');
    if (ms) {
      var mv = ms.getDataRange().getValues();
      var MH = {};
      (mv[0] || []).forEach(function (h, i) { MH[String(h).trim()] = i; });
      if (MH['状態'] != null && MH['名前'] != null) {
        for (var r = 1; r < mv.length; r++) {
          if (String(mv[r][MH['状態']] || '').trim() !== '有効') continue;
          var nm = subNormName_(mv[r][MH['名前']]);
          if (nm) out.byName[nm] = true;
        }
      }
    }
  } catch (e) { /* マスターが読めなくても②で拾う */ }

  /* ② orders に定期便のご注文がある */
  try {
    var os = sheet('orders');
    var ov = os.getDataRange().getValues();
    if (ov.length >= 2) {
      var h = ov[0];
      var iMode = h.indexOf('mode'), iMail = h.indexOf('customer_email'), iUid = h.indexOf('line_uid');
      if (iMode >= 0) {
        for (var r2 = 1; r2 < ov.length; r2++) {
          if (String(ov[r2][iMode] || '').indexOf('subscription') !== 0) continue;
          if (iMail >= 0 && ov[r2][iMail]) out.byEmail[custEmailKey_(ov[r2][iMail])] = true;
          if (iUid  >= 0 && ov[r2][iUid])  out.byUid[String(ov[r2][iUid]).trim()] = true;
        }
      }
    }
  } catch (e) { /* orders が読めなくても①で拾う */ }

  return out;
}

function isSubscriber_(idx, p) {
  if (p.uid   && idx.byUid[p.uid]) return true;
  if (p.email && idx.byEmail[p.email]) return true;
  var nm = subNormName_(p.name);
  return !!(nm && idx.byName[nm]);
}

/* 🎂 ご注文日の「月」を 'MM' で返す。
   placed_at はシートの入り方によって Date のことも文字列のこともあるので両対応する。
   Date のときは日本時間で月を出す（UTC で見ると月初/月末の注文が1つ前の月にずれる）。 */
function orderMonth_(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    return Utilities.formatDate(v, 'Asia/Tokyo', 'MM');
  }
  var s = String(v);
  var m = s.match(/^(\d{4})-(\d{2})/);        /* 'YYYY-MM-DD' / ISO文字列 */
  return m ? m[2] : '';
}

/* 🎂 customers の誕生日を「メール」と「line_uid」の2通りで引ける表にする。
   staffOrders が注文1件ごとに顧客シートを読み直さないための前処理。 */
function birthdayIndex_() {
  var out = { byEmail: {}, byUid: {} };
  try {
    var sh = sheet('customers');
    var data = sh.getDataRange().getValues();
    if (data.length < 2) return out;
    var h = data[0];
    var bIdx = h.indexOf('birthday');
    if (bIdx === -1) return out;                     /* 誕生日欄をまだ誰も登録していない */
    var eIdx = h.indexOf('email'), uIdx = h.indexOf('line_uid');
    for (var i = 1; i < data.length; i++) {
      var b = normBirthday_(data[i][bIdx]);
      if (!b) continue;
      if (eIdx >= 0 && data[i][eIdx]) out.byEmail[custEmailKey_(data[i][eIdx])] = b;
      if (uIdx >= 0 && data[i][uIdx]) out.byUid[String(data[i][uIdx]).trim()] = b;
    }
  } catch (e) { /* 顧客シートが読めなくても注文一覧は出す */ }
  return out;
}
function custPhoneKey_(v) {
  var d = String(v == null ? '' : v).replace(/[^0-9]/g, '');
  if (d.length > 11 && d.indexOf('81') === 0) d = '0' + d.slice(2);
  if (d && d.charAt(0) !== '0') d = '0' + d;
  return (d.length === 10 || d.length === 11) ? d : '';
}

function upsertCustomer(c) {
  if (!c.email) return;
  const sh = sheet('customers', [
    'customer_id','email','name','phone','first_order','last_order','total_spent','order_count','line_uid','line_name','linked_at'
  ]);
  const data = sh.getDataRange().getValues();
  const headers = data[0];
  const emailIdx = headers.indexOf('email');
  const lineIdx  = headers.indexOf('line_uid');
  const lineNameIdx = headers.indexOf('line_name');
  const linkedAtIdx = headers.indexOf('linked_at');

  /* 🔴 同一人物の二重登録を防ぐ (2026-08-21)
     旧実装は email 一致のみで探しており、次の2ケースで別レコードを作っていた:
       ① 友だち追加(line_follow)で先に作られた行は email が空 → 見つからず新規作成
       ② 同じ人が別メールで注文 → 見つからず新規作成
     → email で見つからなければ line_uid でも探す。line_uid は本人性が最も固いキー。
     ②(別メール)は「別の連絡先」として意図的に1行にまとめる方針 (ryotaro 2026-08-21)。 */
  let hit = -1;
  for (let i = 1; i < data.length; i++) {
    if (custEmailKey_(data[i][emailIdx]) === custEmailKey_(c.email)) { hit = i; break; }
  }
  if (hit === -1 && c.line_uid && lineIdx >= 0) {
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][lineIdx]) === String(c.line_uid)) { hit = i; break; }
    }
  }

  if (hit >= 0) {
    const i = hit;
    // line_uid で拾った行は email が空のことがある → 空のときだけ埋める (既存の別メールは潰さない)
    if (!String(data[i][emailIdx] || '').trim()) sh.getRange(i+1, emailIdx+1).setValue(c.email);
    // 初回注文日が未設定の行 (友だち追加だけの行) は、この注文を初回として記録する
    const firstIdx = headers.indexOf('first_order');
    if (firstIdx >= 0 && !String(data[i][firstIdx] || '').trim()) sh.getRange(i+1, firstIdx+1).setValue(c.last_order);
    // 氏名・電話も空のときだけ補完する
    const nameIdx2 = headers.indexOf('name'), phoneIdx2 = headers.indexOf('phone');
    if (nameIdx2  >= 0 && c.name  && !String(data[i][nameIdx2]  || '').trim()) sh.getRange(i+1, nameIdx2+1).setValue(c.name);
    if (phoneIdx2 >= 0 && c.phone && !String(data[i][phoneIdx2] || '').trim()) sh.getRange(i+1, phoneIdx2+1).setValue(c.phone);

    sh.getRange(i+1, headers.indexOf('last_order')+1).setValue(c.last_order);
    sh.getRange(i+1, headers.indexOf('total_spent')+1).setValue((Number(data[i][headers.indexOf('total_spent')]) || 0) + (c.last_order_total || 0));
    sh.getRange(i+1, headers.indexOf('order_count')+1).setValue((Number(data[i][headers.indexOf('order_count')]) || 0) + 1);
    // line_uid を併せて保存 (チェックアウト時にLINEセッションから取得)
    if (c.line_uid && lineIdx >= 0) {
      sh.getRange(i+1, lineIdx+1).setValue(c.line_uid);
      // 表示名は「空で上書きしない」(注文時にLINE表示名が取れないケースがある)
      if (lineNameIdx >= 0 && c.line_name) sh.getRange(i+1, lineNameIdx+1).setValue(c.line_name);
      // linked_at は「LINEと連携した日」。買うたびに今日へ書き換えない (流入元分析が壊れる)
      if (linkedAtIdx >= 0 && !data[i][linkedAtIdx]) sh.getRange(i+1, linkedAtIdx+1).setValue(new Date());
    }
    return;
  }
  // 新規 row
  const row = new Array(headers.length).fill('');
  row[headers.indexOf('customer_id')] = 'C-' + Utilities.getUuid().slice(0, 8);
  row[emailIdx] = c.email;
  row[headers.indexOf('name')] = c.name || '';
  row[headers.indexOf('phone')] = c.phone || '';
  row[headers.indexOf('first_order')] = c.last_order;
  row[headers.indexOf('last_order')] = c.last_order;
  row[headers.indexOf('total_spent')] = c.last_order_total || 0;
  row[headers.indexOf('order_count')] = 1;
  if (lineIdx >= 0)     row[lineIdx] = c.line_uid || '';
  if (lineNameIdx >= 0) row[lineNameIdx] = c.line_name || '';
  if (linkedAtIdx >= 0 && c.line_uid) row[linkedAtIdx] = new Date();
  sh.appendRow(row);
}

/* ============================================================
   📧 顧客向けブランドHTMLメール（共通テンプレ）
   ------------------------------------------------------------
   ・🔴 文字化け根治: プレーンtextのみだと一部経路で ISO-2022-JP に変換され
     罫線(━)や絵文字が「〓」化する → 必ず htmlBody(UTF-8) を併送し、
     plain fallback には JIS 外の装飾文字を使わない。
   ・写真は公式LINE Flex と同素材（hero-0.jpeg / ship-truck.png）＝世界観統一。
   ・配色はブランド基本（緑#0F3D2E × 金#D4A93B × クリーム#FAF7F0）。
   ・スタッフ向けメールは従来どおりプレーン（対象は顧客向けのみ）。
   ============================================================ */
var BRAND_MAIL = {
  sender: '江田畜産｜EDA WAGYU',
  heroOrder: 'https://www.eda-livestock.com/public/images/cuts/hero-0.jpeg',
  heroShip:  'https://www.eda-livestock.com/public/images/line/ship-truck.png'
};

function brandEmailHtml_(o) {
  // o = { heroUrl, title, intro, rows:[[label,value]], boxText, ctaLabel, ctaUrl, cta2Label, cta2Url, note }
  var s = function (v) { return String(v == null ? '' : v); };
  var rowsHtml = (o.rows || []).map(function (r) {
    return '<tr><td style="padding:10px 2px;color:#7c8a83;font-size:13px;border-bottom:1px solid #ece8dc;">' + s(r[0]) + '</td>' +
           '<td align="right" style="padding:10px 2px;color:#1a1a1a;font-size:14px;font-weight:bold;border-bottom:1px solid #ece8dc;">' + s(r[1]) + '</td></tr>';
  }).join('');
  var cta = function (label, url, bg, color) {
    if (!label || !url) return '';
    return '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:10px auto 0;"><tr>' +
           '<td align="center" bgcolor="' + bg + '" style="border-radius:999px;">' +
           '<a href="' + url + '" style="display:inline-block;padding:14px 36px;font-size:15px;font-weight:bold;color:' + color + ';text-decoration:none;border-radius:999px;font-family:sans-serif;">' + s(label) + '</a></td></tr></table>';
  };
  var section = function (inner) { return '<tr><td style="padding:18px 30px 0;font-family:sans-serif;">' + inner + '</td></tr>'; };
  return '<div style="margin:0;padding:0;background-color:#FAF7F0;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF7F0;"><tr><td align="center" style="padding:24px 12px;">' +
    '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #ece8dc;">' +
    '<tr><td align="center" bgcolor="#0F3D2E" style="padding:22px 20px 18px;">' +
      '<div style="font-family:Georgia,serif;font-size:21px;letter-spacing:6px;color:#FAF7F0;font-weight:bold;">江田畜産</div>' +
      '<div style="font-family:Georgia,serif;font-size:10px;letter-spacing:5px;color:#D4A93B;padding-top:5px;">EDA LIVESTOCK &mdash; MIYAZAKI</div>' +
    '</td></tr>' +
    (o.heroUrl ? '<tr><td style="line-height:0;"><img src="' + o.heroUrl + '" width="560" alt="EDA WAGYU" style="width:100%;height:280px;object-fit:cover;object-position:center;display:block;"></td></tr>' : '') +
    '<tr><td align="center" style="padding:30px 30px 0;font-family:sans-serif;">' +
      '<div style="font-size:19px;font-weight:bold;color:#0F3D2E;letter-spacing:1px;">' + s(o.title) + '</div>' +
      '<div style="width:36px;height:3px;background-color:#D4A93B;margin:14px auto 0;border-radius:2px;font-size:0;line-height:0;">&nbsp;</div>' +
    '</td></tr>' +
    (o.intro ? section('<p style="font-size:14px;line-height:2;color:#444444;margin:0;">' + o.intro + '</p>') : '') +
    (rowsHtml ? section('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF7F0;border-radius:12px;"><tr><td style="padding:8px 18px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + rowsHtml + '</table></td></tr></table>') : '') +
    (o.boxText ? section('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF7F0;border-radius:12px;"><tr><td style="padding:16px 18px;font-size:13px;line-height:2;color:#333333;">' + o.boxText + '</td></tr></table>') : '') +
    ((o.ctaLabel || o.cta2Label) ? '<tr><td align="center" style="padding:22px 30px 4px;">' + cta(o.ctaLabel, o.ctaUrl, '#D4A93B', '#1a1a1a') + cta(o.cta2Label, o.cta2Url, '#0F3D2E', '#FAF7F0') + '</td></tr>' : '') +
    (o.note ? section('<p style="font-size:12px;line-height:1.9;color:#8b968f;margin:0;">' + o.note + '</p>') : '') +
    '<tr><td align="center" style="padding:24px 30px 26px;">' +
      '<div style="border-top:1px solid #ece8dc;padding-top:18px;font-family:sans-serif;font-size:11px;color:#8b968f;line-height:1.9;">' +
      '宮崎・高原町の自家牧場から、安心安全な本物の和牛をお届けします。<br>' +
      '<span style="color:#0F3D2E;font-weight:bold;">江田畜産株式会社</span><br>' +
      '<a href="https://www.eda-livestock.com/" style="color:#0F3D2E;">www.eda-livestock.com</a> ｜ ' +
      '<a href="mailto:backoffice@eda-livestock.com" style="color:#0F3D2E;">backoffice@eda-livestock.com</a></div>' +
    '</td></tr>' +
    '</table></td></tr></table></div>';
}

/* 注文の明細（title/variant/qty）。正は items_json、空ならお届け先の items から拾う。 */
function orderItemsFlat_(meta) {
  var items = [];
  try { items = JSON.parse((meta && meta.items_json) || '[]') || []; } catch (e) { items = []; }
  if (!Array.isArray(items)) items = [];
  if (!items.length) {
    var ds = [];
    try { ds = JSON.parse((meta && meta.destinations_json) || '[]') || []; } catch (e) { ds = []; }
    (ds || []).forEach(function (d) {
      (d && Array.isArray(d.items) ? d.items : []).forEach(function (it) { items.push(it); });
    });
  }
  return items;
}

/* お客様向けメールの「ご注文内容」。1行＝1品で、セットは実数（計10袋）まで書き切る。
   ¥0 の同梱特典（variant に 🎁）は「無料」と添えて、課金されたと誤解されないようにする。 */
function customerOrderItemLines_(meta, asHtml) {
  var items = orderItemsFlat_(meta);
  if (!items.length) return '';
  var lines = items.map(function (it) {
    var v = String(it.variant || '');
    var mk = v.indexOf('🎁');
    var setLabel = (mk >= 0 ? v.slice(0, mk).replace(/[／\/]\s*$/, '') : v).trim();
    var name = (it.title || it.name || '');
    var body = name
      + (setLabel && setLabel !== '1つ' ? '（' + setLabel + '）' : '')
      + ' ×' + (it.qty || 1) + packCountSuffix_(it)
      + (mk >= 0 ? '  ※' + v.slice(mk + 2).trim() + '・無料' : '');
    return body;
  });
  return asHtml ? lines.join('<br>') : lines.map(function (l) { return '・' + l; }).join('\n');
}

/* shipEta = 「9月5日（金）」形式の発送予定日。空文字なら出さない。 */
function sendCustomerReceiptEmail(session, orderNum, shipEta) {
  const email = session.customer_details && session.customer_details.email;
  if (!email) return;
  const total = session.amount_total ? '¥' + Number(session.amount_total).toLocaleString() : '-';
  const meta = session.metadata || {};
  const greeting = meta.customer_name ? (meta.customer_name + ' 様') : 'お客様';

  // ワンタップ LINE 連携リンク: LIFF (line-link.html) にメールを base64 で埋め込む。
  // タップ → LINE 認証 → line_link_account が自動実行され、メール一致で全注文が即連携される。
  // 注文番号も order param で渡す（line-link.html 側で連携完了直後の追跡導線に利用可能）。
  const liffId = cfg('LIFF_ID', '1657458587-mz1dR9e6');
  const lineLinkUrl = 'https://liff.line.me/' + liffId + '/line-link.html'
    + '?e=' + encodeURIComponent(Utilities.base64Encode(email, Utilities.Charset.UTF_8))
    + '&order=' + encodeURIComponent(orderNum);

  /* ご注文内容。「5つセット ×2」が何袋なのかお客様にも分かるように実数まで出す */
  const _itemsPlain = customerOrderItemLines_(meta, false);
  const _itemsHtml  = customerOrderItemLines_(meta, true);
  const _rows = [['ご注文番号', orderNum], ['お支払い金額', total]];
  if (shipEta) _rows.push(['発送予定日', shipEta]);
  if (_itemsHtml) _rows.push(['ご注文内容', _itemsHtml]);

  MailApp.sendEmail({
    to: email,
    name: BRAND_MAIL.sender,
    subject: '【江田畜産】ご注文ありがとうございます (' + orderNum + ')',
    body:  // plain fallback（JIS外の装飾文字を使わない＝文字化け防止）
      greeting + '\n\n' +
      'この度はご注文いただき誠にありがとうございます。\n\n' +
      'ご注文番号: ' + orderNum + '\n' +
      'お支払い額: ' + total + '\n' +
      (shipEta ? '発送予定日: ' + shipEta + '\n' : '') +
      (_itemsPlain ? '\nご注文内容:\n' + _itemsPlain + '\n' : '') + '\n' +
      'LINEで配送状況を受け取る（タップで連携完了）:\n' + lineLinkUrl + '\n\n' +
      'マイページ: https://www.eda-livestock.com/mypage.html\n\n' +
      '江田畜産株式会社 / backoffice@eda-livestock.com\n' +
      'https://www.eda-livestock.com/',
    htmlBody: brandEmailHtml_({
      heroUrl: BRAND_MAIL.heroOrder,
      title: 'ご注文ありがとうございます',
      intro: greeting + '、この度は江田和牛をお選びいただき誠にありがとうございます。<br>宮崎の牧場より、心を込めて発送の準備をいたします。',
      rows: _rows,
      ctaLabel: 'LINEで配送状況を受け取る',
      ctaUrl: lineLinkUrl,
      cta2Label: 'マイページで注文を確認',
      cta2Url: 'https://www.eda-livestock.com/mypage.html',
      note: '※ 上のLINEボタンはタップするだけで連携が完了し、発送のお知らせがLINEに届きます。<br>※ 商品はクール冷凍便でお届けします。発送時に追跡番号をお知らせいたします。' +
            (shipEta ? '<br>※ 発送予定日はマイページでもご確認いただけます。' : '')
    })
  });
}

/* ============================================================
   ✉️ 社内通知メールに入れる「いつ着で出すか」「いつまでに出せば間に合うか」
   ------------------------------------------------------------
   距離の地図は alertUnshippedOrders / shipEtaDayNum_ と同じ WEST_NEXTDAY_PREFS を共有する。
     お届け日 T   = 宛先ごとの希望日 → 無ければ注文共通の希望日 → それも無ければ最短(起点+3)
     発送期限      = T − 輸送日数(西1/東・不明2)   ← この日に出してギリギリ着
     発送予定日    = 発送期限 − buffer(希望日あり1/最短0) ← お客様に伝えている日と同じ
   希望日が過去日の注文（フロントの日付が残った等）はその場で気づけるよう⚙️を付ける。
   ============================================================ */
function staffDeliveryPlanLines_(meta, baseDayNum) {
  var ds; try { ds = JSON.parse((meta && meta.destinations_json) || '[]'); } catch (e) { ds = []; }
  var dests = (ds || []).filter(function (a) { return a && Array.isArray(a.items) && a.items.length > 0; });
  if (!dests.length) return { lines: [], deadline: null };
  var orderWish = _ymdDayNum(meta && meta.delivery_date);
  var today = _jstDayNum(new Date());
  var lines = [], earliest = null;
  dests.forEach(function (a, i) {
    var wish = _ymdDayNum((a.delivery || {}).date) || orderWish;
    var T = wish || (baseDayNum != null ? baseDayNum + 3 : null);
    if (T == null) return;
    var transit = shipEtaTransitDays_(a.pref);
    var deadline = T - transit;
    var ship = deadline - (wish ? ETA_WISH_BUFFER_DAYS : 0);
    if (ship < today) ship = today;
    if (earliest === null || deadline < earliest) earliest = deadline;
    var who = (a.name || '') + ' 様' + (a.pref ? '（' + a.pref + '）' : '');
    var when = (a.delivery || {}).time ? ' ' + a.delivery.time : '';
    var left = deadline - today;
    var warn = !wish ? '（希望日指定なし＝最短）'
             : (T < today ? ' ⚠️ 希望日が過去日です。お客様に要確認' : '');
    lines.push(
      (dests.length > 1 ? '【' + (i + 1) + '】' : '') + who + '\n' +
      '  お届け: ' + (_dayNumLabel(T) + when + ' ' + warn).replace(/\s+$/, '') + '\n' +
      '  発送期限: ' + _dayNumLabel(deadline) + ' までに発送'
        + (left < 0 ? '（期限超過）' : left === 0 ? '（本日！）' : '（あと' + left + '日）') + '\n' +
      '  発送予定: ' + _dayNumLabel(ship) + '（お客様に案内済みの日）'
    );
  });
  return { lines: lines, deadline: earliest };
}

/* 社内通知メールの「注文内容」。宛先が複数ならお届け先ごとに分けて出す。
   明細の正は destinations[].items（ギフトはここにしか入らない）。無ければ items_json。 */
function staffOrderItemLines_(meta) {
  var fmt = function (it) {
    /* 「5つセット ×2」だけでは梱包する人が何袋なのか分からないので、必ず実数を添える */
    return '・' + (it.title || '') + (it.variant ? '（' + it.variant + '）' : '')
         + ' ×' + (it.qty || 1) + packCountSuffix_(it);
  };
  var ds; try { ds = JSON.parse((meta && meta.destinations_json) || '[]'); } catch (e) { ds = []; }
  var dests = (ds || []).filter(function (a) { return a && Array.isArray(a.items) && a.items.length > 0; });
  if (dests.length > 1) {
    return dests.map(function (a, i) {
      return '【' + (i + 1) + '】' + (a.name || '') + ' 様' + (a.pref ? '（' + a.pref + '）' : '') + '\n'
           + a.items.map(fmt).join('\n');
    }).join('\n\n');
  }
  if (dests.length === 1) return dests[0].items.map(fmt).join('\n');
  var items; try { items = JSON.parse((meta && meta.items_json) || '[]'); } catch (e) { items = []; }
  return items.length ? items.map(fmt).join('\n') : '';
}

function sendStaffNotificationEmail(session, orderNum) {
  const to = staffNotificationRecipients();   /* 田崎＋backoffice 両方（Tom 2026-06-08）*/
  const meta = session.metadata || {};
  const total = '¥' + Number(session.amount_total || 0).toLocaleString();

  /* いつ着で出すか／いつまでに出せば間に合うか（田崎さん 2026-10-21） */
  const plan = staffDeliveryPlanLines_(meta, _jstDayNum(new Date()));
  const deadlineTag = plan.deadline != null ? ' / 発送期限 ' + _dayNumLabel(plan.deadline) : '';
  const planBlock = plan.lines.length
    ? '▼ お届けと発送期限\n' + plan.lines.join('\n\n') + '\n\n'
    : '';

  MailApp.sendEmail({
    to: to,
    subject: '【新規注文】 ' + orderNum + ' ' + total + deadlineTag,
    body:
      '【新規ご注文】\n\n' +
      '▼ 管理画面でこの注文を開く\n' +
      'https://www.eda-livestock.com/staff.html?order=' + encodeURIComponent(orderNum) + '\n\n' +
      '注文番号: ' + orderNum + '\n' +
      'モード: ' + (meta.mode || 'single') + '\n' +
      '合計: ' + total + '\n' +
      'お客様: ' + (meta.customer_name || '') + '\n' +
      'メール: ' + (session.customer_details && session.customer_details.email) + '\n' +
      '電話: ' + (meta.customer_phone || '') + '\n\n' +
      planBlock +
      '▼ 注文内容\n' + (staffOrderItemLines_(meta) || '（明細なし）') + '\n\n' +
      'Stripe Session: ' + session.id
  });
}

/* ============================================================
   セットアップユーティリティ (1回だけ実行)
   ============================================================ */
function initSheets() {
  const s = ss(); // SPREADSHEET_ID 未設定なら自動作成 + Script Property 保存
  sheet('orders', ['order_number','placed_at','session_id','customer_name','customer_email','customer_phone','mode','total','shipping','payment_status','payment_method','destinations_json','items_json','metadata_json','line_uid','line_name']);
  sheet('pending_orders', ['created_at','order_number','session_id','mode','customer_json','destinations_json','subtotal','shipping','total']);
  sheet('subscriptions', ['subscription_id','customer_id','plan','status','started_at','current_period_end','metadata_json']);
  sheet('subscription_applications', ['ts','plan','customer_json','addons_json']);
  sheet('subscription_actions', ['ts','email','action','subscription_id','note']);
  sheet('customers', ['customer_id','email','name','phone','first_order','last_order','total_spent','order_count','line_uid']);
  sheet('quiz_responses', ['ts','session_id','fam','freq','meat','use','budget','answers_json']);
  sheet('survey_responses', ['ts','session_id','order_number','organic','source','meats_json']);
  sheet('invoices', ['invoice_id','subscription_id','customer','amount_paid','paid_at']);
  sheet('otps', ['email','otp','expires_at','used']);
  sheet('_logs', ['ts','action','ip','payload','extra']);
  Logger.log('✅ All sheets initialized');
  Logger.log('📊 Spreadsheet URL: ' + s.getUrl());
  Logger.log('📋 ID: ' + s.getId());
  return { ok:true, spreadsheet_url: s.getUrl(), id: s.getId() };
}

/* ============================================================
   ⚡ 一括スクリプトプロパティ設定 (自動デプロイ用)
   ============================================================
   このファンクションを clasp run で 1 回呼ぶだけで全プロパティ設定完了
   STRIPE_SECRET_KEY は別途 Tom が手動入力 (セキュリティ上の理由)
*/
function setupAllProperties() {
  const props = {
    // 新価格 (¥6,980 / ¥12,800 / ¥24,400) — 2026-05-26 レギュラー ¥27,400→¥24,400 整合修正
    // 旧 ¥27,400 (price_1TWAN1GSkhU1UEciXQJyqNet) と ¥39,800 (price_1TW750GSkhU1UEciLLw2gqss) は archive 済み
    STRIPE_PRICE_MINI: 'price_1UA1ExGSkhU1UEciD52SzdAe',
    STRIPE_PRICE_PRO:  'price_1TWAN0GSkhU1UEciKod4PGpk',
    STRIPE_PRICE_VIP:  'price_1TbK7DGSkhU1UEciPsf2dA53',
    // 🔴 2026-05-27: 本番ローンチ完了。DEMO100 (100%OFF) は無効化。
    //                 FIRST50 (50%OFF 初月限定) のみ適用される。
    STRIPE_DEMO_COUPON: '',
    STRIPE_COUPON_50OFF: 'FIRST50',
    STAFF_NOTIFICATION_EMAIL: 'backoffice@eda-livestock.com',
    SUCCESS_URL: 'https://www.eda-livestock.com/order-complete.html',
    CANCEL_URL: 'https://www.eda-livestock.com/checkout.html'
  };
  Object.keys(props).forEach(k => {
    PROPS.setProperty(k, props[k]);
  });
  Logger.log('✅ 一括設定完了: ' + Object.keys(props).join(', '));
  Logger.log('⚠️ 残: STRIPE_SECRET_KEY (Tom 手動入力)');
  return { ok:true, set: Object.keys(props), missing: ['STRIPE_SECRET_KEY'] };
}

/* ============================================================
   LINE LIFF 認証 endpoints
   ============================================================ */

/* ============================================================
   🔗 LINE↔注文 自動連携ヘルパー (#1 再犯防止 2026-06)
   ============================================================
   目的: 「メールで注文 → 別途LINE友だち追加」で customers が2レコードに
   分かれても、電話番号で必ず注文へ辿り着けるようにする。
   - normPhone_      : 電話番号を比較用に正規化 (非数字/先頭0/国番号81を除去)
   - emailByPhone_   : orders を電話で引いて customer_email を返す
   - lineUidByPhone_ : customers を電話で引いて line_uid を返す (注文時の逆連携)
*/
function normPhone_(p) {
  var d = String(p == null ? '' : p).replace(/[^0-9]/g, '');
  if (d.indexOf('81') === 0 && d.length > 10) d = d.slice(2);
  return d.replace(/^0+/, '');
}

function emailByPhone_(phone) {
  var np = normPhone_(phone);
  if (!np) return '';
  try {
    var sh = sheet('orders');
    var data = sh.getDataRange().getValues();
    var headers = data[0];
    var pIdx = headers.indexOf('customer_phone'), eIdx = headers.indexOf('customer_email');
    if (pIdx < 0 || eIdx < 0) return '';
    for (var i = 1; i < data.length; i++) {
      if (data[i][eIdx] && normPhone_(data[i][pIdx]) === np) return data[i][eIdx];
    }
  } catch (e) { log('email_by_phone_error', { error: e.message }); }
  return '';
}

function lineUidByPhone_(phone) {
  var np = normPhone_(phone);
  if (!np) return '';
  try {
    var sh = ss().getSheetByName('customers');
    if (!sh) return '';
    var data = sh.getDataRange().getValues();
    var headers = data[0];
    var pIdx = headers.indexOf('phone'), lIdx = headers.indexOf('line_uid');
    if (pIdx < 0 || lIdx < 0) return '';
    for (var i = 1; i < data.length; i++) {
      if (data[i][lIdx] && normPhone_(data[i][pIdx]) === np) return data[i][lIdx];
    }
  } catch (e) { log('line_uid_by_phone_error', { error: e.message }); }
  return '';
}

/* POST line_login { line_uid, display_name, picture_url }
   - customers シートで line_uid が一致するレコードを検索
   - 見つかれば customer + orders を返却 (matched: true)
   - なければ { matched: false } を返却 (フロントが連携フォーム表示)
*/
function lineLogin(body) {
  if (!body.line_uid) throw new Error('line_uid required');

  try {
    const sh = ss().getSheetByName('customers');
    if (!sh) {
      sheet('customers', ['customer_id','email','name','phone','first_order','last_order','total_spent','order_count','line_uid','line_name','linked_at']);
      return jsonResponse({ ok:true, matched:false });
    }
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return jsonResponse({ ok:true, matched:false });
    const headers = data[0];
    const lineIdx = headers.indexOf('line_uid');
    if (lineIdx === -1) {
      // line_uid 列がなければ追加
      sh.getRange(1, headers.length + 1).setValue('line_uid');
      return jsonResponse({ ok:true, matched:false });
    }

    /* 🔴 2026-12-09: 友だち追加だけで作られた「中身の無い行」を連携済みにしない。
       customers には line_uid しか入っていない行(ゴースト行)ができることがあり、
       ここで matched:true を返してしまうと line-link.html が「登録済みです」を出して
       そこで止まり、メール付きの連携リンクを何度踏んでも一生連携できなかった。
       → メールも電話も無い行は飛ばして、連携処理に進ませる。 */
    const _emailIdxL = headers.indexOf('email');
    const _phoneIdxL = headers.indexOf('phone');
    for (let i = 1; i < data.length; i++) {
      if (data[i][lineIdx] === body.line_uid) {
        const _hasMail  = _emailIdxL >= 0 && String(data[i][_emailIdxL] || '').trim();
        const _hasPhone = _phoneIdxL >= 0 && String(data[i][_phoneIdxL] || '').trim();
        if (!_hasMail && !_hasPhone) continue;
        const customer = {};
        headers.forEach((h, idx) => { customer[h] = data[i][idx]; });
        // 表示名・写真を更新 (LINE側で変更されている可能性)
        if (body.display_name) customer.line_name = body.display_name;
        if (body.picture_url) customer.line_picture = body.picture_url;
        // 注文履歴: email紐付けがあれば email で取得。無い/0件でも電話番号で必ず照合（#1 自動連携・読取のみ）
        /* 2026-12-09: 電話しか無い方は、まず定期便マスターからメールを引き当てる。
           これが入らないとマイページの定期便タブが出ない（判定がメール一致のため）。 */
        if (!customer.email && customer.phone) {
          const _subMail = subMasterEmailByPhone_(customer.phone);
          if (_subMail) customer.email = _subMail;
        }
        let orders = customer.email ? getOrdersByEmail(customer.email) : [];
        if (!orders.length && customer.phone) {
          const bridgedEmail = emailByPhone_(customer.phone);
          if (bridgedEmail) {
            const bridged = getOrdersByEmail(bridgedEmail);
            if (bridged.length) { orders = bridged; if (!customer.email) customer.email = bridgedEmail; }
          }
        }
        attachCardToCustomer(customer, orders);
        attachSwitchOffer_(customer);   /* 旧カート定期便の方に切り替え案内を出す */
        /* 2026-09-10: LINEログインでも合言葉を発行して返す */
        return jsonResponse({ ok:true, matched:true, customer, orders,
                              token: authIssue_(customer.email, 'line', AUTH_DEFAULT_DAYS) });
      }
    }
    return jsonResponse({ ok:true, matched:false });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

/* POST line_link_account { line_uid, display_name, email }
   - email で customers/orders を検索
   - 見つかれば line_uid を紐付けて、ダッシュボードに使えるデータ返却
*/
function lineLinkAccount(body) {
  if (!body.line_uid) throw new Error('line_uid required');
  if (!body.email)    throw new Error('email required');

  try {
    // 注文履歴を検索（なくても連携は成功させる）
    const orders = getOrdersByEmail(body.email);

    // customers シートに upsert
    const sh = sheet('customers', ['customer_id','email','name','phone','first_order','last_order','total_spent','order_count','line_uid','line_name','linked_at']);
    const data = sh.getDataRange().getValues();
    const headers = data[0];
    const emailIdx = headers.indexOf('email');
    let lineIdx = headers.indexOf('line_uid');
    if (lineIdx === -1) {
      sh.getRange(1, headers.length + 1).setValue('line_uid');
      lineIdx = headers.length;
    }
    let nameIdx = headers.indexOf('line_name');
    if (nameIdx === -1) {
      sh.getRange(1, headers.length + 2).setValue('line_name');
      nameIdx = headers.length + 1;
    }
    let linkedAtIdx = headers.indexOf('linked_at');
    if (linkedAtIdx === -1) {
      sh.getRange(1, headers.length + 3).setValue('linked_at');
      linkedAtIdx = headers.length + 2;
    }

    /* 🔴 同一人物の二重登録を防ぐ (2026-08-21)
       旧実装は email 一致のみ。友だち追加(line_follow)で先に作られた行は email が空なので
       ここで見つからず、同じ人の2行目を作っていた。→ email で外したら line_uid でも探す。 */
    let foundRow = -1;
    for (let i = 1; i < data.length; i++) {
      if (custEmailKey_(data[i][emailIdx]) === custEmailKey_(body.email)) { foundRow = i + 1; break; }
    }
    if (foundRow === -1 && lineIdx >= 0) {
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][lineIdx]) === String(body.line_uid)) { foundRow = i + 1; break; }
      }
    }

    // 名前: 注文履歴から取得 → LINE 表示名 → メール先頭
    const customer_name = (orders[0] && orders[0].customer_name) || body.display_name || body.email.split('@')[0];
    const total_spent = orders.reduce((s, o) => s + (Number(o.total) || 0), 0);

    if (foundRow > 0) {
      // 既存 row の line_uid を更新
      sh.getRange(foundRow, lineIdx + 1).setValue(body.line_uid);
      /* 🔴 友だち追加だけの行(handleLineFollow_ が作る)は linked_at が既に入っているのに
         メールが空。そこに今まさにメールが結び付くなら「初めてお客様と結び付いた」回なので、
         linked_at の空欄だけを初回の目印にすると通知が鳴らない。
         メールが空だったかどうかを先に控えて、どちらかが成り立てば初回として扱う。 */
      var _wasGhostRow = !String(data[foundRow - 1][emailIdx] || '').trim();
      var _firstLink   = _wasGhostRow || !data[foundRow - 1][linkedAtIdx];
      // line_uid で拾った行は email が空のことがある → 空のときだけ埋める (既存の別メールは潰さない)
      if (_wasGhostRow) sh.getRange(foundRow, emailIdx + 1).setValue(body.email);
      if (body.display_name) sh.getRange(foundRow, nameIdx + 1).setValue(body.display_name);
      // 初回連携日を残す (再連携で上書きしない)
      if (!data[foundRow - 1][linkedAtIdx]) sh.getRange(foundRow, linkedAtIdx + 1).setValue(new Date());
      /* 旧カート(WIX/Shopify)の方が初めて連携したときだけ1通。再連携では鳴らない。 */
      if (_firstLink) { try { legacyCartLinkAlert_(body.email, body.display_name); } catch (e1) {} }
    } else {
      // 新規 row 追加（注文がなくても会員登録する）
      const row = new Array(headers.length).fill('');
      row[headers.indexOf('customer_id')] = Utilities.getUuid();
      row[emailIdx] = body.email;
      row[headers.indexOf('name')] = customer_name;
      row[headers.indexOf('total_spent')] = total_spent;
      row[headers.indexOf('order_count')] = orders.length;
      row[lineIdx] = body.line_uid;
      row[nameIdx] = body.display_name || '';
      row[linkedAtIdx] = new Date();
      sh.appendRow(row);
      /* 旧カート(WIX/Shopify)の方が初めて連携したときだけ1通。 */
      try { legacyCartLinkAlert_(body.email, body.display_name); } catch (e1) {}
    }

    const customer = {
      email: body.email,
      name: customer_name,
      total_orders: orders.length,
      total_spent: total_spent,
      line_uid: body.line_uid,
      line_name: body.display_name || '',
      is_new: orders.length === 0
    };

    /* 2026-12-09: 同じ line_uid の「中身の無い行」が残っていると、次回の line_login が
       そちらを先に拾って「登録済み」で止まる。連携できた側を残して uid を外しておく。 */
    try { lineLinkClearGhosts_(body.line_uid, body.email); } catch (e0) {}

    // LINE プッシュ通知: 連携完了 + 配送状況リンク
    sendLinePush(body.line_uid, [buildLinkSuccessMessage(customer_name)]);

    attachCardToCustomer(customer, orders);
    return jsonResponse({ ok:true, customer, orders });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

/* POST line_register { line_uid, display_name, name, phone, zip, address }
   - LINE 友だち追加からの新規会員登録（注文不要）
   - line_uid で既存チェック → 既存なら返却のみ、新規なら customers に追加
*/
/* POST update_profile { line_uid?, email?, name, phone, zip, address }
   会員情報を customers に保存（行が無ければ作成）。name+zip+address が揃えば profile_complete=TRUE。
   有機JAS商品の購入解放はこのフラグで判定する。 */
function updateProfile(body) {
  var uid = body.line_uid || '';
  var email = (body.email || '').toString().trim();
  if (!uid && !email) return jsonResponse({ ok:false, error:'line_uid or email required' });
  var sh = sheet('customers', ['customer_id','email','name','phone','first_order','last_order','total_spent','order_count','line_uid','line_name','linked_at']);
  var headers = sh.getDataRange().getValues()[0];
  function col(n){ var i=headers.indexOf(n); if(i===-1){ i=headers.length; sh.getRange(1,i+1).setValue(n); headers.push(n);} return i; }
  var lineIdx=col('line_uid'), emailIdx=col('email'), nameIdx=col('name'), phoneIdx=col('phone'),
      zipIdx=col('zip'), addrIdx=col('address'), pcIdx=col('profile_complete'), idIdx=col('customer_id'),
      bdayIdx=col('birthday');   /* 🎂 誕生日 (YYYY-MM-DD)。列が無ければ col() が作る */
  var data = sh.getDataRange().getValues();
  /* 🔴 探す順を固定 (2026-08-31)
     旧実装は line_uid と email の OR 一発で、シートの並び順で先に現れた行を取っていた。
     → line_uid を先に全走査し、見つからなければ email で探す。 */
  var foundRow=-1, foundBy='';
  for (var i=1;i<data.length;i++){
    if (uid && String(data[i][lineIdx])===String(uid)) { foundRow=i+1; foundBy='uid'; break; }
  }
  if (foundRow===-1 && email) {
    for (var j=1;j<data.length;j++){
      if (custEmailKey_(data[j][emailIdx])===custEmailKey_(email)) { foundRow=j+1; foundBy='email'; break; }
    }
  }
  if (foundRow===-1) {
    var row=new Array(headers.length).fill('');
    row[idIdx]=Utilities.getUuid();
    if(uid) row[lineIdx]=uid;
    if(email) row[emailIdx]=email;
    sh.appendRow(row); foundRow=sh.getLastRow();
  }
  /* 🔴 email で見つかった行に line_uid を書き戻す (2026-08-31)
     旧実装はここを書いていなかったため line_uid が空のまま残り、
     次に line_register が来ると line_uid で一致せず同じ人の2行目ができていた。 */
  if (foundBy==='email' && uid && !String(sh.getRange(foundRow, lineIdx+1).getValue()||'').trim()) {
    sh.getRange(foundRow, lineIdx+1).setValue(uid);
  }
  if (body.name)    sh.getRange(foundRow, nameIdx+1).setValue(body.name);
  if (body.phone)   sh.getRange(foundRow, phoneIdx+1).setValue(body.phone);
  if (body.zip)     sh.getRange(foundRow, zipIdx+1).setValue(body.zip);
  if (body.address) sh.getRange(foundRow, addrIdx+1).setValue(body.address);
  if (email && !String(sh.getRange(foundRow, emailIdx+1).getValue())) sh.getRange(foundRow, emailIdx+1).setValue(email);
  /* 🎂 誕生日 (YYYY-MM-DD。年より前の登録は MM-DD のまま)。マイページの「お誕生日」欄から来る。
     '' を送ると登録の取り消し。Sheets に日付として解釈されないよう必ず文字列で入れる。 */
  if (body.birthday !== undefined) {
    var bd = normBirthdayFull_(body.birthday);
    var bdCell = sh.getRange(foundRow, bdayIdx+1);
    bdCell.setNumberFormat('@');
    bdCell.setValue(bd);
  }
  /* 🔴 profile_complete は「氏名・郵便番号・住所のどれかを送ってきたとき」だけ計算し直す。
     誕生日だけを保存しに来た呼び出しでここを無条件に上書きすると、
     住所を登録済みの方の profile_complete が空に戻ってしまう。 */
  var touchesProfile = (body.name !== undefined || body.zip !== undefined || body.address !== undefined);
  var complete = !!(body.name && body.zip && body.address);
  if (touchesProfile) sh.getRange(foundRow, pcIdx+1).setValue(complete ? 'TRUE' : '');
  log('update_profile', { uid: uid, email: email, complete: complete, birthday: (body.birthday !== undefined) });
  var rowVals = sh.getRange(foundRow,1,1,headers.length).getValues()[0];
  var customer={}; headers.forEach(function(h,idx){ customer[h]=rowVals[idx]; });
  return jsonResponse({ ok:true, complete: complete, customer: customer });
}

function lineRegister(body) {
  if (!body.line_uid) throw new Error('line_uid required');

  try {
    var sh = sheet('customers', ['customer_id','email','name','phone','first_order','last_order','total_spent','order_count','line_uid','line_name','linked_at']);
    var data = sh.getDataRange().getValues();
    var headers = data[0];

    /* ---- 列を確保 (なければ追加) ---- */
    function ensureCol(name) {
      var idx = headers.indexOf(name);
      if (idx === -1) {
        idx = headers.length;
        sh.getRange(1, idx + 1).setValue(name);
        headers.push(name);
      }
      return idx;
    }
    var lineIdx     = ensureCol('line_uid');
    var nameIdx     = ensureCol('name');
    var phoneIdx    = ensureCol('phone');
    var lineNameIdx = ensureCol('line_name');
    var linkedAtIdx = ensureCol('linked_at');
    var zipIdx      = ensureCol('zip');
    var addressIdx  = ensureCol('address');
    var surveyIdx   = ensureCol('survey_json');
    var emailIdx    = ensureCol('email');

    /* 空欄のときだけ書く (既に入っている値は絶対に潰さない) */
    function fillIfEmpty(rowArr, rowNum, colIdx, val) {
      if (colIdx < 0 || val === '' || val == null) return;
      var cur = rowArr[colIdx];
      if (!String(cur == null ? '' : cur).trim()) sh.getRange(rowNum, colIdx + 1).setValue(val);
    }

    /* 🔴 同一人物の二重登録を防ぐ (2026-08-31)
       旧実装は line_uid 一致だけを見ていた。line_register の呼び出し元
       (line-link.html / mypage.html) が送るのは line_uid・表示名・氏名・電話のみで email が無いため、
       注文で先に作られた C-xxxxxxxx 行を見つけられず、同じ人の2行目 (UUID行) を作っていた。
       → line_uid → 電話(正規化) → email の順で探し、見つかったら行を作らずその行を更新する。
       購入額 (total_spent / order_count) と既存の email には一切触らない。
       電話/メールが一致しても「別の line_uid が既に入っている行」は別人の可能性があるので拾わない。 */
    var hit = -1, hitBy = '';
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][lineIdx]) === String(body.line_uid)) { hit = i; hitBy = 'uid'; break; }
    }
    if (hit === -1) {
      var pk = custPhoneKey_(body.phone);
      if (pk) {
        for (var i2 = 1; i2 < data.length; i2++) {
          if (custPhoneKey_(data[i2][phoneIdx]) === pk &&
              !String(data[i2][lineIdx] == null ? '' : data[i2][lineIdx]).trim()) { hit = i2; hitBy = 'phone'; break; }
        }
      }
    }
    if (hit === -1) {
      var ek = custEmailKey_(body.email);
      if (ek) {
        for (var i3 = 1; i3 < data.length; i3++) {
          if (custEmailKey_(data[i3][emailIdx]) === ek &&
              !String(data[i3][lineIdx] == null ? '' : data[i3][lineIdx]).trim()) { hit = i3; hitBy = 'email'; break; }
        }
      }
    }

    if (hit >= 0) {
      var hitRow = hit + 1, hv = data[hit];
      fillIfEmpty(hv, hitRow, nameIdx,     body.name || body.display_name || '');
      fillIfEmpty(hv, hitRow, phoneIdx,    body.phone || '');
      fillIfEmpty(hv, hitRow, lineNameIdx, body.display_name || '');
      fillIfEmpty(hv, hitRow, zipIdx,      body.zip || '');
      fillIfEmpty(hv, hitRow, addressIdx,  body.address || '');
      if (body.survey && Object.keys(body.survey).length) {
        fillIfEmpty(hv, hitRow, surveyIdx, JSON.stringify(body.survey));
      }
      if (hitBy !== 'uid') {
        /* 電話/メールで当たった行 = まだ LINE と繋がっていない行。ここで初めて line_uid を入れる */
        sh.getRange(hitRow, lineIdx + 1).setValue(body.line_uid);
        if (linkedAtIdx >= 0 && !hv[linkedAtIdx]) sh.getRange(hitRow, linkedAtIdx + 1).setValue(new Date());
      }
      log('line_register_merged', { uid: body.line_uid, by: hitBy, row: hitRow });

      /* line_uid で当たった = 既に会員 → 従来どおり「登録済み」を返す (特典は出さない)。
         電話/メールで当たった = 旧実装なら新規行を作って特典を出していたケース。
         行を増やさないだけにして、画面と特典プッシュは従来と同じ挙動を保つ。 */
      if (hitBy === 'uid') {
        var customer = {};
        var uidVals = sh.getRange(hitRow, 1, 1, headers.length).getValues()[0];
        headers.forEach(function(h, idx) { customer[h] = uidVals[idx]; });
        return jsonResponse({ ok: true, customer: customer, is_new: false });
      }
    } else {
      /* ---- 新規登録 ---- */
      var row = new Array(headers.length).fill('');
      row[headers.indexOf('customer_id')] = Utilities.getUuid();
      row[nameIdx]     = body.name || body.display_name || '';
      row[phoneIdx]    = body.phone || '';
      row[lineIdx]     = body.line_uid;
      row[lineNameIdx] = body.display_name || '';
      row[linkedAtIdx] = new Date();
      row[zipIdx]      = body.zip || '';
      row[addressIdx]  = body.address || '';
      row[surveyIdx]   = JSON.stringify(body.survey || {});
      row[headers.indexOf('total_spent')]  = 0;
      row[headers.indexOf('order_count')]  = 0;
      sh.appendRow(row);
    }

    // アンケート回答を別シートにも記録 (分析用)
    try {
      var surveySheet = sheet('member_surveys', ['ts','line_uid','name','age','family','meat_beef','meat_chicken','frequency','budget','values','source']);
      var sv = body.survey || {};
      surveySheet.appendRow([
        new Date(), body.line_uid, body.name || body.display_name || '',
        sv.age || '', sv.family || '',
        (sv.meat_beef || []).join(','), (sv.meat_chicken || []).join(','),
        sv.frequency || '', sv.budget || '',
        (sv.values || []).join(','), sv.source || ''
      ]);
    } catch(e) { log('survey_save_error', { error: e.message }); }

    var custName = body.name || body.display_name || '';

    // LINE プッシュ通知: 会員登録完了 + 無投薬ムネ肉特典
    sendLinePush(body.line_uid, [buildRegisterRewardMessage(custName)]);

    return jsonResponse({
      ok: true,
      is_new: true,
      customer: {
        name:     custName,
        phone:    body.phone || '',
        line_uid: body.line_uid,
        line_name: body.display_name || '',
        zip:      body.zip || '',
        address:  body.address || ''
      }
    });
  } catch (e) {
    return jsonResponse({ ok: false, error: e.message });
  }
}

/* ============================================================
   LINE Messaging API — Push Message ヘルパー
   ============================================================
   GAS Script Properties に LINE_CHANNEL_TOKEN を設定必須。
   LINE Developers Console → エダチク公式LINE → Messaging API設定
   → チャネルアクセストークン（長期）を発行して貼り付ける。
*/
function sendLinePush(lineUid, messages) {
  var token = cfg('LINE_CHANNEL_TOKEN');
  if (!token || !lineUid) return false;
  try {
    var res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'Authorization': 'Bearer ' + token },
      payload: JSON.stringify({ to: lineUid, messages: messages }),
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    if (code >= 200 && code < 300) return true;
    log('line_push_failed', { line_uid: lineUid, code: code, body: res.getContentText() });
    return false;
  } catch (e) {
    log('line_push_error', { line_uid: lineUid, error: e.message });
    return false;
  }
}

/* LINE連携特典のクーポンコード。Script Property LINK_COUPON_CODE で差し替え可（デプロイ不要）。
   Stripe側に同名のクーポン(10%OFF)が存在することが前提。line-link.html の表示も合わせること。 */
function linkCouponCode_() {
  return cfg('LINK_COUPON_CODE', 'LINE10');
}

/* 🎟️ 顧客クーポンの正規化＋許可リスト（2026-07-26 新設）。
   🔴 フロント checkout.html の `COUPONS`(:2258付近) と**必ず対で維持する**。
      片方だけに足すと「入力できるのに記録されない」「記録されるのに割引されない」になる。
   🔴 キー名の罠：決済ページは `couponCode`(キャメル)で送る。`createBankOrder` は元から
      couponCode を読んでいたが `createCheckout` は `coupon_code`(スネーク)を読んでいたため、
      LINE10 の割引も「1人1回」ガードも**一度も動いていなかった**（2026-07-26 発見）。
      ここで両方を受けて正規化し、以後どちらのケースでも同じ結果にする。
   値引きの実体はフロントが単価を書き換えて表現する（Stripe coupon は使わない）。
   ここは「どのコードが使われたか」を確定し metadata に刻む役割＝1人1回ガードの根拠になる。 */
function normalizeCustomerCoupon_(body) {
  var raw = String((body && (body.couponCode || body.coupon_code)) || '').trim().toUpperCase();
  if (!raw) return '';
  var allowed = { 'エダチク10': true };
  allowed[linkCouponCode_()] = true;         // 既定 LINE10（LINK_COUPON_CODE で変更可）
  /* 🎟️ 期間限定コード「エダチク」(2026-09-22 新設・9/27まで)。
     期限は固定日。過ぎたら許可リストに入れない＝案内した締切を嘘にしない。
     🔴 checkout.html の COUPONS(until) と必ず対で維持すること。 */
  var EDACHIKU_UNTIL = cfg('EDACHIKU_COUPON_UNTIL', '2026-09-27');
  if (Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd') <= EDACHIKU_UNTIL) {
    allowed['エダチク'] = true;
  }
  if (!allowed[raw]) {
    log('coupon_unknown_code', { code: raw.slice(0, 32) });
    return '';                               // 未知コードは無視（フロントが弾く前提の保険）
  }
  return raw;
}

/* 連携特典クーポンの「1人(1メール)1回」ガード。
   支払済みで orders に落ちた注文の metadata_json に coupon_code が刻まれる（createCheckout の
   session.metadata 経由）ので、同メール×同コードの既存行があれば checkout 作成を拒否する。
   注: メール違いは検知不可 / 決済未完了(離脱)はカウントしない（再挑戦可）仕様。 */
function assertLinkCouponUnused_(email) {
  var code = linkCouponCode_();
  var em = String(email || '').trim().toLowerCase();
  if (!em) throw new Error('クーポンのご利用にはメールアドレスの入力が必要です');
  var sh = sheet('orders');
  var rows = sh.getDataRange().getValues();
  if (rows.length < 2) return;
  var h = rows[0];
  var iMail = h.indexOf('customer_email');
  var iMeta = h.indexOf('metadata_json');
  if (iMail < 0 || iMeta < 0) return;
  var needle = '"coupon_code":"' + code + '"';
  for (var r = 1; r < rows.length; r++) {
    if (String(rows[r][iMail] || '').trim().toLowerCase() !== em) continue;
    if (String(rows[r][iMeta] || '').indexOf(needle) >= 0) {
      throw new Error('クーポン「' + code + '」はお一人様1回までのご利用です');
    }
  }
}

/** 連携完了後に送る Flex Message（購入歴の有無に関わらずクーポン付き） */
function buildLinkSuccessMessage(customerName) {
  var liffMypage = 'https://liff.line.me/' + cfg('LIFF_ID', '1657458587-mz1dR9e6') + '/mypage.html';
  var liffShop = 'https://liff.line.me/' + cfg('LIFF_ID', '1657458587-mz1dR9e6') + '/shop.html';
  var coupon = linkCouponCode_();
  return {
    type: 'flex',
    altText: '🎁 連携ありがとうございます — 全品10%OFFクーポンをどうぞ',
    contents: {
      type: 'bubble',
      hero: {
        type: 'image',
        url: 'https://www.eda-livestock.com/public/images/cuts/hero-0.jpeg',
        size: 'full',
        aspectRatio: '20:9',
        aspectMode: 'cover'
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'md',
        contents: [
          { type: 'text', text: '✅ アカウント連携完了', weight: 'bold', size: 'lg', color: '#1a1a1a' },
          { type: 'text', text: (customerName || 'お客') + '様、連携ありがとうございます。\n特典として全品10%OFFクーポンをお贈りします🎁', wrap: true, size: 'sm', color: '#666666' },
          { type: 'separator' },
          { type: 'text', text: 'クーポンコード', weight: 'bold', size: 'xs', color: '#888888', margin: 'md' },
          { type: 'text', text: coupon, weight: 'bold', size: 'xxl', color: '#0F3D2E', align: 'center' },
          { type: 'text', text: 'お会計の「クーポンコード」欄に入力 → 全品10%OFF！', wrap: true, size: 'xs', color: '#999999' }
        ]
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            action: { type: 'uri', label: '🛒 クーポンを使って商品を見る', uri: liffShop },
            style: 'primary',
            color: '#0F3D2E'
          },
          {
            type: 'button',
            action: { type: 'uri', label: '📦 配送状況を確認する', uri: liffMypage },
            style: 'secondary'
          }
        ]
      }
    }
  };
}

/** 新規会員登録後に送る Flex Message (全品10%OFFクーポン特典) */
function buildRegisterRewardMessage(customerName) {
  var liffShop = 'https://liff.line.me/' + cfg('LIFF_ID', '1657458587-mz1dR9e6') + '/shop.html';
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  return {
    type: 'flex',
    altText: '🎁 全品10%OFFクーポン — 会員登録ありがとうございます',
    contents: {
      type: 'bubble',
      hero: {
        type: 'image',
        url: 'https://www.eda-livestock.com/public/images/cuts/hero-0.jpeg',
        size: 'full',
        aspectRatio: '20:9',
        aspectMode: 'cover'
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'md',
        contents: [
          { type: 'text', text: '🎁 全品10%OFFクーポン GET!', weight: 'bold', size: 'lg', color: '#0F3D2E' },
          { type: 'text', text: greeting + '、会員登録ありがとうございます！アンケート回答特典の全品10%OFFクーポンです。', wrap: true, size: 'sm', color: '#666666' },
          { type: 'separator' },
          { type: 'text', text: 'クーポンコード', weight: 'bold', size: 'xs', color: '#888888', margin: 'md' },
          { type: 'text', text: linkCouponCode_(), weight: 'bold', size: 'xxl', color: '#0F3D2E', align: 'center' },
          { type: 'text', text: 'お会計の「クーポンコード」欄に入力 → 全品10%OFF！', wrap: true, size: 'xs', color: '#999999' }
        ]
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            action: { type: 'uri', label: '🛒 商品を見る', uri: liffShop },
            style: 'primary',
            color: '#0F3D2E',
            height: 'sm'
          }
        ]
      }
    }
  };
}

/* shipEta = 「9月5日（金）」形式の発送予定日。空文字なら行ごと出さない（未入金・定期便など）。 */
function buildOrderConfirmMessage(customerName, orderNum, totalYen, shipEta) {
  var liffId = cfg('LIFF_ID', '1657458587-mz1dR9e6');
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  var etaRows = shipEta ? [{ type: 'box', layout: 'horizontal', contents: [
    { type: 'text', text: '発送予定日', size: 'xs', color: '#888888', flex: 3 },
    { type: 'text', text: shipEta, size: 'xs', color: '#0F3D2E', weight: 'bold', flex: 5, align: 'end' }
  ]}] : [];
  return {
    type: 'flex',
    altText: '【江田畜産】ご注文を受け付けました（' + orderNum + '）',
    contents: {
      type: 'bubble',
      hero: {
        type: 'image',
        url: 'https://www.eda-livestock.com/public/images/cuts/hero-0.jpeg',
        size: 'full',
        aspectRatio: '20:9',
        aspectMode: 'cover'
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'md',
        contents: [
          { type: 'text', text: '✅ ご注文ありがとうございます', weight: 'bold', size: 'md', color: '#2d5016' },
          { type: 'text', text: greeting + '、ご注文を受け付けました。', size: 'sm', color: '#555555', wrap: true },
          { type: 'separator' },
          { type: 'box', layout: 'horizontal', contents: [
            { type: 'text', text: '注文番号', size: 'xs', color: '#888888', flex: 3 },
            { type: 'text', text: orderNum, size: 'xs', color: '#333333', flex: 5, align: 'end' }
          ]},
          { type: 'box', layout: 'horizontal', contents: [
            { type: 'text', text: '合計金額', size: 'xs', color: '#888888', flex: 3 },
            { type: 'text', text: '¥' + (totalYen || 0).toLocaleString(), size: 'xs', color: '#333333', weight: 'bold', flex: 5, align: 'end' }
          ]}
        ].concat(etaRows, [
          { type: 'text', text: '発送予定日はマイページでもご確認いただけます。発送時に追跡番号をお知らせします。', size: 'xxs', color: '#999999', wrap: true, margin: 'md' }
        ])
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            action: {
              type: 'uri',
              label: '📦 配送状況を確認する',
              uri: 'https://liff.line.me/' + liffId + '/mypage.html'
            },
            style: 'primary',
            color: '#2d5016',
            height: 'sm'
          }
        ]
      }
    }
  };
}

/* 銀行振込の入金確認 → 「発送予定日」のお知らせ LINE Flex（2026-09-01）。
   カード決済は注文確認(buildOrderConfirmMessage)に予定日が入るので、こちらは振込専用。 */
function buildPaymentConfirmedMessage(customerName, orderNum, shipEta) {
  var liffId = cfg('LIFF_ID', '1657458587-mz1dR9e6');
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  return {
    type: 'flex',
    altText: '【江田畜産】ご入金を確認しました／' + shipEta + 'に発送予定です（' + orderNum + '）',
    contents: {
      type: 'bubble',
      hero: { type: 'image', url: 'https://www.eda-livestock.com/public/images/line/ship-truck.png',
              size: 'full', aspectRatio: '20:9', aspectMode: 'cover' },
      body: {
        type: 'box', layout: 'vertical', spacing: 'md',
        contents: [
          { type: 'text', text: '✅ ご入金を確認しました', weight: 'bold', size: 'md', color: '#2d5016' },
          { type: 'text', text: greeting + '、ありがとうございます。下記の予定で発送いたします。', size: 'sm', color: '#555555', wrap: true },
          { type: 'separator' },
          { type: 'box', layout: 'horizontal', contents: [
            { type: 'text', text: '注文番号', size: 'xs', color: '#888888', flex: 3 },
            { type: 'text', text: orderNum, size: 'xs', color: '#333333', flex: 5, align: 'end' }
          ]},
          { type: 'box', layout: 'horizontal', contents: [
            { type: 'text', text: '発送予定日', size: 'xs', color: '#888888', flex: 3 },
            { type: 'text', text: shipEta, size: 'xs', color: '#0F3D2E', weight: 'bold', flex: 5, align: 'end' }
          ]},
          { type: 'text', text: '発送予定日はマイページでもご確認いただけます。発送時に追跡番号をお知らせします。', size: 'xxs', color: '#999999', wrap: true, margin: 'md' }
        ]
      },
      footer: {
        type: 'box', layout: 'vertical',
        contents: [{ type: 'button', style: 'primary', color: '#2d5016', height: 'sm',
          action: { type: 'uri', label: '📦 マイページで確認する',
                    uri: 'https://liff.line.me/' + liffId + '/mypage.html' } }]
      }
    }
  };
}

/* 同上のメール版（LINE未連携 or LINE送信失敗時）。 */
function sendPaymentConfirmedEmail(email, customerName, orderNum, shipEta) {
  if (!email) return;
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  MailApp.sendEmail({
    to: email,
    name: BRAND_MAIL.sender,
    subject: '【江田畜産】ご入金を確認しました（' + orderNum + '）',
    body:   // plain fallback（JIS外の装飾文字を使わない＝文字化け防止）
      greeting + '\n\n' +
      'ご入金を確認いたしました。ありがとうございます。\n\n' +
      'ご注文番号: ' + orderNum + '\n' +
      '発送予定日: ' + shipEta + '\n\n' +
      'マイページ: https://www.eda-livestock.com/mypage.html\n\n' +
      '江田畜産株式会社 / backoffice@eda-livestock.com\n' +
      'https://www.eda-livestock.com/',
    htmlBody: brandEmailHtml_({
      heroUrl: BRAND_MAIL.heroShip,
      title: 'ご入金を確認しました',
      intro: greeting + '、ご入金を確認いたしました。<br>下記の予定で、宮崎の牧場より発送いたします。',
      rows: [['ご注文番号', orderNum], ['発送予定日', shipEta]],
      ctaLabel: 'マイページで確認する',
      ctaUrl: 'https://www.eda-livestock.com/mypage.html',
      note: '※ 商品はクール冷凍便でお届けします。発送時に追跡番号をお知らせいたします。<br>※ 発送予定日はマイページでもご確認いただけます。'
    })
  });
}

/* email → customers シートの line_uid を逆引き (見つからなければ '')。
   注文metadataにline_uidが無い既存LINE友だち(Web決済)もLINE通知へ寄せるため。 */
function lineUidForEmail(email) {
  if (!email) return '';
  try {
    var sh = ss().getSheetByName('customers');
    if (!sh) return '';
    var data = sh.getDataRange().getValues();
    if (data.length < 2) return '';
    var headers = data[0];
    var eIdx = headers.indexOf('email');
    var uIdx = headers.indexOf('line_uid');
    if (eIdx === -1 || uIdx === -1) return '';
    var target = String(email).trim().toLowerCase();
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][eIdx]).trim().toLowerCase() === target) {
        return String(data[i][uIdx] || '').trim();
      }
    }
  } catch (e) { /* fallthrough */ }
  return '';
}

/* 発送通知 (②) の LINE Flex。配送番号・お届け予定・追跡ボタン(クロネコヤマト)。 */
function buildShipNotifyMessage(customerName, orderNum, tracking, deliveryDate) {
  var liffId = cfg('LIFF_ID', '1657458587-mz1dR9e6');
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  var mypage = 'https://liff.line.me/' + liffId + '/mypage.html';
  var trackUrl = tracking
    ? ('https://toi.kuronekoyamato.co.jp/cgi-bin/tneko?number01=' + encodeURIComponent(tracking))
    : mypage;
  var rows = [
    { type: 'text', text: '📦 商品を発送しました', weight: 'bold', size: 'md', color: '#2d5016' },
    { type: 'text', text: greeting + '、ご注文の商品を発送しました。', size: 'sm', color: '#555555', wrap: true },
    { type: 'separator' },
    { type: 'box', layout: 'horizontal', contents: [
      { type: 'text', text: '注文番号', size: 'xs', color: '#888888', flex: 4 },
      { type: 'text', text: orderNum, size: 'xs', color: '#333333', flex: 6, align: 'end', wrap: true }
    ]},
    { type: 'box', layout: 'horizontal', contents: [
      { type: 'text', text: '配送番号', size: 'xs', color: '#888888', flex: 4 },
      { type: 'text', text: tracking || '—', size: 'xs', color: '#333333', weight: 'bold', flex: 6, align: 'end', wrap: true }
    ]}
  ];
  if (deliveryDate) {
    rows.push({ type: 'box', layout: 'horizontal', contents: [
      { type: 'text', text: 'お届け予定', size: 'xs', color: '#888888', flex: 4 },
      { type: 'text', text: deliveryDate, size: 'xs', color: '#2d5016', weight: 'bold', flex: 6, align: 'end', wrap: true }
    ]});
  }
  rows.push({ type: 'text', text: 'クロネコヤマトでお届けします。下のボタンから配送状況をご確認いただけます。', size: 'xxs', color: '#999999', wrap: true, margin: 'md' });
  return {
    type: 'flex',
    altText: '【江田畜産】商品を発送しました（' + orderNum + '）配送番号 ' + (tracking || ''),
    contents: {
      type: 'bubble',
      hero: { type: 'image', url: 'https://www.eda-livestock.com/public/images/line/ship-truck.png', size: 'full', aspectRatio: '16:9', aspectMode: 'cover' },
      body: { type: 'box', layout: 'vertical', spacing: 'md', contents: rows },
      footer: { type: 'box', layout: 'vertical', spacing: 'sm', contents: [
        { type: 'button', action: { type: 'uri', label: '📦 配送状況を確認する', uri: trackUrl }, style: 'primary', color: '#2d5016', height: 'sm' },
        { type: 'button', action: { type: 'uri', label: 'マイページ', uri: mypage }, style: 'link', color: '#2d5016', height: 'sm' }
      ]}
    }
  };
}

/* 発送通知 (②) のメール (LINE未連携の顧客向けフォールバック)。 */
function sendShippingEmail(email, customerName, orderNum, tracking, deliveryDate) {
  if (!email) return;
  var greeting = customerName ? (customerName + ' 様') : 'お客様';
  var trackUrl = tracking ? 'https://toi.kuronekoyamato.co.jp/cgi-bin/tneko?number01=' + encodeURIComponent(tracking) : '';
  var rows = [['ご注文番号', orderNum], ['お問い合わせ番号', tracking || '-']];
  if (deliveryDate) rows.push(['お届け予定', deliveryDate]);
  var lines = [
    greeting,
    '',
    'ご注文の商品を発送いたしました。',
    '',
    '注文番号: ' + orderNum,
    '配送番号: ' + (tracking || '-')
  ];
  if (deliveryDate) lines.push('お届け予定: ' + deliveryDate);
  if (trackUrl) {
    lines.push('');
    lines.push('配送状況の確認（クロネコヤマト）:');
    lines.push(trackUrl);
  }
  lines.push('');
  lines.push('このたびは江田畜産をご利用いただき、誠にありがとうございます。');
  try {
    MailApp.sendEmail({
      to: email,
      name: BRAND_MAIL.sender,
      subject: '【江田畜産】商品を発送しました（' + orderNum + '）',
      body: lines.join('\n'),
      htmlBody: brandEmailHtml_({
        heroUrl: BRAND_MAIL.heroShip,
        title: '商品を発送しました',
        intro: greeting + '、お待たせいたしました。<br>ご注文の商品をクール冷凍便で発送いたしました。お受け取り後は冷凍庫で保管してください。',
        rows: rows,
        ctaLabel: '配送状況を確認する',
        ctaUrl: trackUrl || 'https://www.eda-livestock.com/mypage.html',
        cta2Label: 'マイページ',
        cta2Url: 'https://www.eda-livestock.com/mypage.html',
        note: '※ お問い合わせ番号の反映には数時間かかる場合があります。<br>※ 解凍は冷蔵庫でゆっくり戻していただくと、旨みを逃さずお召し上がりいただけます。'
      })
    });
  } catch (e) {
    log('shipping_email_error', { order: orderNum, error: e.message });
  }
}

/* ============================================================
   CUSTOMER SEGMENTATION — LINE 公式メッセージ送信用セグメント抽出
   ------------------------------------------------------------
   GET ?action=customers_segment&type=<segment_type>
   返却: { ok, count, customers: [{customer_id,email,name,line_uid,line_name,total_spent,order_count,last_order,...}] }

   segment_type:
   - line_purchased  : LINE 友だち + 購入済 (リピート訴求・VIP案内)
   - line_only       : LINE 友だち のみ・購入なし (初回 50%OFF クーポン)
   - purchased_only  : 購入済 / LINE 未連携 (LINE 連携 5%OFF クーポン)
   - churn_risk      : 最終注文から 30 日以上経過 (カムバッククーポン)
   - vip             : 累計 ¥30,000 以上 (VIP 限定案内)
   ============================================================ */
function customersSegment(params) {
  try {
    const type = (params && params.type) || 'all';
    const sh = sheet('customers');
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return jsonResponse({ ok:true, count:0, customers:[] });

    const headers = data[0];
    const idx = (col) => headers.indexOf(col);

    const now = new Date();
    const DAY_30_MS = 30 * 24 * 60 * 60 * 1000;

    const customers = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const customer = {};
      headers.forEach((h, k) => { customer[h] = row[k]; });

      const has_line = !!customer.line_uid;
      const has_orders = (Number(customer.order_count) || 0) > 0;
      const total_spent = Number(customer.total_spent) || 0;

      let last_order_at = customer.last_order_at || customer.last_order;
      if (last_order_at && typeof last_order_at === 'string') {
        try { last_order_at = new Date(last_order_at); } catch(e) { last_order_at = null; }
      }
      const days_since_last = last_order_at ? Math.floor((now - last_order_at) / (24*60*60*1000)) : 9999;

      let match = false;
      switch (type) {
        case 'line_purchased':  match = has_line && has_orders; break;
        case 'line_only':       match = has_line && !has_orders; break;
        case 'purchased_only':  match = !has_line && has_orders; break;
        case 'churn_risk':      match = has_orders && days_since_last > 30; break;
        case 'vip':             match = total_spent >= 30000; break;
        case 'all':             match = true; break;
        default:                match = false;
      }

      if (match) {
        customers.push({
          customer_id: customer.customer_id,
          email: customer.email,
          name: customer.name,
          phone: customer.phone,
          line_uid: customer.line_uid,
          line_name: customer.line_name,
          total_spent: total_spent,
          order_count: Number(customer.order_count) || 0,
          first_order: customer.first_order,
          last_order: customer.last_order,
          days_since_last_order: has_orders ? days_since_last : null,
          has_line: has_line,
          has_orders: has_orders
        });
      }
    }

    return jsonResponse({
      ok: true,
      type: type,
      count: customers.length,
      generated_at: new Date().toISOString(),
      customers: customers
    });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

/* ============================================================
   CUSTOMER CSV EXPORT — LINE Official Account Manager オーディエンス import 用
   ------------------------------------------------------------
   GET ?action=customers_csv&type=<segment_type>[&format=line_audience|standard]

   format:
   - line_audience  : line_uid のみ 1 列 (LINE Manager オーディエンス import 形式)
   - standard       : 全項目 CSV (Excel 互換)
   - default        : standard
   ============================================================ */
function customersCsv(params) {
  try {
    const type = (params && params.type) || 'all';
    const format = (params && params.format) || 'standard';

    // 内部で customersSegment を呼ぶ (重複ロジック排除)
    const segmentRes = customersSegment({ type: type });
    const data = JSON.parse(segmentRes.getContent());
    if (!data.ok) throw new Error(data.error || 'segment failed');

    let csv = '';

    if (format === 'line_audience') {
      // LINE Official Manager オーディエンス: line_uid のみ・ヘッダーなし
      csv = data.customers
        .filter(c => c.line_uid)
        .map(c => c.line_uid)
        .join('\n');
    } else {
      // 標準 CSV (BOM 付き Excel 互換)
      csv = '﻿'; // UTF-8 BOM
      csv += 'customer_id,email,name,phone,line_uid,line_name,total_spent,order_count,first_order,last_order,days_since_last_order,has_line,has_orders\n';
      data.customers.forEach(c => {
        const fields = [
          c.customer_id || '',
          c.email || '',
          (c.name || '').replace(/,/g, ' '),
          c.phone || '',
          c.line_uid || '',
          (c.line_name || '').replace(/,/g, ' '),
          c.total_spent,
          c.order_count,
          c.first_order || '',
          c.last_order || '',
          c.days_since_last_order != null ? c.days_since_last_order : '',
          c.has_line ? 'TRUE' : 'FALSE',
          c.has_orders ? 'TRUE' : 'FALSE'
        ];
        // フィールドにカンマや改行を含む場合は "..." で包む
        csv += fields.map(f => {
          const s = String(f);
          if (s.includes(',') || s.includes('"') || s.includes('\n')) {
            return '"' + s.replace(/"/g, '""') + '"';
          }
          return s;
        }).join(',') + '\n';
      });
    }

    const filename = 'eda_customers_' + type + '_' + Utilities.formatDate(new Date(), 'JST', 'yyyyMMdd_HHmm') + '.csv';

    return ContentService.createTextOutput(csv)
      .setMimeType(ContentService.MimeType.CSV)
      .downloadAsFile(filename);
  } catch (e) {
    return ContentService.createTextOutput('Error: ' + e.message).setMimeType(ContentService.MimeType.TEXT);
  }
}

/* ============================================================
   SEGMENT STATS — ダッシュボード用のセグメント別人数集計
   GET ?action=segment_stats
   ============================================================ */
function segmentStats() {
  try {
    const types = ['line_purchased', 'line_only', 'purchased_only', 'churn_risk', 'vip', 'all'];
    const stats = {};
    types.forEach(t => {
      const res = customersSegment({ type: t });
      const data = JSON.parse(res.getContent());
      stats[t] = data.count || 0;
    });

    return jsonResponse({
      ok: true,
      generated_at: new Date().toISOString(),
      segments: stats,
      summary: {
        total_customers: stats.all,
        line_linked: stats.line_purchased + stats.line_only,
        line_linked_rate: stats.all > 0 ? Math.round((stats.line_purchased + stats.line_only) / stats.all * 100) : 0,
        purchased: stats.line_purchased + stats.purchased_only,
        churn_risk_count: stats.churn_risk,
        vip_count: stats.vip
      }
    });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

/* ============================================================
   STAFF endpoints (商品管理・注文管理用)
   ============================================================ */
/* ============================================================
   🔒 STAFF 認証トークン（ステートレス HMAC・12時間有効）
   - 秘密鍵 = Script Properties STAFF_TOKEN_SECRET（無ければ自動生成・サーバ内のみ）
   - token = "<expMs>.<base64url(HMAC_SHA256(expMs, secret))>"
   - staffLogin で発行 → フロントが ?token= で送る → requireStaff(e) が router で検証
   ============================================================ */
function staffSecret_() {
  var p = PropertiesService.getScriptProperties();
  var s = p.getProperty('STAFF_TOKEN_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('STAFF_TOKEN_SECRET', s); }
  return s;
}
function makeStaffToken_(expMs) {
  var sig = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(String(expMs), staffSecret_()));
  return String(expMs) + '.' + sig;
}
function verifyStaffToken_(token) {
  if (!token) return false;
  var parts = String(token).split('.');
  if (parts.length !== 2) return false;
  var expMs = Number(parts[0]);
  if (!expMs || Date.now() > expMs) return false;
  var expect = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(String(expMs), staffSecret_()));
  return expect === parts[1];
}
function requireStaff(e) {
  var token = (e && e.parameter && e.parameter.token) || '';
  return verifyStaffToken_(token);
}

/* 🔴 PIN に既定値を置かない（2026-09-01 田崎さん指示）。
   以前は cfg の第2引数に既定のPINが書かれており、Script Property が消えると
   誰でもその既定値で STAFF ポータルに入れた。このリポジトリは公開なので、
   既定値を書いておくことは「鍵の在り処を公開する」のと同じ。
   未設定なら誰も入れない＝安全側に倒す。復旧は Script Properties に
   STAFF_PIN を入れ直すだけ（コードの変更もデプロイも要らない）。 */
function staffLogin(params) {
  const pin = String(params.pin || '');
  const validPin = String(cfg('STAFF_PIN', '') || '');
  if (!validPin) {
    log('staff_login_no_pin', {});
    return jsonResponse({ ok:false, success:false, error: 'STAFF_PIN が未設定です。管理者にご連絡ください。' });
  }
  if (!pin || pin !== validPin) {
    return jsonResponse({ ok:false, success:false, error: 'Invalid PIN' });
  }
  const token = makeStaffToken_(Date.now() + 12 * 3600 * 1000); // 12h 有効
  return jsonResponse({ ok:true, success:true, token: token, name: '江田畜産スタッフ', role: 'admin' });
}

function staffDashboard() {
  // 既存の dashboardSummary を再利用
  return dashboardSummary({ range: '30d' });
}

/* GET ?action=staff_inventory
   在庫上書きシート (stock_overrides) があれば、その値を返却。
   なければ products-master.js のデフォルト stock を返す (フロント側で同期)。
*/
/* ============================================================
   PRODUCTS シート操作 — products タブが SOT (Single Source of Truth)
   ・public_products / staff_inventory: 同じデータを返す
   ・staff_update_stock / staff_product_save: products シートを直接更新
   ・staff_product_delete: products シートから行削除
   ・旧 product_overrides / stock_overrides は廃止 (使わない)
   ============================================================ */
const PRODUCTS_HEADERS = [
  'productId','variantId','sku','stripePriceId',
  'name','variant','price','weight','stock','temp',
  'category','categoryLabel','tagEn','description',
  'image','isOrganic','comingSoon','published','components'
];

/* ============================================================
   BOM (調合) — セット商品を構成品に展開して在庫を管理する
   ------------------------------------------------------------
   セット商品は「自分の stock」ではなく「構成品の stock」で
   在庫チェック(validateStockBeforeCheckout)と
   在庫減算(decrementStockAfterOrder)を行う。
   → セットが1つ売れたら構成品がそれぞれ減る＝二重販売しない。

   定義場所は2つ。両方あればシートが優先。
     1. products シートの components 列 (JSON文字列・列は任意)
        [{"name":"ミスジステーキ","qty":1},{"name":"切り落とし","qty":1}]
     2. 下の PRODUCT_BOM 定数 (列を足さずに使える)
   name は products シートの name と完全一致させること
   (在庫の突合は全て name 一致で動いているため)。
   ============================================================ */
const PRODUCT_BOM = {
  '肉の日限定セット': [
    { name: 'ミスジステーキ', qty: 1 },
    { name: '切り落とし',     qty: 1 }
  ]
};

/* ============================================================
   🍱 定期便ボックスの中身 (PLAN_BOM)
   ------------------------------------------------------------
   定期便は products シートに行が無く plans(subscription_plans) タブで
   別管理なので、PRODUCT_BOM とは別に持つ。中身は同タブの items 列と
   subscription.html の表示に合わせてある (品数も spec と一致):
     ミニ 6品 / プロ 8品 / VIP 14品
   鶏は商品名が「平飼い鶏 モモ」のようにスペース入り。1文字でも違うと
   黙って在庫が減らないので、products の name と必ず突き合わせること。

   🔴 2026-08-31 から既定で有効。2026-06-13 に「定期便ボックスは誤減算防止の
      ため個別 decrement しない」と決めた経緯があるが、その前提だった
      「定期便は別在庫」が誤りで、実際はECと同じ在庫から出していると
      田崎さんに確認できたため切り替えた。止めるときは Script Property
      SUB_STOCK_DECREMENT='false'。
   ============================================================ */
const PLAN_BOM = {
  'ミニプラン': [
    { name: '赤身ステーキ',     qty: 1 },
    { name: '赤身スライス',     qty: 1 },
    { name: '切り落とし',       qty: 1 },
    { name: '平飼い鶏 モモ',    qty: 1 },
    { name: '平飼い鶏 ムネ',    qty: 1 },
    { name: '平飼い鶏 ミンチ',  qty: 1 }
  ],
  'プロプラン': [
    { name: '赤身ステーキ',     qty: 1 },
    { name: 'サイコロステーキ', qty: 1 },
    { name: '赤身スライス',     qty: 1 },
    { name: '切り落とし',       qty: 1 },
    { name: '平飼い鶏 モモ',    qty: 1 },
    { name: '平飼い鶏 ムネ',    qty: 1 },
    { name: '平飼い鶏 ミンチ',  qty: 2 }
  ],
  'VIPプラン': [
    { name: '赤身ステーキ',     qty: 2 },
    { name: '赤身スライス',     qty: 2 },
    { name: '切り落とし',       qty: 2 },
    { name: '霜降スライス',     qty: 1 },
    { name: 'サイコロステーキ', qty: 1 },
    { name: '平飼い鶏 モモ',    qty: 2 },
    { name: '平飼い鶏 ムネ',    qty: 2 },
    { name: '平飼い鶏 ミンチ',  qty: 2 }
  ]
};

/* 定期便の在庫減算を有効にするか。
   🔴 2026-08-31 田崎さん指示で既定ONにした（それまでは既定OFF）。
      定期便の肉はECと同じ在庫から出しているため、減らさないと在庫が
      実物より多く表示され続ける。
   緊急停止したいときだけ Script Property SUB_STOCK_DECREMENT に
   'false' を入れる（エディタで実行しなくても値を1つ足すだけで止まる）。 */
function subStockEnabled_() {
  return String(cfg('SUB_STOCK_DECREMENT', 'true')).toLowerCase() !== 'false';
}

/* 注文明細のタイトルから定期便プランを見つけて中身を返す。定期便でなければ null。
   タイトルは初回と継続で形が違う (継続は「ミニプラン 定期便（1.2kg・6品）」)ので
   完全一致ではなく「プラン名を含むか」で判定する。複数当たったら長い方を採る。 */
function planComponentsForTitle_(title) {
  var t = String(title || '');
  if (!t) return null;
  var hit = '';
  Object.keys(PLAN_BOM).forEach(function (k) {
    if (t.indexOf(k) >= 0 && k.length > hit.length) hit = k;
  });
  return hit ? PLAN_BOM[hit] : null;
}

/* 商品名 → 構成品 の対応表を作る (シート列 > 定数 の優先順) */

/* 商品名 → 構成品 の対応表を作る (シート列 > 定数 の優先順) */
function bomMap_(data, headers) {
  const map = {};
  Object.keys(PRODUCT_BOM).forEach(k => { map[k] = PRODUCT_BOM[k]; });

  const nameIdx = headers.indexOf('name');
  const compIdx = headers.indexOf('components');
  if (nameIdx === -1 || compIdx === -1) return map;

  for (let i = 1; i < data.length; i++) {
    const raw = data[i][compIdx];
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) map[data[i][nameIdx]] = parsed;
    } catch (e) {
      log('bom_parse_error', { name: data[i][nameIdx], raw: String(raw).slice(0, 120) });
    }
  }
  return map;
}

/* {商品名: 必要数} を受け取り、セットを構成品に置き換えた {商品名: 必要数} を返す。
   入れ子セットにも対応。循環参照は深さ5で打ち切る (無限ループ防止)。 */
function expandBundles_(unitsByTitle, data, headers) {
  const bom = bomMap_(data, headers);
  if (!Object.keys(bom).length) return unitsByTitle;

  let cur = unitsByTitle;
  for (let depth = 0; depth < 5; depth++) {
    let expanded = false;
    const next = {};
    Object.keys(cur).forEach(title => {
      const units = cur[title];
      const comps = bom[title];
      if (!comps) { next[title] = (next[title] || 0) + units; return; }
      expanded = true;
      comps.forEach(c => {
        const n = c.name || c.title;
        if (!n) return;
        next[n] = (next[n] || 0) + units * (Number(c.qty) || 1);
      });
    });
    cur = next;
    if (!expanded) break;
  }
  return cur;
}

function productsSheet() {
  return sheet('products', PRODUCTS_HEADERS);
}

function staffInventory() {
  try {
    const sh = productsSheet();
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return jsonResponse({ ok:true, products: [], source: 'empty' });
    const headers = data[0];
    const products = data.slice(1).map(row => {
      const p = {}; headers.forEach((h, i) => p[h] = row[i]);
      return p;
    });
    return jsonResponse({ ok:true, products, source: 'sheet:products' });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

/* POST staff_update_stock { variantId, stock } — 在庫数のみ高速更新 */
function staffUpdateStock(body) {
  if (!body.variantId) throw new Error('variantId required');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);  // 在庫の read-modify-write を直列化（同時更新のロストアップデート防止）
  try {
    const sh = productsSheet();
    const data = sh.getDataRange().getValues();
    const headers = data[0];
    const vidIdx = headers.indexOf('variantId');
    const stockIdx = headers.indexOf('stock');
    for (let i = 1; i < data.length; i++) {
      if (data[i][vidIdx] === body.variantId) {
        const _prev = Number(data[i][stockIdx]) || 0;
        const _next = Number(body.stock) || 0;
        sh.getRange(i + 1, stockIdx + 1).setValue(_next);
        /* 📅 管理画面で0にした＝予約開始／1以上に戻した＝予約日の表示を消す */
        stampSoldOutAt_(sh, headers, i + 1, _prev, _next);
        return jsonResponse({ ok:true, row: i + 1 });
      }
    }
    return jsonResponse({ ok:false, error: 'variantId not found in products sheet' });
  } finally {
    lock.releaseLock();
  }
}

/* POST staff_product_save { 全フィールド } — 新規追加 or 全フィールド更新 */
function staffProductSave(body) {
  if (!body.variantId) throw new Error('variantId required');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);  // 商品行の read-modify-write を直列化
  try {
    const sh = productsSheet();
    const data = sh.getDataRange().getValues();
    const headers = data[0];
    const vidIdx = headers.indexOf('variantId');

    /* 既存行を探す */
    let foundRow = -1;
    for (let i = 1; i < data.length; i++) {
      if (data[i][vidIdx] === body.variantId) { foundRow = i + 1; break; }
    }

    /* 全フィールドを配列化 (PRODUCTS_HEADERS の順序) */
    const row = headers.map(h => {
      const v = body[h];
      if (v === undefined || v === null) return '';
      /* 数値カラムは Number 化 */
      if (h === 'price' || h === 'weight' || h === 'stock') return Number(v) || 0;
      /* boolean カラムは TRUE/FALSE 文字列 */
      if (h === 'isOrganic' || h === 'comingSoon' || h === 'published') {
        return (v === true || v === 'TRUE' || v === 'true') ? 'TRUE' : 'FALSE';
      }
      /* components など配列/オブジェクトは JSON 文字列で保存
         (String() だと "[object Object]" になり BOM が壊れる) */
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    });

    if (foundRow > 0) {
      sh.getRange(foundRow, 1, 1, row.length).setValues([row]);
      return jsonResponse({ ok:true, action: 'updated', row: foundRow });
    } else {
      sh.appendRow(row);
      return jsonResponse({ ok:true, action: 'created' });
    }
  } finally {
    lock.releaseLock();
  }
}

/* POST staff_product_delete { variantId } */
function staffProductDelete(body) {
  if (!body.variantId) throw new Error('variantId required');
  const sh = productsSheet();
  const data = sh.getDataRange().getValues();
  const vidIdx = data[0].indexOf('variantId');
  for (let i = data.length - 1; i >= 1; i--) {
    if (data[i][vidIdx] === body.variantId) {
      sh.deleteRow(i + 1);
      return jsonResponse({ ok:true, deleted_row: i + 1 });
    }
  }
  return jsonResponse({ ok:false, error: 'variantId not found' });
}

/* ============================================================
   GIFTS シート操作 (Phase 3)
   ============================================================ */
const GIFTS_HEADERS = [
  'giftId','name','badgeText','price','weight','description',
  'stripePriceId','image','servings','noteHtml','published'
];

function giftsSheet() {
  return sheet('gifts', GIFTS_HEADERS);
}

function publicGifts() {
  try {
    const sh = giftsSheet();
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return jsonResponse({ ok:true, gifts: [] });
    const headers = data[0];
    const gifts = data.slice(1).map(row => {
      const g = {}; headers.forEach((h, i) => g[h] = row[i]);
      return g;
    }).filter(g => g.published === true || g.published === 'TRUE' || g.published === 'true');
    return jsonResponse({ ok:true, gifts });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

function staffGiftSave(body) {
  if (!body.giftId) throw new Error('giftId required');
  const sh = giftsSheet();
  const data = sh.getDataRange().getValues();
  const headers = data[0];
  const idIdx = headers.indexOf('giftId');
  let foundRow = -1;
  for (let i = 1; i < data.length; i++) {
    if (data[i][idIdx] === body.giftId) { foundRow = i + 1; break; }
  }
  const row = headers.map(h => {
    const v = body[h];
    if (v === undefined || v === null) return '';
    if (h === 'price' || h === 'weight') return Number(v) || 0;
    if (h === 'published') return (v === true || v === 'TRUE' || v === 'true') ? 'TRUE' : 'FALSE';
    return String(v);
  });
  if (foundRow > 0) {
    sh.getRange(foundRow, 1, 1, row.length).setValues([row]);
    return jsonResponse({ ok:true, action: 'updated' });
  } else {
    sh.appendRow(row);
    return jsonResponse({ ok:true, action: 'created' });
  }
}

function staffGiftDelete(body) {
  if (!body.giftId) throw new Error('giftId required');
  const sh = giftsSheet();
  const data = sh.getDataRange().getValues();
  const idIdx = data[0].indexOf('giftId');
  for (let i = data.length - 1; i >= 1; i--) {
    if (data[i][idIdx] === body.giftId) {
      sh.deleteRow(i + 1);
      return jsonResponse({ ok:true });
    }
  }
  return jsonResponse({ ok:false, error: 'giftId not found' });
}

/* ============================================================
   SUBSCRIPTIONS シート操作 (Phase 4)
   ============================================================ */
const SUBS_HEADERS = [
  'planId','name','target','spec','oldPrice','firstMonthPrice','savings',
  'stripePriceId','items','featured','badgeLabel','vipPerk','image','published'
];

function subscriptionPlansSheet() {
  return sheet('subscription_plans', SUBS_HEADERS);
}

function publicSubscriptionPlans() {
  try {
    const sh = subscriptionPlansSheet();
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return jsonResponse({ ok:true, plans: [] });
    const headers = data[0];
    const plans = data.slice(1).map(row => {
      const p = {}; headers.forEach((h, i) => p[h] = row[i]);
      return p;
    }).filter(p => p.published === true || p.published === 'TRUE' || p.published === 'true');
    return jsonResponse({ ok:true, plans });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

function staffSubscriptionSave(body) {
  if (!body.planId) throw new Error('planId required');
  const sh = subscriptionPlansSheet();
  const data = sh.getDataRange().getValues();
  const headers = data[0];
  const idIdx = headers.indexOf('planId');
  let foundRow = -1;
  for (let i = 1; i < data.length; i++) {
    if (data[i][idIdx] === body.planId) { foundRow = i + 1; break; }
  }
  const row = headers.map(h => {
    const v = body[h];
    if (v === undefined || v === null) return '';
    if (h === 'oldPrice' || h === 'firstMonthPrice' || h === 'savings') return Number(v) || 0;
    if (h === 'featured' || h === 'published') return (v === true || v === 'TRUE' || v === 'true') ? 'TRUE' : 'FALSE';
    return String(v);
  });
  if (foundRow > 0) {
    sh.getRange(foundRow, 1, 1, row.length).setValues([row]);
    return jsonResponse({ ok:true, action: 'updated' });
  } else {
    sh.appendRow(row);
    return jsonResponse({ ok:true, action: 'created' });
  }
}

function staffSubscriptionDelete(body) {
  if (!body.planId) throw new Error('planId required');
  const sh = subscriptionPlansSheet();
  const data = sh.getDataRange().getValues();
  const idIdx = data[0].indexOf('planId');
  for (let i = data.length - 1; i >= 1; i--) {
    if (data[i][idIdx] === body.planId) {
      sh.deleteRow(i + 1);
      return jsonResponse({ ok:true });
    }
  }
  return jsonResponse({ ok:false, error: 'planId not found' });
}

/* GET staff_orders */
function staffOrders() {
  try {
    const sh = sheet('orders');
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return jsonResponse({ ok:true, orders: [] });
    const headers = data[0];
    const orders = data.slice(1).map(row => {
      const o = {}; headers.forEach((h, i) => o[h] = row[i]);
      return o;
    }).reverse().slice(0, 200);
    /* 🐔 chicken_perk 列は アンケートGAS(eda-survey-gas / Perk.gs)が書く。
       staffOrders は orders の全列をそのまま返すので、ここでは何もしない。 */

    /* 🎂 誕生日プレゼント（赤身ステーキ＋お手紙）の同梱判定。判定はここ1箇所だけ。
       ルール (2026-09-07 田崎さん確定):
         ・単品のお客様   … ご自身の誕生日“月”にご注文があった分に同梱する
         ・定期便のお客様 … 誕生日“月”のお届けに必ず同梱する（ご注文の有無を問わない）
       定期便は毎月お届けがあるので、「注文した月＝誕生日の月」という同じ式で
       自動的に誕生日月の回だけが当たる。だから条件分岐は要らない。
       お客様は customers の birthday(MM-DD) を line_uid → email の順で引く
       （line_uid のほうが確実。[[顧客の二重登録]] と同じ優先順）。 */
    var bdIndex = birthdayIndex_();
    /* 🔁 「この“方”が定期便のお客様か」。そのご注文が定期便かどうか(mode)とは別物で、
       定期便の方が単品で買ってくださったご注文にも立つ。梱包時に取り違えないため。 */
    var subIndex = subscriberIndex_();
    /* 🎂 誕生日プレゼントは お一人 その月に1回だけ（早い方で渡す）。
       先に発送した注文が「誕生日特典_付与ログ」に入るので、それを引いて
       2件目以降には「今月はお渡し済み」と出せるようにする。 */
    var grantIndex = birthdayGrantIndex_();
    /* 🎂 「お誕生月は過ぎたが次のご注文で渡す」手動の名簿（gas/BirthdayGiftManual.gs）。
       誕生日の月に当たらない方でも、ここに載っていれば次のご注文が対象になる。 */
    var manualIndex = birthdayManualIndex_();
    orders.forEach(function (o) {
      var b = bdIndex.byUid[String(o.line_uid || '').trim()] ||
              bdIndex.byEmail[custEmailKey_(o.customer_email)] || '';
      o.birthday = b;
      var mo = orderMonth_(o.placed_at);
      o.birthday_match = !!(b && mo && mo === b.slice(0, 2));
      /* 手動の名簿に載っている方は、誕生日の月でなくても対象にする（発送画面の出し方は同じ） */
      o.birthday_manual = !o.birthday_match &&
        birthdayManualPending_(manualIndex, o.customer_email, o.line_uid);
      if (o.birthday_manual) o.birthday_match = true;
      if (o.birthday_match) {
        var gk = bggPersonKey_(o.customer_email, o.line_uid) + '|' + bggYearMonth_(o.placed_at);
        var by = grantIndex[gk] || '';
        /* 自分自身の発送で付いた記録は「渡し済み（この注文で）」。別の注文なら二重同梱の警告になる */
        o.birthday_given_by = by;
        o.birthday_given_here = !!(by && String(by) === String(o.order_number));
      }
      o.is_subscriber = isSubscriber_(subIndex, {
        email: custEmailKey_(o.customer_email),
        uid:   String(o.line_uid || '').trim(),
        name:  String(o.customer_name || '').trim()
      });
    });

    return jsonResponse({ ok:true, orders });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

/* POST staff_ship { order_number, tracking_number } */
function staffShip(body) {
  if (!body.order_number) throw new Error('order_number required');
  const sh = sheet('orders');
  const data = sh.getDataRange().getValues();
  const headers = data[0];
  const onIdx = headers.indexOf('order_number');
  const stIdx = headers.indexOf('payment_status');
  const pmIdx = headers.indexOf('payment_method');
  for (let i = 1; i < data.length; i++) {
    if (data[i][onIdx] === body.order_number) {
      // ★ 銀行振込ガード: 入金確認前（awaiting_payment）の振込注文は発送（伝票発行）不可。
      const _curStatus = stIdx >= 0 ? String(data[i][stIdx] || '').toLowerCase() : '';
      const _payMethod = pmIdx >= 0 ? String(data[i][pmIdx] || '').toLowerCase() : '';
      if (_payMethod === 'bank' && _curStatus === 'awaiting_payment') {
        return jsonResponse({ ok:false, error: '未入金のため発送できません。先に「入金確認」を行ってください。' });
      }
      // tracking_number 列を追加 (なければ)
      let tnIdx = headers.indexOf('tracking_number');
      // 冪等化: 既に発送済み(status=shipped/delivered) or 伝票番号が既存なら「再発送」とみなし、
      //         LINE/メール通知を再送しない（二重通知防止）。記録(伝票/STS)の更新自体は許可。
      const _existingTracking = tnIdx >= 0 ? String(data[i][tnIdx] || '').trim() : '';
      const _alreadyShipped = (_curStatus === 'shipped' || _curStatus === 'delivered') || !!_existingTracking;
      if (tnIdx === -1) {
        sh.getRange(1, headers.length + 1).setValue('tracking_number');
        tnIdx = headers.length;
      }
      const tracking = String(body.tracking_number || '').trim();
      sh.getRange(i + 1, tnIdx + 1).setValue(tracking);
      if (stIdx >= 0) sh.getRange(i + 1, stIdx + 1).setValue('shipped');

      /* 🎂 誕生日プレゼント（赤身ステーキ）は お一人 その月に1回だけ。
         「早い方で渡す」（2026-09-07 田崎さん決定）＝ 先に発送した箱に入れる。
         だから記録の起点は発送。ここで1行残すと、同じ月の次のご注文の発送画面には
         「今月はお渡し済み」と出て、二重に入らない。
         ⚠️ 記録に失敗しても発送そのものは止めない。 */
      try {
        var _bdRow = data[i];
        var _bdGet = function (n) { var k = headers.indexOf(n); return k >= 0 ? _bdRow[k] : ''; };
        recordBirthdayGiftIfDue_({
          order_number: body.order_number,
          email: _bdGet('customer_email'),
          line_uid: _bdGet('line_uid'),
          name: _bdGet('customer_name'),
          placed_at: _bdGet('placed_at')
        });
      } catch (e) { log('birthday_gift_record_error', { order: body.order_number, error: e.message }); }
      // お届け予定日も orders に保存（マイページ「次回お届け予定」に反映。従来は通知のみで未保存＝日程調整中バグ）。
      if (body.delivery_date) {
        var _hdrNow = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
        var _ddIdx = _hdrNow.indexOf('delivery_date');
        if (_ddIdx === -1) { _ddIdx = _hdrNow.length; sh.getRange(1, _ddIdx + 1).setValue('delivery_date'); }
        var _ddCell = sh.getRange(i + 1, _ddIdx + 1); _ddCell.setNumberFormat('@'); _ddCell.setValue(String(body.delivery_date).slice(0, 10));
      }

      // ★ 発送通知 (②配送確定): 発送伝票確定が起点。初回発送時のみ送る（_alreadyShipped は再送しない）。
      //   LINE 連携済み (line_uid あり。無ければ email 逆引き) → LINE で配送番号/お届け予定。
      //   未連携、または LINE 失敗 → メール。通知失敗で発送記録自体は失敗させない。
      //   🔕 body.notify === false なら通知せず記録のみ（担当が手動連絡する場合用・既定は通知あり）。
      const _doNotify = body.notify !== false;
      if (!_alreadyShipped && _doNotify) {
        try {
          const row = data[i];
          const get = (n) => { const k = headers.indexOf(n); return k >= 0 ? row[k] : ''; };
          const custName  = String(get('customer_name') || '');
          const custEmail = String(get('customer_email') || '');
          const deliveryDate = String(body.delivery_date || body.eta || '').trim();
          let shipLineUid = String(get('line_uid') || '').trim();
          if (!shipLineUid) shipLineUid = lineUidForEmail(custEmail);
          let notified = false;
          if (shipLineUid) {
            notified = sendLinePush(shipLineUid, [buildShipNotifyMessage(custName, body.order_number, tracking, deliveryDate)]);
          }
          if (!notified && custEmail) {
            sendShippingEmail(custEmail, custName, body.order_number, tracking, deliveryDate);
          }
          log('ship_notified', { order: body.order_number, via: shipLineUid ? (notified ? 'line' : 'email_fallback') : 'email', tracking: tracking });
        } catch (e) {
          log('ship_notify_error', { order: body.order_number, error: e.message });
        }
      } else if (!_doNotify) {
        log('ship_notify_suppressed', { order: body.order_number, tracking: tracking });
      }

      return jsonResponse({ ok:true, already: _alreadyShipped, notified: (!_alreadyShipped && _doNotify) });
    }
  }
  return jsonResponse({ ok:false, error: 'order not found' });
}

/* POST staff_confirm_payment { order_number }
   ------------------------------------------------------------
   銀行振込の「入金確認（アナログ）」。awaiting_payment → paid に更新し、
   在庫を減算（card 決済の finalizeOrder と同じく入金確定時に減算）、顧客マスタを upsert。
   これにより staffShip の銀行ガードが外れ、伝票発行（発送）へ進めるようになる。
   🔴 2026-09-01 田崎さん決定: 振込注文は「入金が確認できてから」発送予定日をお知らせする
   （未入金のうちに予定日を言うと、入金が遅れたときに嘘になるため）。ここで1通だけ送る
   （LINE連携済み→LINE / 未連携→メール）。発送時の追跡番号通知は従来どおり別で飛ぶ。
   入金確認日は paid_at 列に記録し、最短注文の起点日（paid_at+3日着）に使う。 */
function staffConfirmPayment(body) {
  if (!body.order_number) throw new Error('order_number required');
  const sh = sheet('orders');
  const data = sh.getDataRange().getValues();
  const headers = data[0];
  const onIdx = headers.indexOf('order_number');
  const stIdx = headers.indexOf('payment_status');
  const pmIdx = headers.indexOf('payment_method');
  const itemsIdx = headers.indexOf('items_json');
  const mailIdx = headers.indexOf('customer_email');
  const nameIdx = headers.indexOf('customer_name');
  const phoneIdx = headers.indexOf('customer_phone');
  const totalIdx = headers.indexOf('total');
  const uidIdx = headers.indexOf('line_uid');
  const lnameIdx = headers.indexOf('line_name');
  for (let i = 1; i < data.length; i++) {
    if (data[i][onIdx] === body.order_number) {
      const curStatus = stIdx >= 0 ? String(data[i][stIdx] || '').toLowerCase() : '';
      if (curStatus === 'shipped' || curStatus === 'delivered') {
        return jsonResponse({ ok:false, error: 'すでに発送済みです。' });
      }
      if (curStatus === 'paid') {
        return jsonResponse({ ok:true, already: true }); // 冪等
      }
      if (stIdx >= 0) sh.getRange(i + 1, stIdx + 1).setValue('paid');

      // 入金確認日を paid_at に記録（列が無ければ row1 に追加）。最短注文の発送予定日の起点になる。
      var paidAt = new Date();
      try {
        var _hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
        var _pIdx = _hdr.indexOf('paid_at');
        if (_pIdx === -1) { sh.getRange(1, _hdr.length + 1).setValue('paid_at'); _pIdx = _hdr.length; }
        sh.getRange(i + 1, _pIdx + 1).setValue(paidAt);
      } catch (e) { log('paid_at_write_error', { order: body.order_number, error: e.message }); }

      /* 🧾 請求リンク経由の注文なら、控えの行も「入金済み」に変える */
      try {
        var _ref = invoiceRefFromOrderRow_(headers, data[i]);
        markInvoiceLink_(_ref.rid, _ref.no, '入金済み（振込）', body.order_number);
      } catch (e) { log('mark_invoice_link_confirm_error', { order: body.order_number, error: e.message }); }

      // 在庫減算（card と同様、入金確定時に減算）。失敗してもステータス更新は維持。
      try {
        decrementStockAfterOrder({}, { items_json: itemsIdx >= 0 ? String(data[i][itemsIdx] || '[]') : '[]' });
      } catch (e) { log('bank_stock_decrement_error', { order: body.order_number, error: e.message }); }

      // 顧客マスタ upsert（入金確定したので売上・回数を計上）
      try {
        upsertCustomer({
          email: mailIdx >= 0 ? data[i][mailIdx] : '',
          name: nameIdx >= 0 ? data[i][nameIdx] : '',
          phone: phoneIdx >= 0 ? data[i][phoneIdx] : '',
          line_uid: uidIdx >= 0 ? (data[i][uidIdx] || '') : '',
          line_name: lnameIdx >= 0 ? (data[i][lnameIdx] || '') : '',
          last_order: body.order_number,
          last_order_total: totalIdx >= 0 ? (Number(data[i][totalIdx]) || 0) : 0
        });
      } catch (e) { log('bank_upsert_error', { order: body.order_number, error: e.message }); }

      // 発送予定日のお知らせ（LINE連携済み→LINE / 未連携 or LINE失敗→メール）。
      try {
        var _o = {};
        headers.forEach(function (h, k) { _o[h] = data[i][k]; });
        _o.payment_status = 'paid';
        _o.paid_at = paidAt;
        var _eta = shipEtaLabel_(shipEtaForOrderRow_(_o));
        if (_eta) {
          var _name  = nameIdx  >= 0 ? String(data[i][nameIdx]  || '') : '';
          var _mail  = mailIdx  >= 0 ? String(data[i][mailIdx]  || '') : '';
          var _uid   = (uidIdx  >= 0 ? String(data[i][uidIdx]   || '').trim() : '')
                    || lineUidForEmail(_mail)
                    || lineUidByPhone_(phoneIdx >= 0 ? data[i][phoneIdx] : '');
          var _pushed = false;
          if (_uid) _pushed = sendLinePush(_uid, [buildPaymentConfirmedMessage(_name, body.order_number, _eta)]);
          if (!_pushed && _mail) sendPaymentConfirmedEmail(_mail, _name, body.order_number, _eta);
          log('ship_eta_notified', { order: body.order_number, eta: _eta, via: _pushed ? 'line' : 'email' });
        }
      } catch (e) { log('ship_eta_notify_error', { order: body.order_number, error: e.message }); }

      log('bank_payment_confirmed', { order: body.order_number });
      return jsonResponse({ ok:true });
    }
  }
  return jsonResponse({ ok:false, error: 'order not found' });
}

/* GET b2_csv (ヤマト B2 形式の CSV ダウンロード) */
/* 🟢 ヤマトB2クラウド「外部データ取り込み基本レイアウト」95列フォーマット。
   ヘッダー行は公式テンプレ(newb2web_template1.xls)の説明文をそのまま1行目に出す(B2の取込み開始行=2で読み飛ばされる)。
   CSV出力(b2CsvExport)と発送スプシ(writeShippingSheet)の両方が使う＝ロジック一元化。
   固定値→送り状種類=0発払い / クール区分=1冷凍 / 出荷予定日=当日(JST) / 敬称=様 /
           ご依頼主=江田畜産の実値を明記(19-25列) / 請求先顧客コード=運賃管理番号込みの実値(40列)。
   配達時間帯(7列)はヤマトコード(0812午前/1416/1618/1820/1921)のみ。1宛先=1ラベル。未発送の実注文のみ(発送済/社内テスト除外)。
   品名は 品名１=「肉」固定 / 品名２=代表商品名+「 他N点」(25全角制限に収めるため。定期便は品名２=ボックス名)。 */
const B2_HEADER = ["お客様管理番号\n半角英数字50文字", "送り状種類\n半角数字1文字\n 0 : 発払い\n 2 : コレクト\n 3 : クロネコゆうメール\n 4 : タイム\n 5 : 着払い\n 6 : 発払い（複数口）\n 7 : クロネコゆうパケット\n 8 : 宅急便コンパクト\n 9 : 宅急便コンパクトコレクト\n A : ネコポス\n\n(※宅急便_必須項目)\n(※クロネコゆうメール_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "クール区分\n半角数字1文字\n0または空白 : 通常\n 1 : クール冷凍\n 2 : クール冷蔵\n\n※「0:発払い」、「2:コレクト」、「5:着払い」のみ、ご利用頂けます。上記以外の送り状の場合、空白扱いで取り込みます。", "伝票番号\n半角数字12文字\n\n※B2クラウドにて付与", "出荷予定日\n半角10文字\n｢YYYY/MM/DD｣で入力してください。\n\n(※宅急便_必須項目)\n(※クロネコゆうメール_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "お届け予定日\n半角10文字\n｢YYYY/MM/DD｣で入力してください。\n\n※入力なしの場合、印字されません。\n※「最短日」と入力可", "配達時間帯\n半角4文字\n発払・コレクト・着払・宅急便コンパクト・宅急便コンパクトコレクト・発払（複数口）　の場合\n 空白 : 指定なし\n 0812 : 午前中\n 1416 : 14～16時\n 1618 : 16～18時\n 1820 : 18～20時\n 1921 : 19～21時\n\nタイム\n 0010 : 午前10時まで\n 0017 : 午後5時まで", "お届け先コード\n半角英数字20文字", "お届け先電話番号\n半角数字15文字ハイフン含む\n\n(※宅急便_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "お届け先電話番号枝番\n半角数字2文字", "お届け先郵便番号\n半角数字8文字\nハイフンなし7文字も可\n\n(※宅急便_必須項目)\n(※クロネコゆうメール_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "お届け先住所\n全角/半角\n都道府県（４文字）\n市区郡町村（１２文字）\n町・番地（１６文字）\n\n(※宅急便_必須項目)\n(※クロネコゆうメール_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "お届け先アパートマンション名\n全角/半角 \n16文字/32文字 ", "お届け先会社・部門１\n全角/半角\n25文字/50文字 ", "お届け先会社・部門２\n全角/半角 \n25文字/50文字 ", "お届け先名\n全角/半角\n16文字/32文字 \n\n(※宅急便_必須項目)\n(※クロネコゆうメール_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "お届け先名(ｶﾅ)\n半角カタカナ 50文字 ", "敬称\n全角/半角 2文字/4文字\nクロネコゆうメールの場合に指定可能\n【入力例】\n様・御中・殿・行・係・宛・先生・なし", "ご依頼主コード\n半角英数字 20文字 ", "ご依頼主電話番号\n半角数字15文字ハイフン含む\n\n(※宅急便_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "ご依頼主電話番号枝番\n半角数字 2文字 ", "ご依頼主郵便番号\n半角数字8文字\nハイフンなし半角7文字も可 \n\n(※宅急便_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "ご依頼主住所\n全角/半角32文字/64文字\n都道府県（４文字）\n市区郡町村（１２文字）\n町・番地（１６文字）\n\n(※宅急便_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "ご依頼主アパートマンション\n全角/半角 16文字/32文字 ", "ご依頼主名\n全角/半角 16文字/32文字 \n\n(※宅急便_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "ご依頼主名(ｶﾅ)\n半角カタカナ 50文字", "品名コード１\n半角英数字 30文字 ", "品名１\n全角/半角 25文字/50文字 \n\n(※宅急便_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "品名コード２\n半角英数字 30文字", "品名２\n全角/半角 25文字/50文字 ", "荷扱い１\n全角/半角 10文字/20文字 ", "荷扱い２\n全角/半角 10文字/20文字 ", "記事\n全角/半角 22文字/44文字 ", "ｺﾚｸﾄ代金引換額（税込)\n半角数字 7文字\n\n※コレクトの場合は必須\n300,000円以下　1円以上\n※但し、宅急便コンパクトコレクトの場合は\n30,000円以下　　1円以上", "内消費税額等\n半角数字 7文字\n\n※コレクトの場合は必須 \n※コレクト代金引換額（税込)以下", "止置き\n半角数字 1文字\n0 : 利用しない\n1 : 利用する ", "営業所コード\n半角数字 6文字\n\n※止置きを利用する場合は必須 ", "発行枚数\n半角数字 2文字\n\n※発払い、タイム、着払い、クロネコゆうパケット、発払い（複数口）、ネコポスのみ指定可能", "個数口表示フラグ\n半角数字 1文字\n1 : 印字する\n2 : 印字しない \n3 : 枠と口数を印字する\n\n※宅急便コンパクト、宅急便コンパクトコレクトは対象外\n※複数口の場合、本項目の指定に関係なく、3 : 枠と口数を印字する扱いとする", "請求先顧客コード\n半角数字10～12文字\n\n(※宅急便_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "請求先分類コード\n空白または半角数字3文字\n", "運賃管理番号\n半角数字2文字\n\n(※宅急便_必須項目)\n(※クロネコゆうパケット_必須項目)\n(※ネコポス_必須項目)", "クロネコwebコレクトデータ登録\n半角数字 1文字\n0 : 無し\n1 : 有り ", "クロネコwebコレクト加盟店番号\n半角英数字 9文字 \n\n※クロネコwebコレクトデータ有りの場合は必須 ", "クロネコwebコレクト申込受付番号１\n半角英数字 23文字\n\n※クロネコwebコレクトデータ有りの場合は必須 ", "クロネコwebコレクト申込受付番号２\n半角英数字 23文字\n\n※発払い（複数口）の場合は、設定不可", "クロネコwebコレクト申込受付番号３\n半角英数字 23文字\n\n※発払い（複数口）の場合は、設定不可", "お届け予定ｅメール利用区分\n半角数字 1文字\n0 : 利用しない\n1 : 利用する ", "お届け予定ｅメールe-mailアドレス\n半角英数字＆記号 60文字\n\n※お届け予定eメールを利用する場合は必須 ", "入力機種\n半角数字 1文字\n1 : ＰＣ\n2 : 携帯電話\n\n※お届け予定eメールを利用する場合は必須", "お届け予定ｅメールメッセージ\n全角 74文字\n\n\n※お届け予定eメールを利用する場合は必須", "お届け完了ｅメール利用区分\n半角数字 1文字\n0 : 利用しない\n1 : 利用する ", "お届け完了ｅメールe-mailアドレス\n半角英数字 60文字\n\n※お届け完了eメールを利用する場合は必須 ", "お届け完了ｅメールメッセージ\n全角 159文字 \n\n※お届け完了eメールを利用する場合は必須 ", "クロネコ収納代行利用区分\n半角数字１文字\n0 : 利用しない\n1 : 利用する ", "予備\n半角数字１文字", "収納代行請求金額(税込)\n半角数字７文字", "収納代行内消費税額等\n半角数字７文字", "収納代行請求先郵便番号\n半角数字＆ハイフン8文字\nハイフンなし半角7文字も可 ", "収納代行請求先住所\n全角/半角　32文字/64文字\n都道府県（４文字）\n市区郡町村（１２文字）\n町・番地（１６文字）\"", "収納代行請求先住所（アパートマンション名）\n全角/半角　16文字/32文字", "収納代行請求先会社・部門名１\n全角/半角　25文字/50文字", "収納代行請求先会社・部門名２\n全角/半角　25文字/50文字", "収納代行請求先名(漢字)\n全角/半角　16文字/32文字", "収納代行請求先名(カナ)\n半角カタカナ50文字", "収納代行問合せ先名(漢字)\n全角/半角　16文字/32文字", "収納代行問合せ先郵便番号\n半角数字＆ハイフン8文字\nハイフンなし半角7文字も可 ", "収納代行問合せ先住所\n全角/半角　32文字/64文字\n都道府県（４文字）\n市区郡町村（１２文字）\n町・番地（１６文字）", "収納代行問合せ先住所（アパートマンション名）\n全角/半角　16文字/32文字", "収納代行問合せ先電話番号\n半角数字＆ハイフン15文字", "収納代行管理番号\n半角英数字20文字", "収納代行品名\n全角/半角　25文字/50文字", "収納代行備考\n全角/半角　14文字/28文字", "複数口くくりキー\n半角英数字20文字\n\n※「出荷予定個数」が2以上で「個数口枠の印字」で 「3 : 枠と口数を印字する」を選択し、且つ「複数口くくりキー」が空白の場合は、送り状発行時に「B2」という文言を自動補完する。\n※送り状種類6：発払い（複数口）を選択時、お届け日時とお届け先が同じ荷物に対し、同一の複数口くくりキーを設定してください。1度のデータ取込で、異なるお届け日時・お届け先に対して同一の複数口くくりキーは使用できません。なお、発払い（複数口）に限り、データ取込後に複数口くくりキーは親伝票番号（数字12桁）に置き換わります。", "検索キータイトル1\n全角/半角 \n10文字/20文字 ", "検索キー1\n半角英数字\n20文字", "検索キータイトル2\n全角/半角 \n10文字/20文字 ", "検索キー2\n半角英数字\n20文字", "検索キータイトル3\n全角/半角 \n10文字/20文字 ", "検索キー3\n半角英数字\n20文字", "検索キータイトル4\n全角/半角 \n10文字/20文字 ", "検索キー4\n半角英数字\n20文字", "検索キータイトル5\n\n※入力時は不要。出力時に自動反映。\n※「ユーザーID」という文言を送り状発行時に固定で自動補完する。", "検索キー5\n\n※入力時は不要。出力時に自動反映。\n※送り状発行時のユーザーIDを固定で自動補完する。", "予備", "予備", "投函予定メール利用区分\n半角数字\n1文字\n0 : 利用しない\n1 : 利用する PC宛て\n2 : 利用する モバイル宛て", "投函予定メールe-mailアドレス\n半角英数字＆記号\n60文字", "投函予定メールメッセージ\n全角/半角\n74文字/148文字\n\n※半角カタカナ及び半角スペースは使えません。", "投函完了メール（お届け先宛）利用区分\n半角数字\n1文字\n0 : 利用しない\n1 : 利用する PC宛て\n2 : 利用する モバイル宛て", "投函完了メール（お届け先宛）e-mailアドレス\n半角英数字＆記号\n60文字", "投函完了メール（お届け先宛）メールメッセージ\n全角/半角\n159文字/318文字\n\n※半角カタカナ及び半角スペースは使えません。", "投函完了メール（ご依頼主宛）利用区分\n半角数字\n1文字\n0 : 利用しない\n1 : 利用する PC宛て\n2 : 利用する モバイル宛て", "投函完了メール（ご依頼主宛）e-mailアドレス\n半角英数字＆記号\n60文字", "投函完了メール（ご依頼主宛）メールメッセージ\n全角/半角\n159文字/318文字\n\n※半角カタカナ及び半角スペースは使えません。"];
/* 発送スプシ用の短いヘッダー(テンプレ説明文の1行目だけ)。列数・並びはB2_HEADERと完全同一。 */
const B2_HEADER_SHORT = B2_HEADER.map(function (h) { return String(h).split('\n')[0].trim(); });
/* 請求先顧客コード(お客様コード+運賃管理番号)。全角/NBSP空白まで含めて実物を丸ごと継承すること。 */
const B2_BILLING_CODE = '080579307081-\u00a0\u00a0\u00a0 01';

function b2Rows_(opts) {
  const sh = sheet('orders');
  const data = sh.getDataRange().getValues();
  if (data.length < 2) return { header: B2_HEADER, rows: [], excluded: 0 };
  const headers = data[0];
  const get = (row, name) => row[headers.indexOf(name)] || '';
  // 列ズレ防止: 各項目のカンマ/改行を除去（ヤマトB2は素のCSV取込＝引用符でなく除去で安全。スプシ→CSV書出時も同基準）。
  const clean = (v) => String(v == null ? '' : v).replace(/,/g, ' ').replace(/[\r\n]+/g, ' ');
  // 配達時間帯はヤマト公式コードのみ許可。EC checkout は既にコード値(0812等)で保存。不正値は空＝指定なし。
  const timeCode = (v) => {
    const t = String(v || '').trim();
    if (/^(0812|1416|1618|1820|1921)$/.test(t)) return t;            // 既にヤマトコード
    if (t.indexOf('午前') >= 0) return '0812';                       // 午前中（〜12:00）
    if (t.indexOf('14') >= 0 && t.indexOf('16') >= 0) return '1416'; // 14:00 - 16:00
    if (t.indexOf('16') >= 0 && t.indexOf('18') >= 0) return '1618'; // 16:00 - 18:00
    if (t.indexOf('18') >= 0 && t.indexOf('20') >= 0) return '1820'; // 18:00 - 20:00（推奨）
    if (t.indexOf('19') >= 0 && t.indexOf('21') >= 0) return '1921'; // 19:00 - 21:00
    return '';
  };
  const today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd'); // 出荷予定日=実行当日(JST)
  // 🔴 opts.dueOnly=true で「今日出す分だけ」に絞る。判定は発送リマインド(alertUnshippedOrders)と同じ逆算式。
  const dueOnly = !!(opts && opts.dueOnly);
  // 🔴 kind: 'single'=単品のみ / 'sub'=定期便のみ / 未指定=全部。STAFF画面の2タブがそれぞれ指定して呼ぶ。
  const kind = (opts && opts.kind) || '';
  const todayNum = _jstDayNum(new Date());
  // 🔴 定期便は前払い制: 毎月20日に引き落とし → 翌月1日着で発送。
  //    よって「次回発送する分」= 直近の20日以降に課金された未発送の定期便。お届け予定日は一律「翌月1日」。
  const _jstNow = new Date(Date.now() + 9 * 3600000);
  let _billY = _jstNow.getUTCFullYear(), _billM = _jstNow.getUTCMonth();          // 直近の締め(20日)の年月
  if (_jstNow.getUTCDate() < 20) { _billM -= 1; if (_billM < 0) { _billM = 11; _billY -= 1; } }
  const _pad2 = (n) => (n < 10 ? '0' + n : '' + n);
  const SUB_CUTOFF = _ymdDayNum(_billY + '-' + _pad2(_billM + 1) + '-20');        // この日以降の課金分が次回発送対象
  let _arrY = _billY, _arrM = _billM + 1;                                          // 着日=翌月1日
  if (_arrM > 11) { _arrM = 0; _arrY += 1; }
  const SUB_ARRIVE = _arrY + '/' + _pad2(_arrM + 1) + '/01';
  const rows = [];
  let excluded = 0;
  data.slice(1).forEach(row => {
    const ps = String(get(row, 'payment_status') || '').toLowerCase();
    if (ps === 'awaiting_payment') return;                                   // 🏦 未入金(銀行振込)は対象外
    if (ps === 'shipped' || ps === 'delivered' || get(row, 'tracking_number')) { excluded++; return; } // 🚚 発送済みは対象外
    if (String(get(row, 'customer_email') || '').toLowerCase().indexOf('@eda-livestock.com') >= 0) { excluded++; return; } // 🧪 社内テスト除外
    const name = get(row, 'customer_name');
    const orderNo = get(row, 'order_number');
    const orderDDate = String(get(row, 'delivery_date') || '').slice(0, 10).replace(/-/g, '/');  // ISO→YYYY/MM/DD (注文共通=フォールバック)
    const orderWishNum = _ymdDayNum(get(row, 'delivery_date'));                                   // 注文共通の希望着日(日番号)
    const placedNum = get(row, 'placed_at') ? _jstDayNum(new Date(get(row, 'placed_at'))) : null; // 注文日(日番号)
    const orderTCode = timeCode(get(row, 'delivery_time'));
    // 1宛先=1送り状(1ラベル)。複数個口は発行枚数/複数口で別管理(現状1箱運用)。お届け予定日(dd)/時間帯(tc)は宛先ごと。
    const pushRow = (tel, zip, addr, nm, hinmei, dd, tc) => {
      const r = new Array(95).fill('');
      r[0]  = clean(orderNo);  // 1 お客様管理番号
      r[1]  = '0';             // 2 送り状種類=発払い
      r[2]  = '1';             // 3 クール区分=クール冷凍(全商品冷凍・冷蔵追加時はproducts.temp連動に要変更)
      r[4]  = today;           // 5 出荷予定日=当日(JST)
      r[5]  = dd || '';        // 6 お届け予定日(宛先ごと)
      r[6]  = tc || '';        // 7 配達時間帯(コード・宛先ごと)
      r[8]  = clean(tel);      // 9 お届け先電話番号
      r[10] = clean(zip);      // 11 お届け先郵便番号
      r[11] = clean(addr);     // 12 お届け先住所
      r[15] = clean(nm);       // 16 お届け先名
      r[17] = '様';            // 18 敬称
      r[19] = '9047241063';                  // 20 ご依頼主電話番号
      r[21] = '889-4412';                    // 22 ご依頼主郵便番号
      r[22] = '宮崎県西諸県郡高原町西麓840';  // 23 ご依頼主住所
      r[24] = '江田畜産株式会社';            // 25 ご依頼主名
      r[27] = '肉';            // 28 品名１(固定)
      r[29] = clean(hinmei);   // 30 品名２(代表商品名+他N点)
      r[39] = B2_BILLING_CODE; // 40 請求先顧客コード(運賃管理番号込み)
      rows.push(r);
    };
    // 🔴 定期便は items が空でも初回/毎月のボックスを必ず出荷する（2026-06-11 松本様の初回ボックスが
    //   発送リスト/B2 から漏れた対策）。品名は「定期便ボックス（プラン）」を合成する。
    const isSub = String(get(row, 'mode') || '').indexOf('subscription') === 0;
    if (kind === 'single' && isSub) return;   // 単品タブ: 定期便は出さない
    if (kind === 'sub' && !isSub) return;     // 定期便タブ: 単品は出さない
    let subPlan = '';
    if (isSub) { try { subPlan = JSON.parse(get(row, 'metadata_json') || '{}').plan || ''; } catch (e) {} }
    /* 定期便に「今月だけ追加」がある回は品名に「他N点」を足す＝同梱を落とさない。 */
    let subExtra = '';
    if (isSub) { try { var _si = JSON.parse(get(row, 'items_json') || '[]'); if (_si.length) subExtra = ' 他' + _si.length + '点'; } catch (e) {} }
    const dest = get(row, 'destinations_json');
    try {
      const d = JSON.parse(dest);
      d.forEach(addr => {
        // 商品が割り当てられていない宛先(ギフトのご依頼主=差出人など)は配送ラベルを作らない。
        // ただし定期便は items 空が正常形＝ボックスとして出荷対象に含める。
        const its = Array.isArray(addr.items) ? addr.items : [];
        if (its.length === 0 && !isSub) return;
        // 🔴 定期便タブ: 直近の20日引き落とし分だけ＝次回発送する方々。前回までの回は出さない。
        if (kind === 'sub' && (placedNum == null || !isFinite(placedNum) || placedNum < SUB_CUTOFF)) return;
        // 🔴 今日出す分だけ: 着日T − 輸送日数(西1/東2) − 余裕(希望日1/最短0) = 発送期限。今日より先の宛先は出さない。
        //    期限を過ぎたもの(まだ未発送)は今日出すべきなので残す＝リストから消えて出し忘れるのを防ぐ。
        if (dueOnly) {
          const _wish = _ymdDayNum((addr.delivery || {}).date) || orderWishNum;
          const _T = _wish || (placedNum != null ? placedNum + 3 : null);
          if (!isFinite(_T)) return;                                                               // 着日を確定できない(日付が壊れている行)
          const _transit = WEST_NEXTDAY_PREFS.indexOf(String(addr.pref || '').trim()) >= 0 ? 1 : 2; // 空欄/不明は東(長い方で安全)
          if (_T - _transit - (_wish ? 1 : 0) > todayNum) return;                                   // まだ先＝今日は出さない
        }
        // 品名２は25全角文字制限。商品を全部つなぐと超えて取込エラーになるため代表1点+「他N点」に圧縮。
        const hinmei = its.length
          ? ((its[0].title || '') + (its.length > 1 ? (' 他' + (its.length - 1) + '点') : ''))
          : ('定期便ボックス' + (subPlan ? '（' + subPlan + '）' : '') + subExtra);
        // 🔴 お届け先ごとの希望日/時間（destinations[].delivery）を優先。無ければ注文共通(order-level)へフォールバック。
        const _dv = addr.delivery || {};
        const _dd = (kind === 'sub') ? SUB_ARRIVE                                              // 定期便は翌月1日着で固定
                  : (_dv.date ? String(_dv.date).slice(0, 10).replace(/-/g, '/') : orderDDate);
        const _tc = (kind === 'sub') ? '0812'                                                  // 定期便は午前中着で固定
                  : (_dv.time ? timeCode(_dv.time) : orderTCode);
        pushRow(addr.tel || addr.phone || get(row, 'customer_phone') || '', addr.zip || '', (addr.pref || '') + (addr.address || ''), addr.name || name, hinmei, _dd, _tc);
      });
    } catch (e) {
      pushRow('', '', '', name, '', orderDDate, orderTCode);
    }
  });
  return { header: B2_HEADER, rows: rows, excluded: excluded };
}

/* スタッフがB2クラウドへ取り込むCSV(?action=b2_csv)。取込パターン=「基本レイアウト(csv)」・取込み開始行=2。 */
function b2CsvExport(params) {
  try {
    // 単品(既定)=今日出す分だけ / 定期便=未発送の全件(課金され次第すぐ出す運用のため期限で絞らない)
    const kind = (params && params.kind) === 'sub' ? 'sub' : 'single';
    const b = b2Rows_({ kind: kind, dueOnly: kind === 'single' });
    if (b.excluded) log('b2_csv_excluded', { count: b.excluded, note: '発送済み/社内テストを除外' });
    const today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd');
    // B2は全項目ダブルクォート囲み・UTF-8(BOM付き)で取り込む。ヘッダー行に改行/カンマを含むため素のjoinは不可。
    const q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    const csv = [b.header.map(q).join(',')].concat(b.rows.map(function (r) { return r.map(q).join(','); }));
    return ContentService.createTextOutput('\ufeff' + csv.join('\r\n'))
      .setMimeType(ContentService.MimeType.CSV)
      .downloadAsFile('b2-' + (kind === 'sub' ? 'teikibin' : 'single') + '-' + today.replace(/\//g, '-') + '.csv');
  } catch (e) {
    return ContentService.createTextOutput('error: ' + e.message);
  }
}

/* 🟢 専用「EC発送」スプシ(スタッフPC用)へ未発送注文を自動書き出し。30分ごとの時刻トリガー(setupShippingSheet で設置)で実行＝常に最新。
   ※こちらは絞り込みなし＝未発送の全件(作業バックログ)。「今日出す分だけ」はSTAFF画面の配送ラベルCSVボタン(b2CsvExport)。
   書き出し先IDは Script Property SHIPPING_SHEET_ID。「発送リスト」タブ(外部データ取り込み基本レイアウト95列・ファイル→ダウンロード→CSVでB2取込)＋「使い方」タブ。
   注文確定等の重要処理には一切割り込まない(独立トリガー)＝安全。 */
function writeShippingSheet() {
  try {
    const id = PROPS.getProperty('SHIPPING_SHEET_ID');
    if (!id) return 'no_sheet_id';
    const b = b2Rows_();
    const ss = SpreadsheetApp.openById(id);
    // --- 発送リスト(B2取込用・先頭タブ) ---
    const list = ss.getSheetByName('発送リスト') || ss.insertSheet('発送リスト', 0);
    list.clear();
    const all = [B2_HEADER_SHORT].concat(b.rows);   // 画面で読めるよう短いヘッダー(列並びはB2_HEADERと同一)
    list.getRange(1, 1, all.length, B2_HEADER_SHORT.length).setValues(all);
    list.setFrozenRows(1);
    ss.setActiveSheet(list); ss.moveActiveSheet(1);
    // --- 使い方 ---
    const help = ss.getSheetByName('使い方') || ss.insertSheet('使い方');
    help.clear();
    const ts = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm');
    help.getRange(1, 1, 9, 1).setValues([
      ['📦 EC発送リスト（スタッフ用・自動更新）'],
      ['最終更新: ' + ts + ' ／ 未発送 ' + b.rows.length + ' 件（30分ごとに自動更新）'],
      [''],
      ['① 「発送リスト」タブを開く → ファイル → ダウンロード → カンマ区切り形式(.csv)'],
      ['② ヤマトB2クラウド → 外部データから発行 → 取込パターン「基本レイアウト(csv,xls,xlsx)」/ 取込み開始行=2 → 取込み開始'],
      ['③ 「修正必要 0件」を確認 → 印刷内容の確認へ → 発行（ラベル印刷）'],
      ['④ 発送後、STAFFページで該当注文に伝票番号を入力し「発送済として記録」（お客様へ通知が1回送られます）'],
      [''],
      ['※ このリストは「未発送の実注文のみ」。発送処理すると次回更新で自動的に消えます。'],
    ]);
    help.setColumnWidth(1, 760);
    // 余計なタブ(作成時の既定シート等)は削除し、2タブだけにする
    ss.getSheets().forEach(function (s) {
      const n = s.getName();
      if (n !== '発送リスト' && n !== '使い方') ss.deleteSheet(s);
    });
    // 販売実績（売れた注文ベース）も同じ30分ごとのタイミングで作り直す
    try { updateSoldCounts(); } catch (e2) {}
    return 'ok:' + b.rows.length;
  } catch (e) { log('shipping_sheet_error', { error: e.message }); return 'error:' + e.message; }
}

/* 🟢 初回セットアップ(1回だけGASエディタで実行)。専用「EC発送」スプシを作成→ID保存→30分自動更新トリガー設置→初回書き出し。
   返り値=スプシURL。実行後、Tom がそのスプシを開いてスタッフ(田崎/野々)へ共有する。再実行は冪等(既存IDを再利用)。 */
function setupShippingSheet() {
  let id = PROPS.getProperty('SHIPPING_SHEET_ID');
  let ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('★EC発送リスト（スタッフ用・自動更新）');
    PROPS.setProperty('SHIPPING_SHEET_ID', ss.getId());
    try { DriveApp.getFileById(ss.getId()).addEditor('tomoki@eda-livestock.com'); } catch (e) {}
  }
  const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'writeShippingSheet'; });
  if (!has) ScriptApp.newTrigger('writeShippingSheet').timeBased().everyMinutes(30).create();
  writeShippingSheet();
  return ss.getUrl();
}

/* ============================================================
   設定健全性チェック (デプロイ前確認用)
   ============================================================ */
function checkConfig() {
  const required = ['STRIPE_SECRET_KEY','STRIPE_PRICE_MINI','STRIPE_PRICE_PRO','STRIPE_PRICE_VIP'];
  const optional = ['STRIPE_DEMO_COUPON','STAFF_NOTIFICATION_EMAIL','SUCCESS_URL','CANCEL_URL','SPREADSHEET_ID'];
  const result = { required:{}, optional:{}, ok:true };
  required.forEach(k => {
    const v = cfg(k);
    result.required[k] = v ? '✅ 設定済み (' + v.substring(0,10) + '...)' : '❌ 未設定';
    if (!v) result.ok = false;
  });
  optional.forEach(k => {
    const v = cfg(k);
    result.optional[k] = v ? '✅ ' + v.substring(0, 50) : '⚠️ 未設定';
  });
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

/* ============================================================
   📊 ANALYTICS — 自前の軽量計測 (GA4 不要)
   ・log_event: フロントから POST されるイベントを events シートに記録
   ・staff_analytics: STAFF ダッシュボード用に集計を返す

   events シートのスキーマ:
   ts | event_type | session_id | page | product_id | value | referrer | ua | meta_json

   サポートイベント:
   - page_view       (ページ閲覧)
   - view_item       (商品詳細閲覧)
   - add_to_cart     (カート追加)
   - remove_from_cart(カート削除)
   - view_cart       (カート画面表示)
   - begin_checkout  (決済開始)
   - purchase        (購入完了・Stripe webhook から発火)
   - line_click      (LINE 友だち追加クリック)
   - quiz_start      (診断開始)
   - quiz_complete   (診断完了)
   ============================================================ */
const EVENTS_HEADERS = ['ts','event_type','session_id','page','product_id','value','referrer','ua','meta_json'];

function eventsSheet() {
  return sheet('events', EVENTS_HEADERS);
}

function logEvent(body) {
  if (!body || !body.event_type) return jsonResponse({ ok:false, error: 'event_type required' });
  const sh = eventsSheet();
  sh.appendRow([
    new Date(),
    body.event_type,
    body.session_id || '',
    body.page || '',
    body.product_id || '',
    Number(body.value) || 0,
    body.referrer || '',
    (body.ua || '').slice(0, 200),
    JSON.stringify(body.meta || {}).slice(0, 500)
  ]);
  return jsonResponse({ ok:true });
}

/* GAS から呼び出して purchase イベントを記録 (Stripe webhook から) */
function logPurchaseEvent(session) {
  try {
    const sh = eventsSheet();
    const meta = session.metadata || {};
    sh.appendRow([
      new Date(),
      'purchase',
      meta.session_id || session.id || '',
      '/order',
      '',  // product_id (商品複数の場合は meta_json 参照)
      Number(session.amount_total) || 0,
      '',  // referrer
      '',  // ua (webhook から推定不可)
      JSON.stringify({
        order_number: meta.order_number,
        customer_email: session.customer_details && session.customer_details.email,
        items: meta.items_json,
        payment_method: (session.payment_method_types || [])[0]
      }).slice(0, 500)
    ]);
  } catch (e) {
    log('logPurchaseEvent_error', { error: e.message });
  }
}

function staffAnalytics(params) {
  const range = params && params.range ? params.range : '7d';
  const days = Math.max(1, parseInt(range) || 7);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const today0 = new Date(); today0.setHours(0,0,0,0);
  const yesterday0 = new Date(today0.getTime() - 24*60*60*1000);

  try {
    const sh = ss().getSheetByName('events');
    if (!sh) return jsonResponse({ ok:true, summary: emptyAnalytics(), source: 'no_events_sheet' });
    const data = sh.getDataRange().getValues();
    if (data.length < 2) return jsonResponse({ ok:true, summary: emptyAnalytics(), source: 'empty' });

    const headers = data[0];
    const tsIdx = headers.indexOf('ts');
    const typeIdx = headers.indexOf('event_type');
    const sidIdx = headers.indexOf('session_id');
    const pidIdx = headers.indexOf('product_id');
    const valIdx = headers.indexOf('value');
    const refIdx = headers.indexOf('referrer');

    /* 集計 */
    const today = { pv:0, sessions:new Set(), addCart:0, beginCheckout:0, purchase:0, revenue:0 };
    const yesterday = { pv:0, sessions:new Set(), addCart:0, beginCheckout:0, purchase:0, revenue:0 };
    const period = { pv:0, sessions:new Set(), addCart:0, beginCheckout:0, purchase:0, revenue:0 };

    /* 日別トレンド (期間中) */
    const dayMap = {}; /* { 'YYYY-MM-DD': { pv, purchase, revenue } } */
    /* 商品別 add_to_cart カウント */
    const productCart = {};
    /* 流入元 (referrer) カウント */
    const refMap = {};

    /* dev/テスト流入(localhost/127.0.0.1)の session を除外集合に（分析の汚染除去・2026-06-02） */
    const devSessions = {};
    for (let j = 1; j < data.length; j++) {
      const rj = data[j][refIdx];
      if (rj && /^(https?:\/\/)?(localhost|127\.0\.0\.1)/i.test(String(rj))) {
        const sj = data[j][sidIdx];
        if (sj) devSessions[sj] = true;
      }
    }

    for (let i = 1; i < data.length; i++) {
      const ts = new Date(data[i][tsIdx]);
      if (isNaN(ts.getTime())) continue;
      if (ts < since) continue;

      const type = data[i][typeIdx];
      const sid = data[i][sidIdx];
      if (sid && devSessions[sid]) continue; // dev/localhost セッションは分析から除外
      const pid = data[i][pidIdx];
      const val = Number(data[i][valIdx]) || 0;
      const ref = data[i][refIdx];

      /* 集計バケット決定 */
      const isToday = ts >= today0;
      const isYesterday = ts >= yesterday0 && ts < today0;

      function add(bucket) {
        if (type === 'page_view') bucket.pv++;
        if (sid) bucket.sessions.add(sid);
        if (type === 'add_to_cart') bucket.addCart++;
        if (type === 'begin_checkout') bucket.beginCheckout++;
        if (type === 'purchase') { bucket.purchase++; bucket.revenue += val; }
      }
      add(period);
      if (isToday) add(today);
      if (isYesterday) add(yesterday);

      /* 日別トレンド */
      const dayKey = Utilities.formatDate(ts, 'Asia/Tokyo', 'yyyy-MM-dd'); /* JST基準。toISOString(UTC)だと0〜9時の取引が前日にズレるため(2026-06-08修正) */
      if (!dayMap[dayKey]) dayMap[dayKey] = { pv:0, purchase:0, revenue:0, sessions:new Set() };
      if (type === 'page_view') dayMap[dayKey].pv++;
      if (type === 'purchase') { dayMap[dayKey].purchase++; dayMap[dayKey].revenue += val; }
      if (sid) dayMap[dayKey].sessions.add(sid);

      /* 商品別 */
      if (type === 'add_to_cart' && pid) {
        productCart[pid] = (productCart[pid] || 0) + 1;
      }
      /* 流入元 */
      if (type === 'page_view' && ref) {
        const host = ref.replace(/^https?:\/\//, '').split('/')[0] || '(direct)';
        refMap[host] = (refMap[host] || 0) + 1;
      }
    }

    /* CVR 計算 */
    const todayCVR = today.sessions.size > 0 ? (today.purchase / today.sessions.size * 100) : 0;
    const yCVR = yesterday.sessions.size > 0 ? (yesterday.purchase / yesterday.sessions.size * 100) : 0;
    const periodCVR = period.sessions.size > 0 ? (period.purchase / period.sessions.size * 100) : 0;

    /* 日別配列 (古い順) */
    const trend = Object.keys(dayMap).sort().map(d => ({
      date: d,
      pv: dayMap[d].pv,
      sessions: dayMap[d].sessions.size,
      purchase: dayMap[d].purchase,
      revenue: dayMap[d].revenue
    }));

    /* TOP5 商品 */
    const topProducts = Object.keys(productCart)
      .map(pid => ({ product: pid, count: productCart[pid] }))
      .sort((a,b) => b.count - a.count)
      .slice(0, 5);

    /* TOP5 流入元 */
    const topReferrers = Object.keys(refMap)
      .map(host => ({ host, count: refMap[host] }))
      .sort((a,b) => b.count - a.count)
      .slice(0, 5);

    return jsonResponse({
      ok: true,
      range_days: days,
      today: {
        pv: today.pv, sessions: today.sessions.size,
        addCart: today.addCart, beginCheckout: today.beginCheckout,
        purchase: today.purchase, revenue: today.revenue,
        cvr: Math.round(todayCVR * 100) / 100
      },
      yesterday: {
        pv: yesterday.pv, sessions: yesterday.sessions.size,
        purchase: yesterday.purchase, revenue: yesterday.revenue,
        cvr: Math.round(yCVR * 100) / 100
      },
      period: {
        pv: period.pv, sessions: period.sessions.size,
        addCart: period.addCart, beginCheckout: period.beginCheckout,
        purchase: period.purchase, revenue: period.revenue,
        cvr: Math.round(periodCVR * 100) / 100
      },
      trend: trend,
      top_products: topProducts,
      top_referrers: topReferrers
    });
  } catch (e) {
    return jsonResponse({ ok:false, error: e.message });
  }
}

function emptyAnalytics() {
  return {
    today: { pv:0, sessions:0, addCart:0, beginCheckout:0, purchase:0, revenue:0, cvr:0 },
    yesterday: { pv:0, sessions:0, purchase:0, revenue:0, cvr:0 },
    period: { pv:0, sessions:0, addCart:0, beginCheckout:0, purchase:0, revenue:0, cvr:0 },
    trend: [],
    top_products: [],
    top_referrers: []
  };
}

/* ===== BEGIN mypage_subscription (auto-managed) ===== */
/* マイページの定期便タブ用。customer_lookup が返す customer に subscription を付ける。
   判定の正: 「定期便マスター」タブ(手管理・状態=有効/解約日が空)。
   マスターに行が無い新規申込は、直近40日以内に定期便の注文(orders.mode=subscription_*)があれば利用中とみなす。
   次回日: subscriptions タブ(started_at が初月注文と同時刻の行)の current_period_end を未来まで繰り上げ。
           取れなければ 直近の定期便注文 + 1(隔月なら2)ヶ月。 */
function subscriptionForCustomer_(email, orders) {
  try {
    var em = String(email || '').trim().toLowerCase();
    if (!em) return null;

    /* 表示を速くするため5分だけ結果を覚えておく（スキップ等の操作時は subCacheClear_ で消す） */
    var _ck = 'subinfo_' + em;
    try {
      var _hit = CacheService.getScriptCache().get(_ck);
      if (_hit) return JSON.parse(_hit);
    } catch (e) {}

    /* --- 1) 定期便マスター（手管理が正）
           同じ人が複数行に居ることがある（旧カートで停止 + 新ECで有効 など）ので、
           メール一致の行を全部集めてから「有効」を優先して1行選ぶ。
           メールが空欄の行のために、名前一致（空白を除いて完全一致）も補助で見る。 --- */
    var master = null;
    try {
      var custName = '';
      for (var n = 0; n < (orders || []).length; n++) {
        if (orders[n] && orders[n].customer_name) { custName = String(orders[n].customer_name).replace(/[\s　]/g, ''); break; }
      }
      var msh = ss().getSheetByName('定期便マスター');
      if (msh) {
        var md = msh.getDataRange().getValues();
        if (md.length >= 2) {
          var mh = md[0].map(function (x) { return String(x).trim(); });
          var iMail = mh.indexOf('メール'), iState = mh.indexOf('状態'), iPlan = mh.indexOf('プラン');
          var iFreq = mh.indexOf('頻度'), iCancel = mh.indexOf('解約日'), iName = mh.indexOf('名前');
          var byMail = [], byName = [];
          for (var i = 1; i < md.length; i++) {
            var row = {
              state: iState >= 0 ? String(md[i][iState] || '').trim() : '',
              plan: iPlan >= 0 ? String(md[i][iPlan] || '').trim() : '',
              freq: iFreq >= 0 ? String(md[i][iFreq] || '').trim() : '',
              cancelled: iCancel >= 0 ? !!String(md[i][iCancel] || '').trim() : false
            };
            var mail = iMail >= 0 ? String(md[i][iMail] || '').trim().toLowerCase() : '';
            var nm = iName >= 0 ? String(md[i][iName] || '').replace(/[\s　]/g, '') : '';
            if (mail && mail === em) byMail.push(row);
            else if (!mail && custName && nm && nm === custName) byName.push(row);
          }
          var cands = byMail.length ? byMail : byName;
          for (var k2 = 0; k2 < cands.length; k2++) {
            if (!cands[k2].cancelled && cands[k2].state.indexOf('有効') >= 0) { master = cands[k2]; break; }
          }
          if (!master && cands.length) master = cands[0];
        }
      }
    } catch (e) {}

    /* --- 2) orders の定期便注文（新しい順） --- */
    var subOrders = (orders || []).filter(function (o) {
      return String(o.mode || '').indexOf('subscription') === 0;
    });

    /* --- 3) 利用中かどうか --- */
    var active = false;
    if (master) {
      active = !master.cancelled && master.state.indexOf('有効') >= 0;
    } else if (subOrders.length) {
      var newest = _subOrderDate_(subOrders[0]);
      active = !!newest && (new Date().getTime() - newest.getTime()) < 40 * 24 * 3600 * 1000;
    }
    if (!active) {
      try { CacheService.getScriptCache().put(_ck, 'null', 300); } catch (e) {}
      return null;
    }

    /* --- 4) 開始日・次回日 --- */
    var dates = subOrders.map(_subOrderDate_).filter(function (d) { return !!d; })
                         .sort(function (a, b) { return a - b; });
    var startDate = dates.length ? dates[0] : null;

    /* お届けは毎月1日。次に来る1日を出し、スキップ済みならその分だけ翌月へずらす。 */
    var info = subDeliveryInfoForEmail_(em);
    var next = info.next;
    var paused = subIsPausedForEmail_(em);
    var planReq = subPlanRequestForEmail_(em);
    var cancelInfo = subCancelInfoForEmail_(em);

    /* --- 5) 金額（更新分の実績 → 契約台帳 → 初月） --- */
    var price = 0;
    for (var k = 0; k < subOrders.length; k++) {
      if (String(subOrders[k].mode) === 'subscription_renewal') {
        price = Number(subOrders[k].total) || 0;
        if (price) break;
      }
    }
    if (!price && master && master.plan) price = _subPlanPrice_(master.plan);
    if (!price && subOrders.length) price = Number(subOrders[0].total) || 0;

    var _out = {
      active: true,
      plan_name: planReq.name || ((master && master.plan) ? master.plan : '定期便'),
      price: planReq.price || price,
      cycle: _subCycleLabel_(subCycleForEmail_(em, master && master.freq)),
      next_delivery: paused ? '' : _subFmt_(next),
      start_date: _subFmt_(startDate),
      skip_active: info.skipped.length > 0,
      skipped_delivery: info.skipped.length ? info.skipped[info.skipped.length - 1] : '',
      paused: paused,
      cancel_pending: !!cancelInfo.pending,
      cancel_note: cancelInfo.note || '',
      status_label: cancelInfo.pending ? '解約予定' : (paused ? '一時停止中' : '利用中')
    };
    try { CacheService.getScriptCache().put(_ck, JSON.stringify(_out), 300); } catch (e) {}
    return _out;
  } catch (e) {
    throw e;   /* 呼び出し側が customer.subscription_error に入れる（原因を画面/APIで見えるように） */
  }
}

/* 日付を yyyy/MM/dd に。失敗しても落とさない */
function _subFmt_(d) {
  try {
    if (!d) return '';
    if (!(d instanceof Date) || isNaN(d.getTime())) return '';
    return Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy/MM/dd');
  } catch (e) { return ''; }
}

function _subOrderDate_(o) {
  try {
    var v = (o && (o.placed_at || o.created_at)) || '';
    if (v instanceof Date) return v;
    var d = new Date(String(v).replace(/-/g, '/'));
    return isNaN(d.getTime()) ? null : d;
  } catch (e) { return null; }
}

/* お届け日は毎月1日。
   subscription_actions の skip / unskip を差し引きして、飛ばす回を決める。
   戻り値 { next: Date, skipped: ['2026/10/01', ...] } */
function subDeliveryInfoForEmail_(email) {
  var now = new Date();
  var next = new Date(now.getFullYear(), now.getMonth(), 1);
  if (next.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) {
    next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  }
  var skipped = _subSkippedDates_(email);
  var used = [], guard = 0;
  while (skipped[_subYmd_(next)] && guard < 24) {
    used.push(_subYmd_(next));
    next = new Date(next.getFullYear(), next.getMonth() + 1, 1);
    guard++;
  }
  return { next: next, skipped: used };
}

function subNextDeliveryForEmail_(email) {
  return subDeliveryInfoForEmail_(email).next;
}

/* 一時停止中かどうか。subscription_actions の pause / resume のうち最後に記録された方を見る。 */
function subIsPausedForEmail_(email) {
  try {
    var em = String(email || '').trim().toLowerCase();
    if (!em) return false;
    var sh = ss().getSheetByName('subscription_actions');
    if (!sh) return false;
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return false;
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iMail = h.indexOf('email'), iAct = h.indexOf('action');
    if (iMail < 0 || iAct < 0) return false;
    var last = '';
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iMail] || '').trim().toLowerCase() !== em) continue;
      var act = String(d[i][iAct] || '').trim();
      if (act === 'pause' || act === 'resume') last = act;
    }
    return last === 'pause';
  } catch (e) { return false; }
}

/* お届け頻度。マイページから「隔月に変更」が申し込まれていれば、その最新の希望を優先する。
   まだ定期便マスターの「頻度」を直していなくても、画面には申し込んだ内容が出る。 */
function subCycleForEmail_(email, masterFreq) {
  var out = String(masterFreq || '毎月');
  try {
    var em = String(email || '').trim().toLowerCase();
    if (!em) return out;
    var sh = ss().getSheetByName('subscription_actions');
    if (!sh) return out;
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return out;
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iMail = h.indexOf('email'), iAct = h.indexOf('action'), iNote = h.indexOf('note');
    if (iMail < 0 || iAct < 0 || iNote < 0) return out;
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iMail] || '').trim().toLowerCase() !== em) continue;
      if (String(d[i][iAct] || '').trim() !== 'cycle_change') continue;
      var m = String(d[i][iNote] || '').split('→');
      if (m.length > 1) out = m[m.length - 1].trim();
    }
  } catch (e) {}
  return out;
}

/* 画面に出す言い方 */
function _subCycleLabel_(freq) {
  var f = String(freq || '毎月');
  if (f.indexOf('隔月') >= 0) return '隔月（2ヶ月に1回）';
  if (f.indexOf('毎月') >= 0) return '毎月';
  return f;
}

/* マイページから申し込まれた最新のプラン変更（申し込んだ瞬間から画面に出す） */
function subPlanRequestForEmail_(email) {
  var out = { name: '', price: 0 };
  try {
    var em = String(email || '').trim().toLowerCase();
    if (!em) return out;
    var sh = ss().getSheetByName('subscription_actions');
    if (!sh) return out;
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return out;
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iMail = h.indexOf('email'), iAct = h.indexOf('action'), iNote = h.indexOf('note');
    if (iMail < 0 || iAct < 0 || iNote < 0) return out;
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iMail] || '').trim().toLowerCase() !== em) continue;
      if (String(d[i][iAct] || '').trim() !== 'plan_change') continue;
      var note = String(d[i][iNote] || '');
      var mn = note.match(/プラン:([^\/]+)/);
      var mp = note.match(/価格:(\d+)/);
      if (mn) out.name = mn[1].trim();
      if (mp) out.price = Number(mp[1]);
    }
  } catch (e) {}
  return out;
}

/* 解約のお申し出があるか（終了時期つき） */
function subCancelInfoForEmail_(email) {
  var out = { pending: false, note: '' };
  try {
    var em = String(email || '').trim().toLowerCase();
    if (!em) return out;
    var sh = ss().getSheetByName('subscription_actions');
    if (!sh) return out;
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return out;
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iMail = h.indexOf('email'), iAct = h.indexOf('action'), iNote = h.indexOf('note');
    if (iMail < 0 || iAct < 0 || iNote < 0) return out;
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iMail] || '').trim().toLowerCase() !== em) continue;
      var act = String(d[i][iAct] || '').trim();
      if (act !== 'cancel_now' && act !== 'cancel_period_end' && act !== 'cancel_request') continue;
      out.pending = true;
      out.note = String(d[i][iNote] || '').split(' / ')[0];
    }
  } catch (e) {}
  return out;
}

/* 定期便カードのキャッシュを消す（スキップ・取り消し・一時停止・再開のとき） */
function subCacheClear_(email) {
  var em = String(email || '').trim().toLowerCase();
  try { CacheService.getScriptCache().remove('subinfo_' + em); } catch (e) {}
  try { CacheService.getScriptCache().remove('lookup_' + em); } catch (e) {}
}

function _subYmd_(d) {
  try { return Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy/MM/dd'); } catch (e) { return ''; }
}

/* subscription_actions からこの人のスキップ対象日を集める。
   skip で +1、unskip で -1。差し引きが1以上の日だけ「飛ばす」扱い（行は消さない）。 */
function _subSkippedDates_(email) {
  var out = {};
  try {
    var em = String(email || '').trim().toLowerCase();
    if (!em) return out;
    var sh = ss().getSheetByName('subscription_actions');
    if (!sh) return out;
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return out;
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iMail = h.indexOf('email'), iAct = h.indexOf('action'), iNote = h.indexOf('note');
    if (iMail < 0 || iAct < 0 || iNote < 0) return out;
    var count = {};
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iMail] || '').trim().toLowerCase() !== em) continue;
      var act = String(d[i][iAct] || '').trim();
      if (act !== 'skip' && act !== 'unskip') continue;
      var m = String(d[i][iNote] || '').match(/対象:(\d{4}\/\d{2}\/\d{2})/);
      if (!m) continue;
      count[m[1]] = (count[m[1]] || 0) + (act === 'skip' ? 1 : -1);
    }
    for (var k in count) { if (count[k] > 0) out[k] = true; }
  } catch (e) {}
  return out;
}

/* 「定期便_契約台帳」の照合キー列からプランの税込売価を引く */
function _subPlanPrice_(planName) {
  try {
    var sh = ss().getSheetByName('定期便_契約台帳');
    if (!sh) return 0;
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return 0;
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iPrice = -1, iKey = -1;
    for (var c = 0; c < h.length; c++) {
      if (h[c].indexOf('税込売価') >= 0) iPrice = c;
      if (h[c].indexOf('照合キー') >= 0) iKey = c;
    }
    if (iPrice < 0 || iKey < 0) return 0;
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iKey] || '').trim() === String(planName).trim()) return Number(d[i][iPrice]) || 0;
    }
    return 0;
  } catch (e) { return 0; }
}
/* ===== END mypage_subscription (auto-managed) ===== */

/* ===== BEGIN subscription_selfservice (auto-managed) ===== */
/* マイページの定期便セルフ操作。
   スキップ / 一時停止 / プラン変更 / カスタマイズ（今月だけ追加）のどれを押しても
   ①subscription_actions タブに1行記録 ②スタッフへメール通知 の2つが必ず走る。
   ⚠ Stripe の課金・プランは自動では変えない（従来のスキップ/解約と同じく手作業）。 */
function subActionRecord_(email, action, note) {
  var sh = sheet('subscription_actions', ['ts', 'email', 'action', 'subscription_id', 'note']);
  sh.appendRow([new Date(), String(email || ''), action, '', String(note || '')]);
}

function subActionMail_(subject, lines) {
  MailApp.sendEmail({
    to: cfg('STAFF_NOTIFICATION_EMAIL') || 'backoffice@eda-livestock.com',
    subject: subject,
    body: lines.join('\n')
  });
}

/* POST change_subscription_plan { email, current_plan, new_plan, note } */
function changeSubscriptionPlan(body) {
  var email = String((body && body.email) || '').trim();
  if (!email) return jsonResponse({ ok: false, error: 'email required' });
  var from = String((body && body.current_plan) || '').trim();
  var to   = String((body && body.new_plan) || '').trim();
  if (!to) return jsonResponse({ ok: false, error: 'new_plan required' });
  var note = String((body && body.note) || '').trim();

  var planId   = String((body && body.plan_id) || '').trim();
  var planName = String((body && body.plan_name) || '').trim();
  var planPrice = Number((body && body.plan_price) || 0);

  subActionRecord_(email, 'plan_change',
    (from ? from : '(不明)') + ' → ' + to +
    (planName ? ' / プラン:' + planName : '') +
    (planPrice ? ' / 価格:' + planPrice : '') +
    (note ? ' / ' + note : ''));
  subCacheClear_(email);

  var _sp = subStripeApply_('plan', email, planId);
  subActionMail_('【江田畜産】定期便 プラン変更申請', [
    'お客様: ' + email,
    '現在のプラン: ' + (from || '(不明)'),
    'ご希望のプラン: ' + to,
    'ご要望: ' + (note || '(なし)'),
    '',
    'Stripe: ' + _sp
  ]);
  if (_subStripeFailed_(_sp)) return _subStripeFailJson_('プランの変更');
  return jsonResponse({ ok: true, message: 'プランを変更しました。' });
}

function _subYen_(n) { return '\u00a5' + Number(n || 0).toLocaleString('ja-JP'); }

/* POST resume_subscription { email } — 一時停止からの再開 */
function resumeSubscription(body) {
  var email = String((body && body.email) || '').trim();
  if (!email) return jsonResponse({ ok: false, error: 'email required' });
  if (!subIsPausedForEmail_(email)) return jsonResponse({ ok: false, error: '一時停止中ではありません' });

  var sh = sheet('subscription_actions', ['ts','email','action','subscription_id','note']);
  sh.appendRow([new Date(), email, 'resume', '', '再開']);
  subCacheClear_(email);

  var _sr = subStripeApply_('resume', email);
  subActionMail_('【江田畜産】定期便 再開のご依頼', [
    'お客様: ' + email,
    '一時停止していた定期便の再開をご希望です。',
    '',
    'Stripe: ' + _sr
  ]);
  if (_subStripeFailed_(_sr)) return _subStripeFailJson_('定期便の再開');
  return jsonResponse({ ok: true, next_delivery: _subYmd_(subNextDeliveryForEmail_(email)) });
}

/* POST unskip_subscription { email } — 直近で有効なスキップを1回取り消す（行は消さず打ち消しを追記） */
function unskipSubscription(body) {
  var email = String((body && body.email) || '').trim();
  if (!email) return jsonResponse({ ok: false, error: 'email required' });
  var info = subDeliveryInfoForEmail_(email);
  if (!info.skipped.length) return jsonResponse({ ok: false, error: 'スキップされたお届けはありません' });
  var target = info.skipped[info.skipped.length - 1];

  var sh = sheet('subscription_actions', ['ts','email','action','subscription_id','note']);
  sh.appendRow([new Date(), email, 'unskip', '', '対象:' + target + ' / スキップ取り消し']);
  subCacheClear_(email);

  var _st = subStripeApply_('unskip', email);
  subActionMail_('【江田畜産】定期便 スキップの取り消し', [
    'お客様: ' + email,
    '取り消した回: ' + target + ' のお届け',
    '',
    'Stripe: ' + _st
  ]);
  if (_subStripeFailed_(_st)) return _subStripeFailJson_('スキップの取り消し');
  return jsonResponse({ ok: true, next_delivery: target });
}

/* POST change_subscription_cycle { email, cycle, current_cycle } */
function changeSubscriptionCycle(body) {
  var email = String((body && body.email) || '').trim();
  if (!email) return jsonResponse({ ok: false, error: 'email required' });
  var cycle = String((body && body.cycle) || '').trim() || '隔月';
  var from  = String((body && body.current_cycle) || '').trim();

  /* first_delivery: 'keep' = 次回はお届けする / 'skip' = 次回は休んで翌々月から */
  var firstDelivery = String((body && body.first_delivery) || 'keep').trim();

  subActionRecord_(email, 'cycle_change', (from || '(不明)') + ' → ' + cycle);

  var skipLine = '次回のお届け: あり（そこから隔月）';
  var _sc;
  if (cycle.indexOf('隔月') >= 0) {
    /* 請求そのものを「2ヶ月ごと」の価格に切り替える（金額は毎月と同額）。
       次回を休むときは、価格の切り替えと同時に次回請求日を1ヶ月うしろへ送る
       （2回に分けて呼ぶと、間隔変更のたびに請求日が切り直されて二重にズレる） */
    if (firstDelivery === 'skip') {
      var t = subNextDeliveryForEmail_(email);
      var sh2 = sheet('subscription_actions', ['ts','email','action','subscription_id','note']);
      sh2.appendRow([new Date(), email, 'skip', '', '対象:' + _subYmd_(t) + ' / 隔月変更にともなうお休み']);
      skipLine = '次回のお届け: なし（' + _subYmd_(t) + ' はお休み、翌々月から）';
      _sc = subStripeApply_('cycle_every_other', email, 1);
    } else {
      _sc = subStripeApply_('cycle_every_other', email);
    }
  } else {
    _sc = subStripeApply_('cycle_monthly', email);
  }
  subCacheClear_(email);

  /* 旧カート(WIX/Shopify)のお客様は新しい通知1通だけ。新ECは従来どおり。
     ⚠ 画面は「隔月に変更」と「次回は休む」を1回の POST(first_delivery) で送ってくるので、
        ここは1回しか通らない。押された中身が分かるように操作名を並べて出す。 */
  var _cycleLabel = (cycle.indexOf('隔月') >= 0) ? '隔月に変更' : '毎月に戻す';
  if (cycle.indexOf('隔月') >= 0 && firstDelivery === 'skip') _cycleLabel += '＋次回をスキップ';
  var _legacyCyc = legacyCartAlert_(email, _cycleLabel, [
    '現在:     ' + (from || '(不明)'),
    'ご希望:   ' + cycle,
    skipLine
  ]);
  if (!_legacyCyc) subActionMail_('【江田畜産】定期便 お届け頻度の変更申請', [
    'お客様: ' + email,
    '現在: ' + (from || '(不明)'),
    'ご希望: ' + cycle,
    skipLine,
    '',
    'Stripe: ' + _sc,
    '定期便マスターの「頻度」も直してください。'
  ]);
  if (_subStripeFailed_(_sc)) return _subStripeFailJson_('お届け頻度の変更');
  return jsonResponse({ ok: true, message: 'お届け頻度を変更しました。' });
}

/* POST customize_subscription { email, items:[{name, qty}], note } */
function customizeSubscription(body) {
  var email = String((body && body.email) || '').trim();
  if (!email) return jsonResponse({ ok: false, error: 'email required' });
  var items = (body && body.items) || [];
  if (!items.length) return jsonResponse({ ok: false, error: 'items required' });
  var note = String((body && body.note) || '').trim();

  var lines = [], total = 0;
  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var qty = Number(it.qty) || 1;
    var unit = Number(it.price) || 0;          /* 5%オフ後の単価 */
    var list = Number(it.list_price) || 0;     /* 元の単価 */
    total += unit * qty;
    lines.push('・' + String(it.name || '') + ' × ' + qty +
      (unit ? '　' + _subYen_(unit) + (list && list !== unit ? '（通常 ' + _subYen_(list) + ' の5%オフ）' : '') : ''));
  }
  var totalLine = '合計（5%オフ後）: ' + _subYen_(total);
  subActionRecord_(email, 'customize', lines.join(' / ') + ' / ' + totalLine + (note ? ' / ' + note : ''));
  /* 旧カート(WIX/Shopify)のお客様は新しい通知1通だけ。新ECは従来どおり。 */
  var _legacyCus = legacyCartAlert_(email, '次回分に商品追加', [
    '追加商品: ' + lines.join(' / '),
    totalLine,
    'ご要望:   ' + (note || '(なし)')
  ]);
  if (!_legacyCus) subActionMail_('【江田畜産】定期便 商品追加リクエスト', [
    'お客様: ' + email,
    '次回のお届けに追加のご希望:',
    lines.join('\n'),
    '',
    totalLine + '（定期便のお客様は追加分すべて5%オフ）',
    '',
    'ご要望: ' + (note || '(なし)'),
    '',
    '※ 追加分は自動では課金・出荷されません。定期便損益タブの「今月だけ追加」に反映し、金額を調整してください。'
  ]);
  return jsonResponse({ ok: true, message: '追加のご希望を受け付けました。担当者よりご連絡します。' });
}
/* ===== END subscription_selfservice (auto-managed) ===== */

/* ===== BEGIN subscription_stripe_link (auto-managed) ===== */
/* 定期便のセルフ操作を Stripe の請求にも反映する。
   🔴 安全装置: スプレッドシートのタブ「定期便_決済連動」で切り替える。
      B2 = off  … Stripe は一切触らない（既定）
      B2 = test … B3 に書いたメールアドレスの人だけ実際に反映
      B2 = on   … 全員に反映
   どの操作も失敗しても例外は投げず、結果の文字列を返してスタッフメールに書く。 */
var SUB_STRIPE_TAB = '定期便_決済連動';

function _subStripeSettings_() {
  var out = { mode: 'off', emails: [] };
  try {
    var s = ss();
    var sh = s.getSheetByName(SUB_STRIPE_TAB);
    if (!sh) {
      sh = s.insertSheet(SUB_STRIPE_TAB);
      sh.getRange('A1:C3').setValues([
        ['設定', '値', '説明'],
        ['モード', 'off', 'off=Stripeを触らない / test=下の対象メールだけ反映 / on=全員に反映'],
        ['テスト対象メール', '', 'test のときだけ有効。複数はカンマ区切り']
      ]);
      sh.setFrozenRows(1);
      return out;
    }
    out.mode = String(sh.getRange('B2').getValue() || 'off').trim().toLowerCase();
    out.emails = String(sh.getRange('B3').getValue() || '').toLowerCase()
                   .split(/[,\s]+/).filter(function (x) { return !!x; });
  } catch (e) {}
  return out;
}

function _subStripeAllowed_(email) {
  var st = _subStripeSettings_();
  if (st.mode === 'on') return true;
  if (st.mode !== 'test') return false;
  return st.emails.indexOf(String(email || '').trim().toLowerCase()) >= 0;
}

function _subStripeCall_(path, payload) {
  var key = cfg('STRIPE_SECRET_KEY');
  var opt = {
    method: payload ? 'post' : 'get',
    headers: { Authorization: 'Bearer ' + key },
    muteHttpExceptions: true
  };
  if (payload) opt.payload = payload;
  var res = UrlFetchApp.fetch('https://api.stripe.com/v1/' + path, opt);
  var body = JSON.parse(res.getContentText());
  if (body && body.error) throw new Error(body.error.message || 'stripe error');
  return body;
}

/* メールから Stripe の定期便を1件みつける（active / trialing / paused を対象） */
function _subStripeFind_(email) {
  var cus = _subStripeCall_('customers?limit=5&email=' + encodeURIComponent(String(email || '').trim()));
  var list = (cus && cus.data) || [];
  for (var i = 0; i < list.length; i++) {
    var subs = _subStripeCall_('subscriptions?limit=10&status=all&customer=' + encodeURIComponent(list[i].id));
    var d = (subs && subs.data) || [];
    for (var j = 0; j < d.length; j++) {
      var st = String(d[j].status || '');
      if (st === 'active' || st === 'trialing' || st === 'past_due') return d[j];
    }
  }
  return null;
}

/* subscription_plans タブから planId → stripePriceId を引く */
function _subPlanPriceId_(planId) {
  try {
    var sh = ss().getSheetByName('subscription_plans');
    if (!sh) return '';
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return '';
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iId = h.indexOf('planId'), iPrice = h.indexOf('stripePriceId');
    if (iId < 0 || iPrice < 0) return '';
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iId] || '').trim() === String(planId || '').trim()) return String(d[i][iPrice] || '').trim();
    }
    return '';
  } catch (e) { return ''; }
}


/* 毎月の Price ID → 隔月（2ヶ月ごと）の Price ID。2026-09-10 に Stripe で9本作成。
   金額は毎月と同額で、請求間隔だけ「2ヶ月ごと」。地域別に3本ずつあるので、
   いま契約している Price ID からそのまま引ける（都道府県を見直す必要がない）。 */
var SUB_PRICE_EVERY_OTHER = {
  /* 本州・四国・九州 */
  'price_1UA1ExGSkhU1UEciD52SzdAe': 'price_1UE1fPGSkhU1UEciMERdJEmG',  // ミニ ¥9,280
  'price_1UA1GMGSkhU1UEciBOKaOXWT': 'price_1UE1ggGSkhU1UEciSe4mSehv',  // スターター ¥12,300
  'price_1UA1HKGSkhU1UEciSPZnzKoJ': 'price_1UE1hjGSkhU1UEciQUXeyceK',  // レギュラー ¥21,800
  /* 北海道 */
  'price_1UA1FHGSkhU1UEciEd1vN806': 'price_1UE1fPGSkhU1UEcicig08x2C',  // ミニ ¥10,280
  'price_1UA1GYGSkhU1UEciRlFUb6Ve': 'price_1UE1ggGSkhU1UEciHwOjqQcv',  // スターター ¥13,300
  'price_1UA1HVGSkhU1UEcilV5tKDSI': 'price_1UE1hjGSkhU1UEcixbHhC1QH',  // レギュラー ¥22,800
  /* 沖縄 */
  'price_1UA1FVGSkhU1UEcidfaEPxmF': 'price_1UE1fPGSkhU1UEcilazWMprp',  // ミニ ¥9,980
  'price_1UA1GlGSkhU1UEciITrkTHHe': 'price_1UE1ggGSkhU1UEci14JZR0kb',  // スターター ¥13,000
  'price_1UA1HjGSkhU1UEciMKE1kuBg': 'price_1UE1hjGSkhU1UEciZntpdvj1',  // レギュラー ¥22,500
  /* 旧価格のまま続けている方むけ。値上げにならないよう、同額の隔月価格を用意した（2026-09-10）。
     旧価格は地域別になっていないので、隔月も同額1本ずつ。 */
  'price_1TWAN0GSkhU1UEciNGZHORc3': 'price_1UE2E7GSkhU1UEciaGgbhUsB',  // 旧ミニプラン ¥6,980（松本友美様）
  'price_1TWAN0GSkhU1UEciKod4PGpk': 'price_1UE2FBGSkhU1UEciZYfhaJyo'   // 旧プロプラン ¥12,800（大澤英里子様ほか）
};

/* 毎月 → 隔月。無ければ '' */
function _subPriceEveryOther_(monthlyId) {
  return SUB_PRICE_EVERY_OTHER[String(monthlyId || '')] || '';
}
/* 隔月 → 毎月。無ければ ''（＝いまは隔月ではない） */
function _subPriceMonthly_(everyOtherId) {
  var id = String(everyOtherId || '');
  for (var k in SUB_PRICE_EVERY_OTHER) {
    if (SUB_PRICE_EVERY_OTHER[k] === id) return k;
  }
  return '';
}
/* Stripe の定期便オブジェクトから、いま課金に使われている Price ID を取り出す */
function _subCurPriceId_(sub) {
  var items = (sub && sub.items && sub.items.data) || [];
  if (!items.length) return '';
  var it = items[0];
  return String((it.price && it.price.id) || (it.plan && it.plan.id) || '');
}

/* 🔴 Stripeの反映結果を、お客様の画面に正しく出すための判定（2026-09-10 追加）。
   これまでは Stripe が失敗しても必ず ok:true を返しており、実際は何も変わっていないのに
   お客様の画面には「変更しました」と出ていた。失敗はスタッフ宛メールにしか書かれないため、
   隔月切り替えが400で失敗し続けていたことに誰も気づけなかった。
     '失敗:'   … Stripe が明確に断った → お客様にも失敗として返す（下の関数）
     '未反映（' … 安全スイッチOFFなど。申請は記録済みで人が対応するので、従来どおり成功扱い */
function _subStripeFailed_(res) { return String(res || '').indexOf('失敗') === 0; }
function _subStripeFailJson_(what) {
  return jsonResponse({ ok: false,
    error: what + 'ができませんでした。恐れ入りますが、もう一度お試しいただくかお問い合わせください。' });
}

/* action: 'skip' | 'unskip' | 'pause' | 'resume' → 結果の説明文を返す（例外は投げない） */
function subStripeApply_(action, email, extra) {
  try {
    if (!_subStripeAllowed_(email)) return '未反映（安全スイッチOFF）';
    if (!cfg('STRIPE_SECRET_KEY')) return '未反映（Stripeの鍵が未設定）';
    var sub = _subStripeFind_(email);
    if (!sub) return '未反映（Stripeに対象の定期便が見つかりません）';

    if (action === 'pause') {
      _subStripeCall_('subscriptions/' + sub.id, { 'pause_collection[behavior]': 'void' });
      return '請求を停止しました（' + sub.id + '）';
    }
    if (action === 'resume') {
      _subStripeCall_('subscriptions/' + sub.id, { 'pause_collection': '' });
      return '請求を再開しました（' + sub.id + '）';
    }
    if (action === 'plan') {
      var pid = _subPlanPriceId_(extra);
      if (!pid) return '未反映（プランのPrice IDが見つかりません）';
      var items = (sub.items && sub.items.data) || [];
      if (!items.length) return '未反映（Stripeの明細が取れません）';
      /* いまが隔月の契約なら、プランを変えても隔月のまま（毎月に戻さない） */
      if (_subPriceMonthly_(_subCurPriceId_(sub))) pid = _subPriceEveryOther_(pid) || pid;
      _subStripeCall_('subscriptions/' + sub.id, {
        'items[0][id]': items[0].id, 'items[0][price]': pid, 'proration_behavior': 'none'
      });
      return 'プランを切り替えました（' + pid + '・' + sub.id + '）';
    }
    if (action === 'cancel_now') {
      var res = UrlFetchApp.fetch('https://api.stripe.com/v1/subscriptions/' + sub.id, {
        method: 'delete', headers: { Authorization: 'Bearer ' + cfg('STRIPE_SECRET_KEY') }, muteHttpExceptions: true
      });
      var body = JSON.parse(res.getContentText());
      if (body && body.error) throw new Error(body.error.message);
      return '即時解約しました（' + sub.id + '）';
    }
    if (action === 'cancel_period_end') {
      _subStripeCall_('subscriptions/' + sub.id, { 'cancel_at_period_end': 'true' });
      return '次回のお届けを最後に解約する設定にしました（' + sub.id + '）';
    }
    if (action === 'cycle_every_other' || action === 'cycle_monthly') {
      var cItems = (sub.items && sub.items.data) || [];
      if (!cItems.length) return '未反映（Stripeの明細が取れません）';
      var curId = _subCurPriceId_(sub);
      var toId  = (action === 'cycle_every_other') ? _subPriceEveryOther_(curId) : _subPriceMonthly_(curId);
      if (!toId) {
        return (action === 'cycle_every_other')
          ? '未反映（いまの価格 ' + curId + ' に対応する隔月価格がありません）'
          : '未反映（すでに毎月の請求です）';
      }
      /* 🔴 請求間隔を変えると Stripe は請求サイクルの切り直しを必ず要求する。
         billing_cycle_anchor='unchanged' を渡すと 400
         「Changing plan intervals. There's no way to leave billing cycle unchanged.」
         （2026-09-10 実測）。かといって省略すると"今すぐ"で切り直され、その場で課金されてしまう。
         → いまの期間末を trial_end に渡して、そこを次回請求日として切り直す。
            これなら今日は課金されず、次回はいままでどおりの日、その次から2ヶ月ごとになる。
         extra に月数を渡すと、その分だけ次回請求日を後ろへ送る（隔月変更で次回を休むとき用）。 */
      var cBase = Number(sub.current_period_end || 0);
      if (!cBase) return '未反映（次回請求日が取れません）';
      var cD = new Date(cBase * 1000);
      var cShift = Number(extra) || 0;
      if (cShift) cD.setMonth(cD.getMonth() + cShift);
      var cTs = Math.floor(cD.getTime() / 1000);
      if (cTs <= Math.floor(new Date().getTime() / 1000) + 300) {
        return '未反映（次回請求日が近すぎます。手動でご確認ください）';
      }
      _subStripeCall_('subscriptions/' + sub.id, {
        'items[0][id]': cItems[0].id,
        'items[0][price]': toId,
        'proration_behavior': 'none',
        'trial_end': String(cTs)
      });
      return (action === 'cycle_every_other'
        ? '請求を2ヶ月ごとに切り替えました（次回請求 '
        : '請求を毎月に戻しました（次回請求 ') + _subYmd_(cD) + '・' + toId + '・' + sub.id + '）';
    }
    if (action === 'skip' || action === 'unskip') {
      var base = Number(sub.current_period_end || 0);
      if (!base) return '未反映（次回請求日が取れません）';
      var d = new Date(base * 1000);
      d.setMonth(d.getMonth() + (action === 'unskip' ? -1 : 1));
      var ts = Math.floor(d.getTime() / 1000);
      if (ts <= Math.floor(new Date().getTime() / 1000) + 300) {
        return '未反映（変更後の請求日が近すぎます。手動でご確認ください）';
      }
      _subStripeCall_('subscriptions/' + sub.id, {
        'trial_end': String(ts), 'proration_behavior': 'none'
      });
      return (action === 'unskip' ? '次回請求を1ヶ月まえへ' : '次回請求を1ヶ月あとへ') +
             '（' + _subYmd_(d) + '・' + sub.id + '）';
    }
    return '未反映（不明な操作）';
  } catch (e) {
    return '失敗: ' + (e && e.message ? e.message : e);
  }
}
/* ===== END subscription_stripe_link (auto-managed) ===== */

/* ============================================================
   お支払いリンクの控え（invoice-new.html の「控えに残す」）
   ------------------------------------------------------------
   リンクを発行しただけでは、どこにも何も残らない。中身は全部 URL の
   中に入っているだけで、お客様が申し込むまでは「誰に・いくらで出したか」
   がどこからも追えない（画面を閉じた時点で消える）。
   そこで、発行した時点で控えを1行だけ残す。

   ・注文ではない。発行しただけの段階では、入金・発送・在庫に無関係。
   ・新しいものが一番上（見出しの直下に差し込む）。
   ・同じ請求番号で2回押せば2行になる＝「出し直した」履歴として残す。
   ・お客様が申し込む／払うと、その行の「状況」と「注文番号」が自動で埋まる
     （markInvoiceLink_ を注文の各段から呼ぶ）。目印は URL の rid＝控えID。
   ============================================================ */
var INVOICE_LINK_TAB = '請求リンク';
var INVOICE_LINK_HEADERS = ['日時', '請求番号', 'お客様名', '品目', '請求合計', '税の扱い', '送料',
                            'ひとこと', 'リンク', '状況', '注文番号', '更新日時', '控えID'];

/* 見出しに無い列は右端に足す（既に使っている表を壊さずに列を増やすため） */
function invoiceLinkSheet_() {
  var sh = sheet(INVOICE_LINK_TAB, INVOICE_LINK_HEADERS);
  if (sh.getLastRow() < 1) { sh.appendRow(INVOICE_LINK_HEADERS); sh.setFrozenRows(1); }
  var hdr = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  INVOICE_LINK_HEADERS.forEach(function (name) {
    if (hdr.indexOf(name) === -1) { sh.getRange(1, hdr.length + 1).setValue(name); hdr.push(name); }
  });
  return { sh: sh, hdr: hdr, col: function (name) { return hdr.indexOf(name) + 1; } };
}

function staffInvoiceLinkLog(body) {
  var b = body || {};
  var label = String(b.label || '').slice(0, 80);
  var total = Number(b.total) || 0;
  if (!label || total <= 0) {
    return jsonResponse({ ok: false, error: '品目名と金額が必要です' });
  }

  var t = invoiceLinkSheet_();
  var values = {
    '日時': new Date(),
    '請求番号': String(b.no || '').slice(0, 40),
    'お客様名': String(b.to || '').slice(0, 40),
    '品目': label,
    '請求合計': total,
    '税の扱い': (function () {
      var r = (Number(b.rate) === 10 ? 10 : 8);
      return (b.tax === 'out' ? '税別（+' + r + '%）' : '税込（' + r + '%）');
    })(),
    '送料': Number(b.ship) || 0,
    'ひとこと': String(b.note || '').slice(0, 200),
    'リンク': String(b.url || '').slice(0, 2000),
    '状況': '発行済み（まだ申込なし）',
    '注文番号': '',
    '更新日時': '',
    '控えID': String(b.rid || '').slice(0, 24)
  };

  t.sh.insertRowBefore(2);
  var row = t.hdr.map(function (h) { return Object.prototype.hasOwnProperty.call(values, h) ? values[h] : ''; });
  t.sh.getRange(2, 1, 1, row.length).setValues([row]);
  t.sh.getRange(2, t.col('日時')).setNumberFormat('yyyy/MM/dd HH:mm');
  t.sh.getRange(2, t.col('請求合計')).setNumberFormat('#,##0');
  t.sh.getRange(2, t.col('送料')).setNumberFormat('#,##0');

  log('staff_invoice_link_log', { no: values['請求番号'], total: total, rid: values['控えID'] });
  return jsonResponse({ ok: true, tab: INVOICE_LINK_TAB });
}

/* ------------------------------------------------------------
   控えの行に「どうなったか」を書き戻す
     rid      … 控えID（URL の rid）。これが一番確実な目印。
     no       … 請求番号。控えIDが無い古いリンク用の予備。
     status   … 申込あり（入金待ち）/ 支払済み（カード）/ 入金済み など
     orderNum … 注文番号
   見つからなければ何もしない（注文そのものは絶対に止めない）。
   ------------------------------------------------------------ */
function markInvoiceLink_(rid, no, status, orderNum) {
  try {
    rid = String(rid || '').trim();
    no  = String(no  || '').trim();
    if (!rid && !no) return;
    if (!ss().getSheetByName(INVOICE_LINK_TAB)) return;   /* 控えを一度も残していない運用なら何もしない */

    var t = invoiceLinkSheet_();
    var last = t.sh.getLastRow();
    if (last < 2) return;

    var cRid = t.col('控えID'), cNo = t.col('請求番号');
    var ridCol = t.sh.getRange(2, cRid, last - 1, 1).getValues();
    var noCol  = t.sh.getRange(2, cNo,  last - 1, 1).getValues();

    var target = -1;
    if (rid) {
      for (var i = 0; i < ridCol.length; i++) {
        if (String(ridCol[i][0] || '').trim() === rid) { target = i + 2; break; }
      }
    }
    /* 控えIDが付く前に発行したリンクは請求番号で拾う（新しい行が上なので最初に当たった行＝最新） */
    if (target === -1 && no) {
      for (var j = 0; j < noCol.length; j++) {
        if (String(noCol[j][0] || '').trim() === no) { target = j + 2; break; }
      }
    }
    if (target === -1) return;

    t.sh.getRange(target, t.col('状況')).setValue(status);
    if (orderNum) t.sh.getRange(target, t.col('注文番号')).setValue(orderNum);
    var c = t.sh.getRange(target, t.col('更新日時'));
    c.setValue(new Date());
    c.setNumberFormat('yyyy/MM/dd HH:mm');
  } catch (e) {
    log('mark_invoice_link_error', { rid: rid, no: no, status: status, error: e.message });
  }
}

/* ------------------------------------------------------------
   控えの一覧を管理画面へ返す（新しいものが先頭）。
   表に書いてある文字をそのまま返すだけ＝画面側で解釈し直さない。
   ------------------------------------------------------------ */
function staffInvoiceLinks() {
  if (!ss().getSheetByName(INVOICE_LINK_TAB)) return jsonResponse({ ok: true, links: [] });
  var t = invoiceLinkSheet_();
  var last = t.sh.getLastRow();
  if (last < 2) return jsonResponse({ ok: true, links: [] });

  var rows = t.sh.getRange(2, 1, Math.min(last - 1, 300), t.hdr.length).getValues();
  /* 削除のときに「画面で見ていた行」と「いま表にある行」が同じか照合するため、行番号も返す */
  var ymd = function (v) {
    return (v instanceof Date) ? Utilities.formatDate(v, 'JST', 'yyyy/MM/dd HH:mm') : String(v || '');
  };
  var links = rows.map(function (r, i) {
    var o = {};
    t.hdr.forEach(function (h, k) { o[h] = r[k]; });
    return {
      row: i + 2,
      at: ymd(o['日時']),
      no: String(o['請求番号'] || ''),
      to: String(o['お客様名'] || ''),
      label: String(o['品目'] || ''),
      total: Number(o['請求合計']) || 0,
      tax: String(o['税の扱い'] || ''),
      ship: Number(o['送料']) || 0,
      note: String(o['ひとこと'] || ''),
      url: String(o['リンク'] || ''),
      status: String(o['状況'] || ''),
      order: String(o['注文番号'] || ''),
      updated: ymd(o['更新日時']),
      rid: String(o['控えID'] || '')
    };
  }).filter(function (x) { return x.label || x.no; });

  return jsonResponse({ ok: true, links: links });
}

/* ------------------------------------------------------------
   控えを1行消す（管理画面の「請求 → 一覧」のゴミ箱）
   ------------------------------------------------------------
   🔴 消してよいのは「請求リンク」タブだけ。注文(orders)には一切さわらない。
   🔴 画面を開いてから誰かが新しい控えを足すと行がずれる。行番号だけで消すと
      別の行を消してしまうので、画面で見えていた中身（控えID・品目・合計）が
      その行と一致するときだけ消す。一致しなければ何もせず「開き直して」と返す。
   🔴 消した中身は _logs に残す（間違って消しても内容は追える）。
   ------------------------------------------------------------ */
function staffInvoiceLinkDelete(body) {
  var b = body || {};
  var row = Math.floor(Number(b.row) || 0);
  if (row < 2) return jsonResponse({ ok: false, error: '消す行が分かりません' });
  if (!ss().getSheetByName(INVOICE_LINK_TAB)) return jsonResponse({ ok: false, error: '控えの表がありません' });

  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (e) {}
  try {
    var t = invoiceLinkSheet_();
    if (row > t.sh.getLastRow()) {
      return jsonResponse({ ok: false, error: 'その行はもうありません。一覧を開き直してください。' });
    }
    var vals = t.sh.getRange(row, 1, 1, t.hdr.length).getValues()[0];
    var cur = {};
    t.hdr.forEach(function (h, i) { cur[h] = vals[i]; });

    /* 画面で見ていたものと同じ行かを照合する */
    var sameRid   = String(cur['控えID'] || '').trim() === String(b.rid || '').trim();
    var sameLabel = String(cur['品目'] || '').trim()   === String(b.label || '').trim();
    var sameTotal = (Number(cur['請求合計']) || 0)     === (Number(b.total) || 0);
    if (!(sameRid && sameLabel && sameTotal)) {
      return jsonResponse({ ok: false, error: '一覧が古くなっています。更新してからもう一度お試しください。' });
    }

    log('staff_invoice_link_delete', {
      row: row, rid: cur['控えID'], no: cur['請求番号'], to: cur['お客様名'],
      label: cur['品目'], total: cur['請求合計'], status: cur['状況'], order: cur['注文番号'],
      url: String(cur['リンク'] || '').slice(0, 500)
    });
    t.sh.deleteRow(row);
    return jsonResponse({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

/* 注文の行から控えIDと請求番号を取り出す（列が無い古い行でも落ちない） */
function invoiceRefFromOrderRow_(headers, row) {
  var get = function (name) {
    var i = headers.indexOf(name);
    return i >= 0 ? String(row[i] || '').trim() : '';
  };
  var rid = get('invoice_link_id'), no = get('invoice_no');
  if (!rid && !no) {                       /* 列が無い時代の行は metadata_json から拾う */
    try {
      var m = JSON.parse(get('metadata_json') || '{}');
      rid = String(m.invoice_link_id || '').trim();
      no  = String(m.invoice_no || '').trim();
    } catch (e) {}
  }
  return { rid: rid, no: no };
}
