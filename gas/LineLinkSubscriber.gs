/* =========================================================================
   LineLinkSubscriber.gs  —  旧カート(Shopify / WIX)の定期便のお客様を
                             LINE連携できるようにするための追加分
   作成: 2026-12-09

   【なぜ要るのか】
   マイページの定期便タブは「定期便マスター」タブをメールで引いて表示する。
   ところが連携の入口が「ご注文完了メールに入っている ?e= 付きリンク」しか無く、
   旧カートのお客様にはそのメールが飛ばない＝一生連携できなかった。
   （2026-12-09 実査: 有効22軒のうち連携済みは4軒だけ）

   【ここで足すもの】
   ① line_link_by_contact … 携帯番号 か メールアドレス を1つ受け取って連携する
      お客様の操作は「番号を1回入れて押すだけ」。
      番号→メールの橋渡しは 定期便マスター → 注文 の順に探す。
   ② 友だち追加だけで作られた「中身の無い行(ゴースト行)」の後始末
      これが残っていると line_login が先に拾って「登録済みです」で止まり、
      何度リンクを踏んでも連携されない。

   ⚠ お金・配送には一切触らない。customers タブの line_uid 周りだけ。
   ========================================================================= */

/* お客様が全角で打っても通るようにする（０９０−… / ＠ も吸収） */
function lineLinkNormInput_(v) {
  return String(v == null ? '' : v)
    .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/[\u3000]/g, ' ')
    .replace(/[\u2010-\u2015\u2212\uFF0D]/g, '-')
    .trim();
}

/* 定期便マスターから「携帯番号 → メール」を引く。
   マスターの電話は全角ハイフンや先頭0欠けが混ざるので normPhone_ で正規化して比べる。 */
function subMasterEmailByPhone_(phone) {
  var np = normPhone_(phone);
  if (!np) return '';
  try {
    var sh = ss().getSheetByName('定期便マスター');
    if (!sh) return '';
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return '';
    var h = d[0].map(function (x) { return String(x).trim(); });
    var iTel = h.indexOf('電話'), iMail = h.indexOf('メール'), iState = h.indexOf('状態');
    if (iTel < 0 || iMail < 0) return '';
    var fallback = '';
    for (var i = 1; i < d.length; i++) {
      if (normPhone_(d[i][iTel]) !== np) continue;
      var mail = String(d[i][iMail] || '').trim();
      if (!mail) continue;
      /* 状態=有効 の行を優先。停止の行しか無ければそれを返す（本人確認はできている） */
      if (iState < 0 || String(d[i][iState]).indexOf('有効') >= 0) return mail;
      if (!fallback) fallback = mail;
    }
    return fallback;
  } catch (e) { return ''; }
}

/* 定期便マスターに、そのメールの行があるか（有効・停止を問わない） */
function subMasterHasEmail_(email) {
  var em = custEmailKey_(email);
  if (!em) return false;
  try {
    var sh = ss().getSheetByName('定期便マスター');
    if (!sh) return false;
    var d = sh.getDataRange().getValues();
    if (d.length < 2) return false;
    var iMail = d[0].map(function (x) { return String(x).trim(); }).indexOf('メール');
    if (iMail < 0) return false;
    for (var i = 1; i < d.length; i++) {
      if (custEmailKey_(d[i][iMail]) === em) return true;
    }
    return false;
  } catch (e) { return false; }
}

/* 友だち追加だけで作られた「中身の無い行」から line_uid を外す。
   行は消さない（戻せるようにするため）。外した分は line_link_merge タブに残す。
   keepEmail … 今回ちゃんと連携できた側のメール。この行は絶対に触らない。 */
function lineLinkClearGhosts_(lineUid, keepEmail) {
  if (!lineUid) return 0;
  try {
    var sh = ss().getSheetByName('customers');
    if (!sh) return 0;
    var d = sh.getDataRange().getValues();
    var h = d[0];
    var iUid = h.indexOf('line_uid'), iMail = h.indexOf('email'),
        iPhone = h.indexOf('phone'), iCnt = h.indexOf('order_count'),
        iName = h.indexOf('line_name'), iCid = h.indexOf('customer_id');
    if (iUid < 0) return 0;
    var keep = custEmailKey_(keepEmail);
    var cleared = 0;
    for (var i = 1; i < d.length; i++) {
      if (String(d[i][iUid]) !== String(lineUid)) continue;
      var mail = custEmailKey_(d[i][iMail]);
      if (mail && mail === keep) continue;                 // 連携できた本体はそのまま
      var hasMail  = !!mail;
      var hasPhone = iPhone >= 0 && !!String(d[i][iPhone] || '').trim();
      var hasOrder = iCnt >= 0 && Number(d[i][iCnt] || 0) > 0;
      if (hasMail || hasPhone || hasOrder) continue;       // 中身がある行は触らない
      sh.getRange(i + 1, iUid + 1).setValue('');
      if (iName >= 0) sh.getRange(i + 1, iName + 1).setValue('');
      cleared++;
      try {
        sheet('line_link_merge', ['ts', 'line_uid', 'ghost_customer_id', 'kept_email'])
          .appendRow([new Date(), lineUid, iCid >= 0 ? d[i][iCid] : '', keepEmail || '']);
      } catch (e2) {}
    }
    return cleared;
  } catch (e) { return 0; }
}

/* POST line_link_by_contact { line_uid, display_name, contact }
   contact は 携帯番号 でも メールアドレス でもよい。
   返り値:
     ok:true found:true  … 連携できた（customer / orders 付き）
     ok:true found:false … その番号では見つからなかった（画面で入れ直しを案内する）
*/
function lineLinkByContact(body) {
  if (!body.line_uid) throw new Error('line_uid required');
  var raw = lineLinkNormInput_(body.contact);
  if (!raw) return jsonResponse({ ok: false, error: 'contact required' });

  var email = '';
  var via = '';
  if (raw.indexOf('@') >= 0) {
    email = raw;
    via = 'email';
  } else {
    email = subMasterEmailByPhone_(raw);
    if (email) { via = 'sub_master'; }
    else {
      email = emailByPhone_(raw);
      if (email) via = 'orders';
    }
  }

  if (!email) {
    log('line_link_by_contact_miss', { uid: body.line_uid, contact: raw });
    return jsonResponse({ ok: true, found: false });
  }

  /* 心当たりのあるメールかどうか（無くても会員としては連携する。画面の文言を変えるだけ） */
  var known = (via === 'sub_master' || via === 'orders') ||
              subMasterHasEmail_(email) ||
              (getOrdersByEmail(email) || []).length > 0;

  var res = lineLinkAccount({
    line_uid: body.line_uid,
    display_name: body.display_name || '',
    email: email
  });

  /* lineLinkAccount は jsonResponse を返すので中身を取り出して found/known を足す */
  var payload = {};
  try { payload = JSON.parse(res.getContent()); } catch (e) { payload = { ok: false }; }
  if (!payload.ok) return jsonResponse(payload);

  var cleared = lineLinkClearGhosts_(body.line_uid, email);
  log('line_link_by_contact_ok', { uid: body.line_uid, via: via, cleared: cleared });

  payload.found = true;
  payload.known = known;
  payload.via = via;
  return jsonResponse(payload);
}
