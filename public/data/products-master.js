/* ============================================================
   江田畜産 商品マスター — 単一データソース (Single Source of Truth)
   ------------------------------------------------------------
   このファイルが shop.html / staff.html / subscription.html /
   checkout.html / products.html すべての商品データの正本です。

   ✓ 商品名、価格、容量、説明、画像、SKU、すべてここから読み取る
   ✓ 修正はこのファイルだけ — 他ページは自動で反映
   ✓ window.EDA_PRODUCTS_MASTER に公開（グローバル）

   カテゴリ:
     beef         — 牛肉（標準ライン）
     chicken      — 鶏肉（平飼い・標準）
     chicken-org  — 鶏肉（オーガニック）
     gift         — ギフトボックス
     organic-wgy  — 有機JAS和牛（2026年 解禁予定・予約受付前）
     rice         — エダチク米（自社田・常温便・送料無料の対象外）
   ============================================================ */

(function(global) {
  'use strict';

  const PRODUCTS_MASTER = [
    /* ===== 牛肉 ステーキ系 ===== */
    {
      productId: 'P001', variantId: 'SIRLOIN', sku: 'EDA-SIRLOIN-200',
      stripePriceId: '',
      name: 'サーロインステーキ', variant: '1枚 200g',
      price: 3600, weight: 200, stock: 18, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Sirloin Steak',
      description: 'ロース芯から切り出した一枚。塩のみで、フライパンに 90 秒。日曜の昼食に。',
      images: ['public/images/products/drive/sirloin.jpg']
    },
    {
      productId: 'P002', variantId: 'RED-MEAT', sku: 'EDA-REDMEAT-200',
      stripePriceId: 'price_1TW74lGSkhU1UEciEKMUIbJy',
      name: '赤身ステーキ', variant: '1枚 200g',
      price: 3400, weight: 200, stock: 15, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Red Meat Steak',
      description: 'モモの中心から、繊維の細かい部分だけを。脂が少なく、鉄分が高い。',
      images: ['public/images/products/drive/red-meat.jpg']
    },
    {
      productId: 'P003', variantId: 'CUBE-STEAK', sku: 'EDA-CUBE-200',
      stripePriceId: 'price_1TfvbIGSkhU1UEciDITKBlbx',
      name: 'サイコロステーキ', variant: '1袋 200g',
      price: 1800, weight: 200, stock: 22, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Cube Steak',
      description: 'ひと口大に切り分けたステーキ用の正肉。お弁当や、忙しい平日の夕食に。',
      /* 2026-10-23 一覧(shop.html の CUBE STEAK カード)と写真が違っていたので合わせる */
      images: ['public/images/products/drive/cube-steak-2026.jpg']
    },

    /* ===== 牛肉 スライス・切り落とし ===== */
    {
      productId: 'P004', variantId: 'WAGYU-SLICE', sku: 'EDA-WSLICE-200',
      stripePriceId: 'price_1TW74nGSkhU1UEcibaOeMrwf',
      name: '赤身スライス', variant: '1袋 200g',
      price: 2600, weight: 200, stock: 20, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wagyu Slice',
      description: '後脚の外側「ソトモモ」と前脚の付け根「ウデ」、この2つの部位を使用しています。時期によってどちらかをお届けします。どちらもよく動く部位で、薄く引くと赤身の味がまっすぐ出ます。しゃぶしゃぶ、すき焼きに。',
      images: ['public/images/products/drive/wagyu-slice.jpg']
    },
    {
      productId: 'P005', variantId: 'KIRIOTOSHI', sku: 'EDA-KIRI-200',
      stripePriceId: 'price_1TW74nGSkhU1UEcigrD4ATBJ',
      name: '切り落とし', variant: '1袋 200g',
      price: 1600, weight: 200, stock: 30, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Kiriotoshi',
      description: 'ウデ・肩ロース・ソトモモから取れる切り落とし。煮込み、炒め、丼に。',
      images: ['public/images/products/drive/kiriotoshi-2026.jpg']
    },

    /* ===== 牛肉 焼肉系 ===== */
    {
      productId: 'P006', variantId: 'YAKINIKU-BRISKET', sku: 'EDA-YAKI-200',
      stripePriceId: '',   /* 2026-08-06 ¥1,500→¥1,900。旧Price IDは¥1,500固定で請求されるため外す */
      name: 'バラ焼肉', variant: '1袋 200g',
      price: 1900, weight: 200, stock: 11, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Yakiniku · Brisket',
      description: 'トモバラの中でも「上バラ」を使用。焼肉用にカット。赤身とサシのバランスがよく、多くの方がイメージする「バラ」に近い一袋です。塩で、タレで。',
      /* 2026-08-15 写真差し替え。yakiniku-brisket.jpg は厚切りの霜降りで
         バラ焼肉の実物と違うため、店頭カードが使っている -2026 に統一。
         2026-11-08 再差し替え。黒皿に上バラ8枚の新撮りに統一し、
         まだ旧 yakiniku-brisket.jpg を見ていた定期便・staff・焼肉プレートも
         -2026-11 に寄せた（dead CSS の SENBONSUJI/OUTLET BRISKET/
         YAKINIKU SET/YAKINIKU は別商品の placeholder なので触っていない）。 */
      images: ['public/images/products/drive/yakiniku-brisket-2026-11.jpg']
    },
    {
      productId: 'P007', variantId: 'OFFAL', sku: 'EDA-OFFAL-200',
      stripePriceId: 'price_1TW74pGSkhU1UEcizY8WlJPz',
      name: 'ホルモン', variant: '1袋 200g',
      price: 840, weight: 200, stock: 8, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Offal',
      description: '小腸のみ。下処理済み。もつ鍋に、焼きホルモンに。',
      images: ['public/images/products/drive/offal.jpg']
    },

    /* ===== 牛肉 加工品 ===== */
    {
      productId: 'P008', variantId: 'HAMBURG', sku: 'EDA-HAMBURG-130',
      stripePriceId: 'price_1TW74qGSkhU1UEciphBYGBDO',
      name: 'ハンバーグ', variant: '1個 130g',
      price: 760, weight: 130, stock: 40, temp: '冷凍',
      /* 🛒 まとめ買いの選択肢（商品ページ product.html 用）— 2026-11-15 田崎さん決裁。
         3個入り=5%オフ ¥2,166 ／ 6個入り=10%オフ ¥4,104 の2本立て。
         ⚠️ 旧「2つセット【5%オフ】¥1,444」と「3つセット【10%オフ】¥2,052」は廃止。
            3個が ¥2,052 → ¥2,166 の値上げになる点は田崎さんに説明のうえで指示どおり。
            index.html / shop.html / products.html のカードの data-variants も
            同じ3つに差し替え済み（旧価格が1箇所でも残ると価格が2本立てになる）。
         🔴 t（ラベル）は変えない。GAS の variantUnits が /([2-9])\s*(?:つ|個)\s*セット/ で
            読むので「3つセット」=3口 /「6つセット」=6口 として stock が減る。
         🔴 '1つ' に id を付けない＝カートには product.variantId('HAMBURG') で入り、
            会員限定ページから入れた単品と同じ行にまとまる。
         🔴 お得額（¥114 / ¥456）は product.html が 1つ ¥760 から毎回計算する。
            ここに数字を書かない（実価格とズレた割引を出さないため）。
         🔴 stripePriceId は1個 ¥760 の固定額なので、セットを選ぶと
            createCheckout の ad-hoc price_data 側に乗る。price は触っていない。 */
      variantsLabel: '個数', limitedUnit: '個',
      variants: [
        { t: '1つ',                 p:  760 },
        { t: '3つセット【5%オフ】',  p: 2166, id: 50830191493418 },
        { t: '6つセット【10%オフ】', p: 4104, id: 50830191526186 }
      ],
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wagyu Hamburg',
      description: '和牛 100%。冷凍庫で 6 ヶ月、フライパンで蒸し焼き 8 分。',
      images: ['public/images/products/drive/hamburg.jpg']
    },
    {
      productId: 'P044', variantId: 'HAMBURG-XL', sku: 'EDA-HAMBURG-250',
      name: '特大ハンバーグ', variant: '1個 250g',
      price: 1800, weight: 250, stock: 10, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wagyu Hamburg XL',
      description: '和牛 100%、1個 250g。冷蔵庫で解凍してから、フライパンで蒸し焼き。',
      images: ['public/images/products/drive/hamburg.jpg']
    },

    /* ===== シルバーウィーク大皿セット (2026-09-14 新設・9/20 23:59 まで) =====
       9/19(土)〜9/23(水)の5連休向け。和牛5種を各200g・計1.0kg にまとめ、
       送料込み ¥11,000 で出す。単品合計 ¥12,200 ＋ 送料 ¥1,100 ＝ ¥13,300 相当。
       🧩 components(BOM) は必須。これが無いとセットが売れても5品の在庫が減らず、
          売り切れていても注文が通る。
       🔴 総数(20セット)は表示に出さない。出すのは「残り◯セット」だけ(2026-08-31 たろ指示)。
          単品と在庫を共有しているので「全部で◯セット」という決まった数が存在しない。
          limitedTotal は限定品の仕組み(締切・残数表示・自動消滅)を有効にする
          スイッチとして 0 より大きい値が要るだけで、表示には使われない。
       🚚 送料無料は products シートの freeShip 列(TRUE)が正。小計 ¥11,000 は
          既存のしきい値でも送料0になるが、しきい値を変えても崩れないようフラグも立てる。
       ⏰ limitedSoldOutAt = 9/20 23:59 で購入停止(完売表示)、
          limitedUntil = 9/22 12:00 でカードごと自動で消える。 */
    {
      productId: 'P047', variantId: 'SW-OOZARA-SET', sku: 'EDA-SW-OOZARA-SET',
      stripePriceId: '',
      name: 'シルバーウィーク大皿セット', variant: '和牛5種 各200g・計1.0kg',
      /* stock は applyBomStock が構成品から作り直す。ここは取得失敗時の目安 */
      price: 11000, listPrice: 12200, weight: 1000, stock: 20, temp: '冷凍',
      published: true,
      components: [
        { name: '霜降スライス', qty: 1 },
        { name: '赤身スライス', qty: 1 },
        { name: '切り落とし',   qty: 1 },
        { name: 'バラ焼肉',     qty: 1 },
        { name: '赤身焼肉',     qty: 1 }
      ],
      limitedTotal: 20,         /* 表示には出ない。限定品の仕組みを有効にするだけ */
      limitedSoldOutAt: '2026/09/20 23:59',
      limitedUntil: '2026/09/22 12:00',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Silver Week Set',
      description: '霜降スライス・赤身スライス・切り落とし・バラ焼肉・赤身焼肉を各200g、合計1.0kg。すき焼き、しゃぶしゃぶ、焼肉、牛丼。連休のあいだ何日か分をこれ1つで。送料込みでお届けします。',
      images: ['public/images/products/drive/sw-oozara-set.jpg']
    },
    /* ===== はじめてセット (2026-09-08 新設) =====
       全購入者42人の「初めてのご注文」に何が入っていたかを数えて、上位4品で組んだ。
       サイコロステーキ11人 / 切り落とし8人 / バラ焼肉7人 / 赤身スライス7人。
       説明文の「いちばん多く選ばれている」はこの実測が根拠で、盛った数字ではない。
       🧩 components(BOM) は必須。これが無いとセットが売れても4品の在庫が減らず、
          売り切れていても注文が通る(P031と同じ設計)。
       🔴 単品合計 ¥7,900 と同額。値引きではなく「選ぶ手間を省いたセット」として出す。 */
    {
      productId: 'P046', variantId: 'YAKINIKU-SET', sku: 'EDA-YAKINIKU-SET',
      stripePriceId: '',
      name: '焼肉セット', variant: '赤身焼肉200g×2 + バラ焼肉200g×1',
      /* stock は products シートのライブ在庫で上書きされ、さらに components から
         「あと何セット作れるか」に再計算される (products-loader.js の applyBomStock)。
         ここは取得失敗時のフォールバック。 */
      price: 6500, weight: 600, stock: 39, temp: '冷凍',
      published: true,
      /* BOM。本番DBの components 列と同じ内容。
         はじめてセット(P045)ともバラ焼肉を共有しているので、
         どちらが売れても両方の「作れる数」が減る。 */
      components: [
        { name: '赤身焼肉', qty: 2 },
        { name: 'バラ焼肉', qty: 1 }
      ],
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Yakiniku Set',
      /* 定価（取り消し線）は出さない（2026-09-10 田崎さん決定）。
         実測: 値引き10%以下の5商品は295閲覧でカート2件、取り消し線の有無では差が出ない。
         今回は単品合計¥6,700に対し3%引きなので、併記すると「たった200円」に見える。 */
      description: '赤身焼肉200g×2とバラ焼肉200g×1の3袋セット、合計600g。赤身の噛みごたえを主役に、バラの脂で味を締める。焼いて分け合う日に。',
      images: ['public/images/products/drive/yakiniku-set-2.jpg']
    },
    {
      productId: 'P045', variantId: 'NINKI-4SET', sku: 'EDA-NINKI-4SET',
      stripePriceId: '',
      name: 'はじめてセット', variant: '4品 各200g・計800g',
      price: 7900, weight: 800, stock: 4, temp: '冷凍',
      published: true,
      components: [
        { name: '赤身スライス',     qty: 1 },
        { name: 'バラ焼肉',         qty: 1 },
        { name: 'サイコロステーキ', qty: 1 },
        { name: '切り落とし',       qty: 1 }
      ],
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Hajimete Set',
      description: '初めてのご注文でいちばん多く選ばれている4品を、そのまま1つにまとめました。赤身スライス200g／バラ焼肉200g／サイコロステーキ200g／切り落とし200gの計800g。焼く・炒める・煮る、どれもこれ1つで揃います。迷ったらこれを選んでください。',
      images: ['public/images/products/drive/hajimete-set.jpg']
    },
    {
      productId: 'P009', variantId: 'ROAST-BEEF', sku: 'EDA-ROAST-300',
      stripePriceId: 'price_1Tcbx9GSkhU1UEcik9aUn4RT',
      name: 'ローストビーフ', variant: '1袋 300g',
      /* 2026-12-11 田崎さん指示「ローストビーフ全部売り切れにしといて」。
         在庫0＋予約も受けない＝カードは「在庫切れ」でボタンが止まる。
         noPreorder を書かないと preorder.js が「今日+9日」で予約を受けてしまう。
         再開するときは stock を戻し、noPreorder を外す（本番 products シートも同時に）。 */
      price: 7400, weight: 300, stock: 0, noPreorder: 'TRUE', temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Roast Beef',
      description: '赤身を低温でロースト。解凍して、薄く切る。会の前菜に。',
      images: ['public/images/products/drive/thin-roast.jpg']
    },
    {
      productId: 'P010', variantId: 'RAW-HAM', sku: 'EDA-RAWHAM-40',
      stripePriceId: 'price_1TW74rGSkhU1UEcidTIwRPd5',
      name: '生ハム', variant: '40g',
      price: 1250, weight: 40, stock: 14, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Raw Ham',
      description: '赤身を低温で長時間熟成。豚とは異なる、和牛だけの深み。ワインの夕べに。',
      images: ['public/images/products/drive/raw-ham.jpg']
    },
    {
      productId: 'P010B', variantId: 'WAGYU-MINCED', sku: 'EDA-WGYMINCED-200',
      stripePriceId: 'price_1TW74sGSkhU1UEci63HCdIsL',
      name: 'ミンチ', variant: '1袋 200g',
      price: 1350, weight: 200, stock: 14, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wagyu Minced',
      description: '和牛 100% の粗挽き。ハンバーグ、ボロネーゼ、キーマカレーに。',
      images: ['public/images/products/drive/minced.jpg']
    },

    /* ===== 新商品 2026-07 (Stripe Price ID は友輝側で発行後に記入) ===== */
    /* ミスジステーキ (P023)
       🔴 商品一覧(shop.html / products.html)には出さない。PDP直リンクと
          公式LINE会員限定ページ(line-members.html)だけで売る (2026-08-28 ryotaro確定)。
       2026-08-31: 本日限定の食べ比べ2種(P039/P040)が BOM でこの在庫を共有する。
       セットが売れるとここの stock が減り、セット側の「残り◯セット」も
       構成品から計算し直されるので連動する。だから在庫は分けない。 */
    {
      productId: 'P023', variantId: 'MISUJI-STEAK', sku: 'EDA-MISUJI-150',
      stripePriceId: '',
      name: 'ミスジステーキ', variant: '1枚 150g',
      price: 3500, weight: 150, stock: 7, temp: '冷凍',
      /* 🛒 まとめ買いの選択肢（商品ページ product.html 用）— 2026-11-15 田崎さん指示。
         会員限定ページ(line-members.html)の一覧からセットを外した代わりに、
         ここで買えるようにする。価格・セット構成は会員限定ページと同じ値をそのまま使う。
         🔴 t（ラベル）は会員限定ページの variants[].t と1文字も変えない。
            GAS の variantUnits が「2つセット」「3つセット」を読んで ×2 / ×3 で
            在庫を減らす。表記を変えると ×1 でしか減らず売り越す。
         🔴 '1つ' に id を持たせない＝カートには product.variantId('MISUJI-STEAK')で入る。
            会員限定ページから入れた単品と同じ行にまとまる。
         🔴 listPrice は取り消し線の比較に使う単品価格。price(3500) と同額なので
            1つを選んだときは取り消し線が出ない（listPrice > price が成立しない）。 */
      listPrice: 3500, compareName: 'ミスジステーキ', limitedUnit: '枚',
      variantsLabel: '枚数',
      variants: [
        { t: '1つ',                 p: 3500 },
        { t: '2つセット【5%オフ】',  p: 6650, id: 50831003500202 },
        { t: '3つセット【10%オフ】', p: 9450, id: 50831003500203 }
      ],
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Misuji Steak',
      description: '肩甲骨の内側の希少部位。細かなサシと赤身の旨みが同居。厚めのレア焼きで。',
      images: ['public/images/products/drive/misuji-steak.jpg']
    },
    {
      productId: 'P032', variantId: 'HIRE-CUBE', sku: 'EDA-HIRECUBE-200',
      /* 🚫 予約を受けない: 入荷未定（2026-09-24 田崎さん指示で予約停止） */
      noPreorder: 'TRUE',
      stripePriceId: '',
      name: 'ヒレサイコロステーキ', variant: '1袋 200g',
      price: 2500, weight: 200, stock: 3, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Fillet Steak Cubes',
      description: '一頭から約3%だけのヒレを、ステーキにできない部分までサイコロカットに。希少部位を気軽に。',
      images: []
    },
    {
      productId: 'P024', variantId: 'HIRE-STEAK', sku: 'EDA-HIRE-150',
      /* 🚫 予約を受けない: 入荷未定（2026-09-24 田崎さん指示で予約停止） */
      noPreorder: 'TRUE',
      stripePriceId: '',
      /* 2026-08-31 田崎さん確認: 1枚は150g（200g表記が誤り）。商品コードEDA-HIRE-150とも一致。
         ギフト【松】450g＝3枚 の内訳とも合う。価格¥4,750は据え置き。 */
      name: 'ヒレステーキ', variant: '1枚 150g',
      price: 4750, weight: 150, stock: 16, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Fillet Steak',
      description: '一頭から約3%だけの、最もやわらかい部位。記念日の一枚に。',
      images: ['public/images/products/drive/hire-steak.jpg']
    },
    {
      productId: 'P025', variantId: 'AKAMI-YAKINIKU', sku: 'EDA-AKAYAKI-200',
      stripePriceId: '',
      name: '赤身焼肉', variant: '1袋 200g',
      price: 2400, weight: 200, stock: 20, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Red Meat Yakiniku',
      description: 'ウデの赤身を焼肉用にカット。脂は控えめ、噛むほどに肉の味が濃い。',
      images: ['public/images/products/drive/akami-yakiniku.jpg']
    },
    {
      productId: 'P026', variantId: 'SHIMOFURI-SLICE', sku: 'EDA-SHIMOSLICE-200',
      stripePriceId: '',
      name: '霜降スライス', variant: '1袋 200g',
      price: 3700, weight: 200, stock: 44, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Marbled Slice',
      description: '霜降り部分を薄切りに。すき焼き・しゃぶしゃぶで脂の甘みがだしに溶ける。',
      images: ['public/images/products/drive/shimofuri-slice.jpg']
    },
    {
      productId: 'P062', variantId: 'SHIMOFURI-YAKINIKU', sku: 'EDA-SHIMOYAKI-200',
      stripePriceId: '',
      name: '霜降り焼肉', variant: '1袋 200g',
      price: 2600, weight: 200, stock: 13, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Marbled Yakiniku',
      description: 'リブロースを焼肉用にカット。サシがよく入った霜降りで、焼くと脂が甘く溶けます。',
      images: ['public/images/products/drive/shimofuri-yakiniku.jpg']
    },

    /* ===== 鶏肉 平飼い（標準）— 200g パック ===== */
    {
      productId: 'P011', variantId: 'CHK-BREAST', sku: 'EDA-CHK-BREAST-200',
      stripePriceId: 'price_1TccuZGSkhU1UEciW3KDATtw',
      name: '平飼い鶏 ムネ', variant: '1袋 200g',
      price: 920, weight: 200, stock: 20, temp: '冷凍',
      category: 'chicken', categoryLabel: '鶏肉', tagEn: 'Chicken · Breast',
      description: '大分県・無投薬の平飼い農家のもの。低脂肪・高タンパク。サラダチキン、バンバンジーに。',
      images: ['public/images/products/drive/chicken-breast.jpg']
    },
    {
      productId: 'P012', variantId: 'CHK-THIGH', sku: 'EDA-CHK-THIGH-200',
      stripePriceId: 'price_1TccurGSkhU1UEciMqEddsVz',
      name: '平飼い鶏 モモ', variant: '1袋 200g',
      price: 980, weight: 200, stock: 24, temp: '冷凍',
      category: 'chicken', categoryLabel: '鶏肉', tagEn: 'Chicken · Thigh',
      description: '大分県・無投薬の平飼い農家のもの。照り焼き、唐揚げ、煮込みまで。',
      images: ['public/images/products/drive/chicken-thigh.jpg']
    },
    {
      productId: 'P013', variantId: 'CHK-MINCED', sku: 'EDA-CHK-MINCED-200',
      stripePriceId: 'price_1Tccv0GSkhU1UEcils0CrikT',
      name: '平飼い鶏 ミンチ', variant: '1袋 200g',
      price: 800, weight: 200, stock: 16, temp: '冷凍',
      category: 'chicken', categoryLabel: '鶏肉', tagEn: 'Chicken · Minced',
      description: '大分県・無投薬の平飼い農家のもの。つくね、そぼろ、鶏団子鍋に。',
      images: ['public/images/products/drive/chicken-minced.jpg']
    },

    /* ===== 平飼い鶏肉セット (P048・2026-09-20 新設) =====
       鶏モモ1袋 + 鶏ムネ1袋。単品合計 ¥1,900 → ¥1,780（5.3%オフ）。
       価格の根拠：実売50注文を価格帯で見ると ¥1,500〜1,999 が注文の46%に入る最強帯。
       値引き率は「5〜7%まで」が実績（6.5%オフの肉の日セットだけが売れ、10%以上は0〜1個）。
       まとめ買いは Shopify 時代に鶏の全商品で「2つ5%オフ / 3つ10%オフ」が効いていたので同じ形。
       🧩 components(BOM) 必須。無いとセットが売れてもモモ/ムネの在庫が減らない。
       🔴 2026-11-29 時点の実値（本番DB products / GAS public_catalog で確認）:
          平飼い鶏は供給が戻っていて販売中。ムネ(P011) stock 26・モモ(P012) stock 12・
          ミンチ(P013) stock 0、3品とも published=TRUE。モモは 2026-11-29 まで毎週売れている。
          このセット(P048)だけが published=FALSE / stock 0 で伏せたまま＝セットとして
          出す判断が未了なだけで、供給の問題ではない。
          出すときは products シートの published を TRUE にして stock を入れるだけ。
          （以前ここに書いてあった「2026-09 熊本の災害で鶏の供給停止」は解消済み。
            そもそも平飼い鶏の産地は大分県。）
       画像は 2026-09-20 に田崎さんからもらったもの（chicken-set.jpg）。 */
    {
      productId: 'P048', variantId: 'CHK-SET', sku: 'EDA-CHK-SET',
      stripePriceId: '',
      name: '平飼い鶏肉セット', variant: '鶏モモ200g ＋ 鶏ムネ200g 計400g',
      /* stock は applyBomStock が構成品から作り直す。ここは取得失敗時の目安 */
      price: 1780, listPrice: 1900, weight: 400, stock: 0, temp: '冷凍',
      published: false,
      components: [
        { name: '平飼い鶏 モモ', qty: 1 },
        { name: '平飼い鶏 ムネ', qty: 1 }
      ],
      category: 'chicken', categoryLabel: '鶏肉', tagEn: 'Free-range Chicken Set',
      description: '大分県・無投薬の平飼い鶏を、モモとムネで1袋ずつ。照り焼き・唐揚げにモモ、サラダチキン・バンバンジーにムネ。単品で買うと ¥1,900 → ¥1,780。',
      images: ['public/images/products/drive/chicken-set.jpg']
    },

    /* ===== 鶏肉 オーガニック（プレミアム）— 200g パック ===== */
    {
      productId: 'P014', variantId: 'ORG-CHK-BREAST', sku: 'EDA-ORG-CHK-BREAST-200',
      /* 🚫 予約を受けない: 入荷未定（有機JAS鶏は 2026-11-29 時点でも stock 0 / published=FALSE。
         平飼い鶏の供給は戻っているが、有機ラインの入荷は未定） */
      noPreorder: 'TRUE',
      stripePriceId: 'price_1Tccv8GSkhU1UEciIJRR3EgR',
      name: 'オーガニックチキン ムネ', variant: '1袋 200g',
      price: 2760, weight: 200, stock: 6, temp: '冷凍',
      category: 'chicken-org', categoryLabel: '鶏肉', tagEn: 'Organic · Breast',
      isOrganic: true,
      description: '千葉県・有機 JAS 認証相当の無農薬飼料、無投薬。提携農家から、月に少量だけ。',
      images: ['public/images/products/drive/chicken-breast.jpg']
    },
    {
      productId: 'P015', variantId: 'ORG-CHK-THIGH', sku: 'EDA-ORG-CHK-THIGH-200',
      /* 🚫 予約を受けない: 入荷未定（有機JAS鶏は 2026-11-29 時点でも stock 0 / published=FALSE。
         平飼い鶏の供給は戻っているが、有機ラインの入荷は未定） */
      noPreorder: 'TRUE',
      stripePriceId: 'price_1TccvFGSkhU1UEcieBG9ameg',
      name: 'オーガニックチキン モモ', variant: '1袋 200g',
      price: 2940, weight: 200, stock: 6, temp: '冷凍',
      category: 'chicken-org', categoryLabel: '鶏肉', tagEn: 'Organic · Thigh',
      isOrganic: true,
      description: '千葉県・有機 JAS 認証相当の無農薬飼料、無投薬。提携農家から、月に少量だけ。',
      images: ['public/images/products/drive/chicken-thigh.jpg']
    },
    {
      productId: 'P016', variantId: 'ORG-CHK-MINCED', sku: 'EDA-ORG-CHK-MINCED-200',
      /* 🚫 予約を受けない: 入荷未定（有機JAS鶏は 2026-11-29 時点でも stock 0 / published=FALSE。
         平飼い鶏の供給は戻っているが、有機ラインの入荷は未定） */
      noPreorder: 'TRUE',
      stripePriceId: 'price_1TccvLGSkhU1UEciMdkgzxet',
      name: 'オーガニックチキン ミンチ', variant: '1袋 200g',
      price: 2400, weight: 200, stock: 5, temp: '冷凍',
      category: 'chicken-org', categoryLabel: '鶏肉', tagEn: 'Organic · Minced',
      isOrganic: true,
      description: '千葉県・有機 JAS 認証相当の無農薬飼料、無投薬。離乳食、つくねに。',
      images: ['public/images/products/drive/chicken-minced.jpg']
    },

    /* ===== ギフトボックス（送料込み・税込） ===== */
    {
      productId: 'P017', variantId: 'GIFT-MATSU', sku: 'EDA-GIFT-MATSU-450',
      /* 🚫 予約を受けない: 中身のヒレステーキ(P024)が入荷未定のため作れない（2026-09-24 田崎さん指示）。
         公開はするが在庫0のあいだは「売り切れ」で止める。 */
      noPreorder: 'TRUE',
      stripePriceId: 'price_1TcbwYGSkhU1UEciMRd5Kyu2',
      name: 'ヒレステーキ ギフト【松】', variant: '450g',
      price: 12900, weight: 450, stock: 10, temp: '冷凍',
      category: 'gift', categoryLabel: 'ギフト', tagEn: 'Gift · MATSU',
      description: '希少部位のヒレ、450g。脂が少なく、繊維がきめ細かい。大切な方への一品に。',
      images: ['public/images/products/drive/fillet.jpg']
    },
    {
      productId: 'P018', variantId: 'GIFT-TAKE', sku: 'EDA-GIFT-TAKE-750',
      stripePriceId: 'price_1TcbwhGSkhU1UEciSyTKt2YQ',
      name: '赤身ステーキ ギフト【竹】', variant: '750g',
      price: 11000, weight: 750, stock: 12, temp: '冷凍',
      category: 'gift', categoryLabel: 'ギフト', tagEn: 'Gift · TAKE',
      description: '赤身ステーキを 750g。脂が少なく、鉄分が高い。健康を気遣う方への贈り物に。',
      images: ['public/images/products/drive/red-meat.jpg']
    },
    {
      productId: 'P019', variantId: 'GIFT-UME', sku: 'EDA-GIFT-UME-650',
      stripePriceId: 'price_1TcbwoGSkhU1UEciEiu3ymJ0',
      name: '和牛ハンバーグ ギフト【梅】', variant: '5個 / 130g×5',
      price: 5500, weight: 650, stock: 18, temp: '冷凍',
      category: 'gift', categoryLabel: 'ギフト', tagEn: 'Gift · UME',
      description: '和牛 100% のハンバーグを 5 個。ご家庭への手土産に。',
      images: ['public/images/products/drive/hamburg.jpg']
    },

    /* ===== 有機JAS 黒毛和牛（2026年 解禁予定・予約受付前） ===== */
    {
      productId: 'P020', variantId: 'ORG-WAGYU-SIRLOIN', sku: 'EDA-ORG-WGY-SIRLOIN',
      name: '有機JAS サーロイン', variant: '— —',
      price: 0, weight: 0, stock: 0, temp: '冷凍',
      category: 'organic-wgy', categoryLabel: '有機和牛', tagEn: 'Organic · Sirloin',
      isOrganic: true, comingSoon: true,
      description: '世界初の有機JAS認証 黒毛和牛サーロイン。月間20頭限定出荷。',
      images: []
    },
    {
      productId: 'P021', variantId: 'ORG-WAGYU-RIBEYE', sku: 'EDA-ORG-WGY-RIBEYE',
      name: '有機JAS リブアイ', variant: '— —',
      price: 0, weight: 0, stock: 0, temp: '冷凍',
      category: 'organic-wgy', categoryLabel: '有機和牛', tagEn: 'Organic · Ribeye',
      isOrganic: true, comingSoon: true,
      description: '2026年 解禁予定。霜降りと赤身の絶妙なバランス。希少な有機リブアイ。',
      images: []
    },
    {
      productId: 'P022', variantId: 'ORG-WAGYU-FILLET', sku: 'EDA-ORG-WGY-FILLET',
      name: '有機JAS ヒレ', variant: '— —',
      price: 0, weight: 0, stock: 0, temp: '冷凍',
      category: 'organic-wgy', categoryLabel: '有機和牛', tagEn: 'Organic · Fillet',
      isOrganic: true, comingSoon: true,
      description: '希少部位のヒレ、有機JAS認証。当牧場を代表する一品。',
      images: []
    },

    /* ===== 肉の日限定セット（2026-08-27〜08-30 / 8/29 焼肉の日） ===== */
    {
      productId: 'P027', variantId: 'NIKUNOHI-SET', sku: 'EDA-NIKUNOHI-SET',
      stripePriceId: '',
      name: '肉の日限定セット', variant: '赤身焼肉200g×1 + バラ焼肉200g×2',
      /* stock は GAS(products シート)のライブ在庫で上書きされる。ここは取得失敗時のフォールバック。
         2026-08-27 たろ指示で 15→30セットに拡大（赤身焼肉の入荷を受けて）。
         30セットには赤身焼肉30袋・バラ焼肉60袋が要る。上限の管理は
         products シートの stock 側で行う（ここは取得失敗時のフォールバック）。 */
      price: 5800, weight: 600, stock: 30, temp: '冷凍',
      /* BOM。本番DBの components 列と gas/Code.gs の PRODUCT_BOM に同じ内容がある。
         フロントはこれを使って「あと何セット作れるか」を出す
         (products-loader.js の applyBomStock)。セット行の stock は減らないため。 */
      components: [
        { name: '赤身焼肉', qty: 1 },
        { name: 'バラ焼肉', qty: 2 }
      ],
      /* 限定品カウント (public/js/limited-stock.js)。ここが限定設定の正。
         2026-08-30 たろ指示で「販売停止」と「掲示終了」を分けた。
         8/30(日)23:59 で買えなくし、告知は 8/31(月)18:00 まで残す。 */
      limitedTotal: 30,
      limitedSoldOutAt: '2026/08/30 23:59',   /* これ以降＝販売停止＋「完売しました」（表示は残る） */
      limitedUntil:     '2026/08/31 18:00',   /* これ以降＝バナー・タブ・カードごと消える */
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Nikunohi Set',
      limitedTag: 'nikunohi', listPrice: 6200,
      description: '赤身焼肉200g×1とバラ焼肉200g×2の3袋セット、合計600g。8月29日の焼肉の日にあわせた特別価格。',
      images: ['public/images/products/drive/yakiniku-set-2.jpg']
    },

    /* ===== イチボステーキ 3日間 数量限定 (2026-08-03〜08-05) ===== */
    {
      productId: 'P028', variantId: 'ICHIBO-STEAK', sku: 'EDA-ICHIBO-200',
      stripePriceId: '',
      name: 'イチボステーキ', variant: '1枚 200g',
      /* price / stock は GAS(products シート)のライブ値で上書きされる。ここは取得失敗時のフォールバック */
      price: 3800, weight: 200, stock: 9, temp: '冷凍',
      /* 限定品カウント (public/js/limited-stock.js)。
         limitedStartAt を過ぎるまでは表示も購入もされない＝「3日から販売開始」を自動化。
         普段は企業向け(B2B)の希少部位。今回だけ在庫が回った単発の数量限定。 */
      limitedTotal: 20,
      limitedStartAt:   '2026/08/03 17:30',   /* 17:30に自動で購入可＆「残り◯」表示へ。それまでは「発売予定」 */
      limitedSoldOutAt: '2026/08/04 23:59',   /* 2026-08-05 たろ指示で即非表示（過去日にして掲示を消す） */
      limitedUntil:     '2026/08/04 23:59',   /* これ以降＝バナー・タブ・カードごと消える（前倒し終了） */
      limitedUnit: '枚',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Ichibo Steak',
      description: 'サーロインに続く、尻の一枚。赤身のうまみに、ほどよい霜降り。塩で、ステーキに。',
      images: ['public/images/products/drive/ichibo-steak.jpg']
    },

    /* ===== 訳あり 焼肉2種セット (〜2026-08-07 23:59 数量限定) ===== */
    {
      productId: 'P030', variantId: 'WAKEARI-YAKINIKU-2', sku: 'EDA-WAKEARI-YAKINIKU',
      stripePriceId: '',
      name: '訳あり 焼肉2種セット', variant: '赤身焼肉200g + バラ焼肉200g',
      price: 3870, weight: 400, stock: 20, temp: '冷凍',
      published: false,
      /* 🧩 中身(BOM)。本番DBの components 列が正で、ここは取得失敗時のフォールバック。
         これが無いとセットが売れても赤身焼肉・バラ焼肉の在庫が減らず、
         売り切れていても注文が通る(2026-08-31 登録)。 */
      components: [
        { name: '赤身焼肉', qty: 1 },
        { name: 'バラ焼肉', qty: 1 }
      ],   /* 公開はスタッフが products シートの published=TRUE で。まだ非公開 */
      /* 限定品カウント (public/js/limited-stock.js)。残数=在庫−カート確保で自動。 */
      limitedTotal: 20,
      limitedSoldOutAt: '2026/08/07 23:59',   /* これ以降＝販売停止＋「完売しました」 */
      limitedUntil:     '2026/08/07 23:59',   /* これ以降＝バナー・タブ・カードごと消える */
      limitedUnit: 'セット',
      listPrice: 4300,                         /* 定価（単品合計）。限定価格 3,870 との対比表示用 */
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Yakiniku Set',
      description: '冷凍焼けにより表面が黒っぽく変色しています。見た目のぶんだけお得にしました。赤身焼肉200g＋バラ焼肉200gの計400g。ご家庭の焼肉・BBQに。牛脂つき。※画像はイメージです。',
      images: ['public/images/products/drive/wakeari-yakiniku-set.jpg']
    },

    /* ===== 訳あり スライス2種セット (〜2026-08-07 23:59 数量限定) ===== */
    {
      productId: 'P031', variantId: 'WAKEARI-SLICE-2', sku: 'EDA-WAKEARI-SLICE',
      stripePriceId: '',
      name: '訳あり スライス2種セット', variant: '霜降スライス200g + 切り落とし200g',
      price: 4770, weight: 400, stock: 20, temp: '冷凍',
      published: false,
      /* 🧩 中身(BOM)。本番DBの components 列が正で、ここは取得失敗時のフォールバック。
         これが無いとセットが売れても霜降スライス・切り落としの在庫が減らず、
         売り切れていても注文が通る(2026-08-31 登録)。 */
      components: [
        { name: '霜降スライス', qty: 1 },
        { name: '切り落とし', qty: 1 }
      ],
      limitedTotal: 20,
      limitedSoldOutAt: '2026/08/07 23:59',
      limitedUntil:     '2026/08/07 23:59',
      limitedUnit: 'セット',
      listPrice: 5300,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Slice Set',
      description: '冷凍焼けにより表面が黒っぽく変色しています。見た目のぶんだけお得にしました。霜降スライス200g＋切り落とし200gの計400g。すき焼き・しゃぶしゃぶ・普段の炒め物に。牛脂つき。※画像はイメージです。',
      images: ['public/images/products/drive/wakeari-slice-set.jpg']
    },

    /* ===== カメノコ焼肉 / シンシン焼肉 (2026-09-06 20:00 販売開始・数量限定) =====
       シンタマ(マル)を4分割した希少部位。公式LINEの配信に合わせて 9/6(日) 20:00 に自動解禁。
       limitedStartAt を過ぎるまでカード・PDPともに「発売予定」で購入不可。
       限定期限は設けず、在庫が尽きたら通常どおり売り切れ表示になる。
       🔴 同じ肉で 2種セット(P037) も売る。セットは products シートの components
          (BOM) で カメノコ1 + シンシン1 に展開されるため、セットが売れると
          この単品の在庫が自動で減る＝二重販売しない。だから在庫は取り分けず、
          カメノコ8袋 / シンシン6袋 を単品とセットで共有する
          (2026-08-30 ryotaro判断・案2)。
       🔴 components を消すとセットが単品在庫を引かなくなり、売り越す。 */
    {
      productId: 'P035', variantId: 'KAMENOKO-YAKINIKU', sku: 'EDA-KAMENOKO-200',
      stripePriceId: '',
      name: 'カメノコ焼肉', variant: '1袋 200g',
      /* price / stock は GAS(products シート)のライブ値で上書きされる。ここはフォールバック */
      price: 2700, weight: 200, stock: 8, temp: '冷凍',
      limitedTotal: 8,
      limitedStartAt: '2026/09/06 20:00',
      /* 2026-10-23 田崎さん指示で店頭から非表示。limitedUntil が過去なので
         data-limited-scope で囲ったカード・バナーが全部自動で消え、購入もできない。
         再開するときはこの1行を消すか、日付を未来にするだけでよい。 */
      limitedUntil: '2026/10/23 00:00',
      limitedUnit: '袋',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Kamenoko Yakiniku',
      description: 'モモの中のシンタマを4つに分けたうちの一つ。きめが細かく脂は控えめ。焼肉用にカットしました。',
      images: ['public/images/products/drive/kamenoko-yakiniku.jpg']
    },
    {
      productId: 'P036', variantId: 'SHINSHIN-YAKINIKU', sku: 'EDA-SHINSHIN-200',
      stripePriceId: '',
      name: 'シンシン焼肉', variant: '1袋 200g',
      price: 2700, weight: 200, stock: 6, temp: '冷凍',
      limitedTotal: 6,
      limitedStartAt: '2026/09/06 20:00',
      /* 2026-10-23 田崎さん指示で店頭から非表示。limitedUntil が過去なので
         data-limited-scope で囲ったカード・バナーが全部自動で消え、購入もできない。
         再開するときはこの1行を消すか、日付を未来にするだけでよい。 */
      limitedUntil: '2026/10/23 00:00',
      limitedUnit: '袋',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Shinshin Yakiniku',
      description: 'シンタマの芯にあたる部位。1頭からわずかしか取れず、赤身のきめが細かくやわらかい。焼肉用にカットしました。',
      images: ['public/images/products/drive/shinshin-yakiniku.jpg']
    },

    /* ===== カメノコ・シンシン焼肉セット (2026-09-06 20:00 販売開始・数量限定) =====
       カメノコ200g + シンシン200g の2種セット。定価¥5,400 → ¥4,860 (10%オフ)。
       🔴 在庫は本番DBの components (BOM) で カメノコ1 + シンシン1 に展開される。
          セット行そのものの stock は GAS 側で減らないので、フロントは
          products-loader.js の applyBomStock が構成品から
            min(カメノコ, シンシン) ＝ あと何セット作れるか
          を計算して stock を置き換える。これで「残り◯セット」も「在庫切れ」も
          カートボタンの停止も、構成品の実在庫に追従する。
          → 下の components を消すと計算できなくなり、また止まった数字に戻る。
       🔴 「◯セット限定」の総数は出さない。出すのは「残り◯セット」だけ
          (2026-08-31 たろ指示)。単品と在庫を共有しているので「全部で◯セット」
          という決まった数が存在せず、総数を書くと在庫と食い違うため。
          下の limitedTotal は表示には使われない。限定品の仕組み(発売前の予告・
          締切・残数表示)を有効にするスイッチとして 0 より大きい値が要るだけ。
          総数バッジの抑止は limited-stock.js が components の有無で自動判定する。
       会員限定ページ(line-members.html)にも同じ商品を載せている。name は在庫減算と
       決済の突合キーなので、両方で完全一致させること。 */
    {
      productId: 'P037', variantId: 'KAMENOKO-SHINSHIN-SET', sku: 'EDA-KAMESHIN-SET',
      stripePriceId: '',
      name: 'カメノコ・シンシン焼肉セット', variant: 'カメノコ200g ＋ シンシン200g',
      /* stock は applyBomStock が構成品から作り直すので、ここは取得失敗時の目安 */
      price: 4860, listPrice: 5400, weight: 400, stock: 6, temp: '冷凍',
      components: [
        { name: 'カメノコ焼肉', qty: 1 },
        { name: 'シンシン焼肉', qty: 1 }
      ],
      limitedTotal: 6,          /* 表示には出ない。限定品の仕組みを有効にするだけ */
      limitedStartAt: '2026/09/06 20:00',
      /* 2026-10-23 田崎さん指示で店頭から非表示。limitedUntil が過去なので
         data-limited-scope で囲ったカード・バナーが全部自動で消え、購入もできない。
         再開するときはこの1行を消すか、日付を未来にするだけでよい。 */
      limitedUntil: '2026/10/23 00:00',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Kamenoko Shinshin Set',
      description: 'モモの中の「シンタマ」から取れる希少部位を2種類。きめが細かく脂は控えめなカメノコと、シンタマの芯にあたるやわらかいシンシン。1袋ずつ買うより540円お得です。',
      images: ['public/images/products/drive/kamenoko-shinshin-set.jpg']
    },

    /* ===== 本日限定 食べ比べ2種 (2026-08-31 23:59 締切) =====
       公式LINE会員限定ページ(line-members.html)だけで売る。
       shop.html / products.html にはカードを足していない＝店頭には出ない。
       前身の P038(赤身ステーキ×ミスジ 食べ比べセット ¥6,900・2パック)は
       2026-08-31 に取り下げた。実注文38件の82%が¥11,000以上で、単価の低いセットを
       主役にすると注文単価が¥6,000台に落ちるため(8/28・8/30の実例)。
       🔴 在庫は本番DBの components(BOM) で単品に展開される。
          P039 = 赤身ステーキ×2 ＋ ミスジステーキ×1
          P040 = ミスジステーキ×2 ＋ 赤身ステーキ×1
          セット行の stock は売れても動かないので、残数は構成品から
          min(在庫 ÷ 必要数) で出す(products-loader.js / line-members.html。PR#183)。
          → A・B・ミスジ単品が同じミスジ在庫を共有し、残数が自動で連動する。
          数量を変えるときは products の「ミスジステーキ」「赤身ステーキ」の stock を動かす。
       10%オフ。単品合計 ¥10,300 → ¥9,270 ／ ¥10,400 → ¥9,360。 */
    /* ===== 不揃い品セット（2026-09-03(木) 18:30 発売・会員限定ページの商品）=====
       和牛5種を各200g・計1kg。バラ焼肉／和牛ミンチ／ステーキ（赤身かミスジ）／霜降スライス／切り落とし。
       🔴 2026-09-20 ryotaro指示で中身を変更（赤身スライス→霜降スライス）。
       ⚠️ ステーキで利益率が大きく変わる。¥7,980(税抜¥7,389)に対し、
          赤身ステーキ(原価¥1,251)なら原価計¥4,605＝利益率37.7%、
          ミスジ(原価¥2,781・直近ロット)なら原価計¥6,135＝利益率17.0%。
          ミスジが続くと利益が飛ぶので、実際に何が入ったかはロット台帳で追うこと。
       listPrice は赤身ステーキ構成の単品合計¥11,950（ミスジ構成なら¥12,050）。低いほうを表示。
       🔴 components なし＝別枠在庫。ステーキがランダムで在庫は手管理のため
          BOM の自動減算は使わない＝構成品(ミンチ/赤身ステーキ/赤身スライス/
          バラ焼肉/切り落とし)の在庫はセットが売れても自動では減らない
          （2026-09-02 ryotaro「在庫はこっちでやる」）。
       🔴 訳あり・不揃い品は images の2枚目に実物の一例を入れる。
          冷凍焼けの程度は【この商品詳細ページ】の2枚目で見せる（2026-09-02 ryotaro指示）。 */
    {
      productId: 'P043', variantId: 'FUZOROI-SET', sku: 'EDA-FUZOROI-SET',
      stripePriceId: '',
      name: '不揃いセット', variant: '和牛5種 各200g 計1kg',
      price: 7980, listPrice: 11950, weight: 1000, stock: 3, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Fuzoroi Assortment Set',
      description: '和牛5種を、各200g・計1kg。バラ焼肉／和牛ミンチ／ステーキ／霜降スライス／切り落とし。ステーキは赤身ステーキかミスジステーキが入ります。スライス・バラ焼肉・切り落としは冷凍焼けで、表面の色が黒っぽく変わっています。2枚目の写真が冷凍焼けの例です。ステーキは形が不揃いです。内容量も味も、通常の商品と同じです。見た目のぶんだけお安くしました。単品で買うと ¥11,950 → ¥7,980。',
      images: [
        'public/images/products/drive/fuzoroi-set.jpg',
        'public/images/products/drive/fuzoroi-setsumei.jpg'
      ]
    },
    /* ===== ステーキ3種 食べ比べセット（2026-10-05 新設・P051）=====
       サーロイン200g ＋ 赤身ステーキ200g ＋ ミスジ150g ＝ 計550g。
       単品合計 ¥10,500 → ¥8,980（14.5%引き）。
       🔴 components あり＝stock は applyBomStock が構成品から
          「あと何セット作れるか」に再計算する。ミスジ(P023)14枚が上限。
          ここの stock は取得失敗時のフォールバック。
       原価(直近ロット・税抜)＝サーロイン1,493＋赤身ステーキ1,251＋ミスジ2,499＝¥5,243。
       税抜売価¥8,315に対し粗利率36.9%、送料・資材・決済まで引いた利益率は22.9%。 */
    {
      productId: 'P051', variantId: 'STEAK3-SET', sku: 'EDA-STEAK3-SET',
      stripePriceId: '',
      name: 'ステーキ3種 食べ比べセット', variant: 'サーロイン200g＋赤身ステーキ200g＋ミスジ150g 計550g',
      price: 8980, listPrice: 10500, weight: 550, stock: 14, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Steak 3 Cuts Tasting Set',
      components: [
        { name: 'サーロインステーキ', qty: 1 },
        { name: '赤身ステーキ',       qty: 1 },
        { name: 'ミスジステーキ',     qty: 1 }
      ],
      description: 'ステーキ3種を食べ比べていただけるセットです。サーロイン200g、赤身ステーキ200g、ミスジ150g。計550g。単品で揃えると ¥10,500 のところ、セットで ¥8,980。35ヶ月以上かけて育てた、抗生物質・ホルモン剤不使用の江田和牛です。冷凍便でお届けします。',
      images: ['public/images/products/drive/steak3-set.jpg']
    },
    /* =====================================================================
       公式LINE配信用 セット4本（2026-10-12 ryotaro指示・P058〜P061）
       ---------------------------------------------------------------------
       10/14(水)18:30  P058 江田和牛 少量お試し3種セット     ¥4,480
       10/15(木)18:30  P059 江田和牛 食卓ストック3種セット   ¥5,350
       10/17(土)18:30  P060 江田和牛 焼肉食べ比べセット〈ミンチ付き〉 ¥4,980
       10/18(日)18:30  P061 江田和牛 焼肉食べ比べセット     ¥3,980

       🔴 ローンチ＝limitedStartAt。その時刻までカードは「10/14（水）発売」の
          予告表示で購入不可、時刻を過ぎると自動で購入可になる（手動publish不要）。
          limitedTotal はこの仕組みを有効にするためだけの値で、画面には出ない
          （残数＝個数は出さない方針／2026-10-11 ryotaro確定）。
          limitedSoldOutAt / limitedUntil は入れていない＝締切なしで売り続ける。
       🔴 components あり＝stock は applyBomStock が構成品から
          「あと何セット作れるか」に再計算する。ここの stock は取得失敗時の
          フォールバックで、実在庫は products シートの構成品が正。
          4本とも 赤身焼肉／バラ焼肉／切り落とし／ミンチ／サイコロステーキ を
          単品・既存セット（P045 はじめて／P046 焼肉／P049 YAIBA）と共有する。
       画像は4点とも実物のセット写真（2026-10-12 ryotaro提供）。
       ===================================================================== */

    /* ===== P058 少量お試し3種（10/14 18:30 発売）=====
       単品合計 ¥4,750（サイコロ1,800＋切り落とし1,600＋ミンチ1,350）→ ¥4,480。 */
    {
      productId: 'P058', variantId: 'TRIAL3-SET', sku: 'EDA-TRIAL3-SET',
      stripePriceId: '',
      name: '江田和牛 少量お試し3種セット', variant: 'サイコロステーキ200g＋切り落とし200g＋ミンチ200g 計600g',
      price: 4480, listPrice: 4750, weight: 600, stock: 22, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Trial 3 Cuts Set',
      components: [
        { name: 'サイコロステーキ', qty: 1 },
        { name: '切り落とし',       qty: 1 },
        { name: 'ミンチ',           qty: 1 }
      ],
      limitedTotal: 20,                        /* 表示には出ない。発売日ゲートを有効にするだけ */
      limitedStartAt: '2026/10/14 18:30',
      /* 2026-10-19 田崎さん指示で店頭から取り下げ。過去日時にすることで
         limited-stock.js の activeLimited から外れ、data-limited-prestart を
         付けた shop/products のカードが自動で消える（HTML側は無改造）。
         再開するときはこの2行の日時を未来に戻すだけでよい。 */
      limitedSoldOutAt: '2026/10/19 00:00',
      limitedUntil:     '2026/10/19 00:00',
      limitedUnit: 'セット',
      description: '江田和牛をはじめて試していただくための、少量3種セットです。サイコロステーキ200g、切り落とし200g、ミンチ200g。計600g。冷凍便でお届けします。',
      images: ['public/images/products/drive/trial3-set.jpg']
    },

    /* ===== P059 食卓ストック3種（10/15 18:30 発売）=====
       ⚠️ 単品合計 ¥5,350（赤身焼肉2,400＋切り落とし1,600＋ミンチ1,350）＝販売価格と同額。
          割引が無いので listPrice は入れない（取り消し線を出すと有利誤認になる）。 */
    {
      productId: 'P059', variantId: 'STOCK3-SET', sku: 'EDA-STOCK3-SET',
      stripePriceId: '',
      name: '江田和牛 食卓ストック3種セット', variant: '赤身焼肉200g＋切り落とし200g＋ミンチ200g 計600g',
      price: 5350, weight: 600, stock: 41, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Everyday Stock 3 Cuts Set',
      components: [
        { name: '赤身焼肉',   qty: 1 },
        { name: '切り落とし', qty: 1 },
        { name: 'ミンチ',     qty: 1 }
      ],
      limitedTotal: 20,
      limitedStartAt: '2026/10/15 18:30',
      /* 2026-10-19 田崎さん指示で店頭から取り下げ。過去日時にすることで
         limited-stock.js の activeLimited から外れ、data-limited-prestart を
         付けた shop/products のカードが自動で消える（HTML側は無改造）。
         再開するときはこの2行の日時を未来に戻すだけでよい。 */
      limitedSoldOutAt: '2026/10/19 00:00',
      limitedUntil:     '2026/10/19 00:00',
      limitedUnit: 'セット',
      description: '冷凍庫に置いておくと便利な3種をまとめました。赤身焼肉200g、切り落とし200g、ミンチ200g。計600g。小分けの袋で届くので、使う分だけ解凍できます。冷凍便でお届けします。',
      images: ['public/images/products/drive/stock3-set.jpg']
    },

    /* ===== P060 焼肉食べ比べ〈ミンチ付き〉（10/17 18:30 発売）=====
       単品合計 ¥5,650（赤身焼肉2,400＋バラ焼肉1,900＋ミンチ1,350）→ ¥4,980（11.9%引き）。 */
    {
      productId: 'P060', variantId: 'YAKINIKU3-SET', sku: 'EDA-YAKINIKU3-SET',
      stripePriceId: '',
      name: '江田和牛 焼肉食べ比べセット〈ミンチ付き〉', variant: '赤身焼肉200g＋バラ焼肉200g＋ミンチ200g 計600g',
      price: 4980, listPrice: 5650, weight: 600, stock: 28, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Yakiniku Tasting Set with Minced',
      components: [
        { name: '赤身焼肉', qty: 1 },
        { name: 'バラ焼肉', qty: 1 },
        { name: 'ミンチ',   qty: 1 }
      ],
      limitedTotal: 20,
      limitedStartAt: '2026/10/17 18:30',
      /* 2026-10-19 田崎さん指示で店頭から取り下げ。過去日時にすることで
         limited-stock.js の activeLimited から外れ、data-limited-prestart を
         付けた shop/products のカードが自動で消える（HTML側は無改造）。
         再開するときはこの2行の日時を未来に戻すだけでよい。 */
      limitedSoldOutAt: '2026/10/19 00:00',
      limitedUntil:     '2026/10/19 00:00',
      limitedUnit: 'セット',
      description: '赤身とバラを食べ比べていただく焼肉セットに、ミンチ200gを付けたお得なセットです。赤身焼肉200g、バラ焼肉200g、ミンチ200g。計600g。冷凍便でお届けします。',
      images: ['public/images/products/drive/yakiniku3-set.jpg']
    },

    /* ===== P061 焼肉食べ比べ（10/18 18:30 発売）=====
       単品合計 ¥4,300（赤身焼肉2,400＋バラ焼肉1,900）→ ¥3,980（7.4%引き）。
       ⚠️ 中身は P033「LINE会員限定 焼肉2種セット」(¥3,800・published=FALSE) と同一。
          あちらは非公開のままなので店頭では重複しない。 */
    {
      productId: 'P061', variantId: 'YAKINIKU2-SET', sku: 'EDA-YAKINIKU2-SET',
      stripePriceId: '',
      name: '江田和牛 焼肉食べ比べセット', variant: '赤身焼肉200g＋バラ焼肉200g 計400g',
      price: 3980, listPrice: 4300, weight: 400, stock: 28, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Yakiniku Tasting Set',
      components: [
        { name: '赤身焼肉', qty: 1 },
        { name: 'バラ焼肉', qty: 1 }
      ],
      /* 2026-10-19 に取り下げ → 2026-11-09 田崎さん指示で再開。
         🔴 販売期限も残数も付けない（2026-11-09 田崎さん指示・全商品共通）。
            limited* は一切入れない。止めるときは products シートの
            published=FALSE で止める。
         ⚠️ 原価は赤身焼肉1,851（歩留58%）＋バラ焼肉909＝2,760。
            ¥3,980 だと利益は +105円（2.2%）しか残らない。価格を動かすときは
            必ずロット台帳の最新原価で引き直すこと。 */
      description: '赤身とバラが入ったバランスの良いセットです。赤身焼肉200g、バラ焼肉200g。計400g、2人前ほど。冷凍便でお届けします。',
      images: ['public/images/products/drive/yakiniku2-set.jpg']
    },
    /* =====================================================================
       公式LINE配信用 セット3本（2026-10-19 ryotaro指示・P063〜P065）
       ---------------------------------------------------------------------
       10/19(月)17:00  P063 サイコロステーキと鶏2種セット  ¥3,200
       10/22(木)17:00  P064 江田和牛焼肉3種セット          ¥5,900
       10/25(日)17:00  P065 不揃い品ステーキセット          ¥5,500

       🔴 ローンチ＝limitedStartAt。その時刻まではカードが出ず（data-limited-prestart）、
          時刻を過ぎると自動で購入可になる（当日の手作業は不要）。
          limitedTotal は仕組みを有効にするためだけの値で画面には出ない。
          limitedSoldOutAt / limitedUntil は入れない＝締切なしで売り続ける。
       🔴 価格は 2026-10-19 田崎さん確定（肉原価ベースの利益率で逆算した値ではなく指値）。
          肉原価(直近ロット・税抜) P063 ¥2,108 ／ P064 ¥4,226 ／ P065 ¥3,159。
       🔴 P063/P064 は components あり＝stock は applyBomStock が構成品から再計算する。
          P065 は不揃い品＝正規品の在庫とは別枠なので components を持たせない
          （P041 訳あり切り落としと同じ扱い。stock は products シートが正）。
       画像は3点とも実物のセット写真（2026-10-19 ryotaro提供「EC作用品サイズ」）。
       ===================================================================== */

    /* ===== P063 サイコロステーキと鶏2種（10/19 17:00 発売）=====
       単品合計 ¥3,700（サイコロ1,800＋鶏モモ980＋鶏ムネ920）→ ¥3,200（13.5%引き）。 */
    {
      productId: 'P063', variantId: 'SAIKORO-CHK-SET', sku: 'EDA-SAIKORO-CHK-SET',
      stripePriceId: '',
      name: 'サイコロステーキと鶏2種セット', variant: 'サイコロステーキ200g＋鶏モモ200g＋鶏ムネ200g 計600g',
      price: 3200, listPrice: 3700, weight: 600, stock: 27, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wagyu Dice & Chicken Set',
      components: [
        { name: 'サイコロステーキ', qty: 1 },
        { name: '平飼い鶏 モモ',    qty: 1 },
        { name: '平飼い鶏 ムネ',    qty: 1 }
      ],
      limitedTotal: 20,
      /* 2026-10-19 田崎さん指示で17:00を待たずに先出し。発売ゲートを過去日時にして即解禁 */
      limitedStartAt: '2026/10/19 16:00',
      /* 2026-10-26 田崎さん指示で店頭から取り下げ。過去日時にすることで
         limited-stock.js の activeLimited から外れ、data-limited-scope /
         data-limited-prestart を付けた shop/products のカードが自動で消え、
         PDP直リンクも endedLimited が購入導線を閉じる（HTML側は無改造）。
         再開するときはこの2行の日時を未来に戻すだけでよい。 */
      limitedSoldOutAt: '2026/10/26 00:00',
      limitedUntil:     '2026/10/26 00:00',
      limitedUnit: 'セット',
      description: '江田和牛のサイコロステーキ200gに、大分県・無投薬の平飼い鶏モモ200gとムネ200gを合わせた3袋セット。計600g。和牛は焼くだけ、鶏は唐揚げや照り焼き、サラダチキンまで。冷凍便でお届けします。',
      images: ['public/images/products/drive/saikoro-chicken-set.jpg']
    },

    /* ===== P064 焼肉3種食べ比べ（10/22 発売 → 2026-11-21「いい肉の日」で再開）=====
       単品合計 ¥6,900（霜降り焼肉2,600＋赤身焼肉2,400＋バラ焼肉1,900）→ ¥5,900（14.5%引き）。 */
    {
      productId: 'P064', variantId: 'YAKI3-KURABE-SET', sku: 'EDA-YAKI3-KURABE-SET',
      stripePriceId: '',
      name: '江田和牛焼肉3種セット', variant: '霜降り焼肉200g＋赤身焼肉200g＋バラ焼肉200g 計600g',
      price: 5900, listPrice: 6900, weight: 600, stock: 20, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Yakiniku 3 Cuts Tasting Set',
      components: [
        { name: '霜降り焼肉', qty: 1 },
        { name: '赤身焼肉',   qty: 1 },
        { name: 'バラ焼肉',   qty: 1 }
      ],
      /* 🔁 2026-11-21 再開（「いい肉の日」企画・田崎さん決裁）。
         商品そのもの（名前・価格・構成・画像）は 10/22 発売時のまま。
         止めるために過去日時にしてあった3つの日時を、会期の日時に戻すだけ。
         🔴 会期 11/25(水)00:00 〜 11/29(日)23:59。
            11/25 18:30 の配信で「今日から」と案内するので、開始は 00:00。
         🔴 P076 訳あり切り落とし・お米の締切(11/30 23:59)とは別。混ぜない。
         🔴 product.html の ENDED_PRODUCT_IDS から 'P064' を外さないと
            PDP が「お取り扱いを終了しました」のままになる（今回あわせて外した）。
         🔴 components あり＝isBom。applyBomStock が構成品(霜降り焼肉／赤身焼肉／
            バラ焼肉)の最小値で stock を上書きするので、ここの 20 はフォールバック。
            limitedTotal 20 も表示の分母だけ。実売上限は構成品の在庫。 */
      limitedTotal: 20,
      limitedStartAt:   '2026/11/25 00:00',
      limitedSoldOutAt: '2026/11/29 23:59',
      limitedUntil:     '2026/11/29 23:59',
      limitedUnit: 'セット',
      /* 📝 2026-11-21 田崎さん指示。PDPの説明文は「どの部位を使っているか」の箇条書きだけ。
         改行区切り＝product.html が <ul> にして出す。1行＝1構成品。
         🔴 グラム数・用途（すき焼き／しゃぶしゃぶ／焼き方）・味の説明・配送は書かない
            （「冷凍便でお届け」は #pdpMetaDeliv と「配送について」に既に出ている＝重複）。
         🔴 並び順は products.html の内訳表と同じ（霜降り焼肉→赤身焼肉→バラ焼肉）。
         🔴 霜降り焼肉の原料は台帳では「リブかぶり／ロースカブリ」だが、田崎さんが
            台帳との差を承知のうえで「リブロース」で出すと判断（2026-11-21）。触らない。
         🔴 上バラも同様。直近ロット(11/02)の台帳表記は「バラ」だが指示どおり「上バラ」。 */
      description: '・霜降り焼肉：リブロースを使用\n・赤身焼肉：ウデを使用\n・バラ焼肉：上バラを使用（赤身の多い部分を使用しています）',
      images: ['public/images/products/drive/yakiniku3-kurabe-set.jpg']
    },

    /* ===== P065 不揃い品ステーキセット（10/25 17:00 発売）=====
       単品合計 ¥6,900（赤身ステーキ3,400＋ミスジ3,500）→ ¥5,500（20.3%引き）。
       🔴 訳あり・不揃い品は images の2枚目に必ず fusoroi-sample.jpg（実物の一例）を入れる。
          説明文と実物写真はカードではなく【この商品詳細ページ】に置く（2026-09-02 ryotaro指示）。
       🔴 正規品（P002 赤身ステーキ／P023 ミスジ）とは別商品・別枠在庫。componentsは持たせない。 */
    {
      productId: 'P065', variantId: 'FUSOROI-STEAK-SET', sku: 'EDA-FUSOROI-STEAK-SET',
      stripePriceId: '',
      name: '不揃い品ステーキセット', variant: '赤身ステーキ200g＋ミスジステーキ150g 計350g',
      price: 5500, listPrice: 6900, weight: 350, stock: 10, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Irregular Cut Steak Set',
      /* 🔴 P065 は components が無い＝isBom false なので、PDP に
         「◯セット限定」の総数バッジが出る（セット商品では出ない）。
         ここの数字がそのまま客に見えるので、必ず実在庫と同じ数にする。
         在庫を動かすときはこの値も一緒に直すこと。 */
      limitedTotal: 10,
      limitedStartAt: '2026/10/25 17:00',
      /* 2026-10-26 田崎さん指示で店頭から取り下げ。過去日時にすることで
         limited-stock.js の activeLimited から外れ、data-limited-scope /
         data-limited-prestart を付けた shop/products のカードが自動で消え、
         PDP直リンクも endedLimited が購入導線を閉じる（HTML側は無改造）。
         再開するときはこの2行の日時を未来に戻すだけでよい。 */
      limitedSoldOutAt: '2026/10/26 00:00',
      limitedUntil:     '2026/10/26 00:00',
      limitedUnit: 'セット',
      description: '形や厚みが規格から外れた不揃い品のステーキセットです。赤身ステーキ200gとミスジステーキ150g、計350g。切り分けのときに端が欠けたり、厚みが揃わなかったものを集めました。肉質・味は正規品とまったく同じものです。冷凍便でお届けします。',
      images: [
        'public/images/products/drive/fusoroi-steak-set.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },

    /* ===== 訳あり9商品（P079〜P087）2026-11-15 田崎さん決裁 =====
       掲載先は会員限定ページ line-members-wakeari.html の1枚だけ。
       shop.html / products.html / index.html には出さない。
       🔴 正規品とは別商品・別枠在庫。components は持たせない＝訳ありが売れても
          通常品(P001/P002/P003/P004/P006/P023/P024/P025/P026)の在庫は減らない。
       🔴 内容量と重量は、それぞれの通常品の products の実値に合わせてある。
       🔴 listPrice（取り消し線の旧価格）は置いていない。これを置くと「この商品が
          以前その値段だった」と読まれる二重価格表示になるため。
          代わりに compareToId を置き、売価の上に小さく
          「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を1行だけ出す
          （2026-11-15 田崎さん指示）。商品名と内容量は省けない。
       🔴 本番 products シートには、まだ9行とも登録していない。登録しないと
          決済後の在庫減算（name 完全一致）も決済前の在庫チェックも効かない。
          在庫を入れるときに必ず9行を足すこと。 */
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P024',
      productId: 'P079', variantId: 'WAKEARI-HIRE', sku: 'EDA-WAKEARI-HIRE-150',
      stripePriceId: '',
      name: '訳ありヒレステーキ', variant: '1枚 150g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 3370, weight: 150, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Fillet Steak',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: '一頭からごくわずかしか取れない、やわらかさで知られる部位です。1枚150g。切り分けのときに形や厚みがそろわなかったもの、冷凍する過程で表面の色が濃く変わった部分があるものを集めた訳あり品です。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/hire-steak.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P026',
      productId: 'P080', variantId: 'WAKEARI-SHIMOFURI-SLICE', sku: 'EDA-WAKEARI-SHIMOFURI-200',
      stripePriceId: '',
      /* 🔴 name は products シートと1文字一致させること（GASの在庫減算・決済が name 一致）。
         2026-11-15 田崎さん指示で「訳あり霜降りスライス」→「訳あり霜降スライス」に改名。
         通常品が「霜降スライス」(P026) なので「り」を外して揃えた。 */
      name: '訳あり霜降スライス', variant: '1袋 200g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 2620, weight: 200, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Marbled Slice',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: '肩ロースの霜降りを薄切りにしました。しゃぶしゃぶ、すき焼きに。1袋200g。冷凍する過程で表面の色が濃く変わった部分が混ざります。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/shimofuri-slice.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P002',
      productId: 'P081', variantId: 'WAKEARI-AKAMI-STEAK', sku: 'EDA-WAKEARI-AKAMI-STEAK-200',
      stripePriceId: '',
      name: '訳あり赤身ステーキ', variant: '1枚 200g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 2410, weight: 200, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Lean Steak',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: 'ウチモモ・ランプから取った赤身のステーキです。1枚200g。切り分けのときに形や厚みがそろわなかったもの、冷凍する過程で表面の色が濃く変わった部分があるものを集めた訳あり品です。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/red-meat.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P001',
      productId: 'P082', variantId: 'WAKEARI-SIRLOIN', sku: 'EDA-WAKEARI-SIRLOIN-200',
      stripePriceId: '',
      name: '訳ありサーロインステーキ', variant: '1枚 200g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 2550, weight: 200, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Sirloin Steak',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: '背中の芯の部分から取った、サシの入ったステーキです。1枚200g。切り分けのときに形や厚みがそろわなかったもの、冷凍する過程で表面の色が濃く変わった部分があるものを集めた訳あり品です。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/sirloin.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P023',
      productId: 'P083', variantId: 'WAKEARI-MISUJI', sku: 'EDA-WAKEARI-MISUJI-150',
      stripePriceId: '',
      name: '訳ありミスジステーキ', variant: '1枚 150g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 2480, weight: 150, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Misuji Steak',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: '肩甲骨の内側にある、一頭からわずかしか取れない希少部位です。1枚150g。切り分けのときに形や厚みがそろわなかったもの、冷凍する過程で表面の色が濃く変わった部分があるものを集めた訳あり品です。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/misuji-steak.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P004',
      productId: 'P084', variantId: 'WAKEARI-AKAMI-SLICE', sku: 'EDA-WAKEARI-AKAMI-SLICE-200',
      stripePriceId: '',
      name: '訳あり赤身スライス', variant: '1袋 200g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 1840, weight: 200, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Lean Slice',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: 'ソトモモの赤身を薄切りにしました。1袋200g。冷凍する過程で表面の色が濃く変わった部分が混ざります。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/wagyu-slice.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P003',
      productId: 'P085', variantId: 'WAKEARI-CUBE', sku: 'EDA-WAKEARI-CUBE-200',
      stripePriceId: '',
      name: '訳ありサイコロステーキ', variant: '1袋 200g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 1270, weight: 200, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Steak Cubes',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: 'ウチモモ・ランプを切り分けるときに出た部分を、サイコロカットにしました。1袋200g。冷凍する過程で表面の色が濃く変わった部分が混ざります。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/cube-steak.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P006',
      productId: 'P086', variantId: 'WAKEARI-BARA-YAKINIKU', sku: 'EDA-WAKEARI-BARA-200',
      stripePriceId: '',
      name: '訳ありバラ焼肉', variant: '1袋 200g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 1650, weight: 200, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Brisket Yakiniku',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: 'トモバラの焼肉用です。赤身と脂のバランスがとれた部位です。1袋200g。冷凍する過程で表面の色が濃く変わった部分が混ざります。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/yakiniku-brisket-2026.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 売価の上に「通常の◯◯（内容量） ¥◯」（金額に取り消し線）を出す相手
         （2026-11-15 田崎さん指示）。相手は productId で指すだけ＝金額は products の
         ライブ値から毎回計算する。
         🔴 商品名と内容量は消さないこと。別商品との比較なので、どの商品の価格かを
            書かないと二重価格表示（有利誤認）になる。
         🔴 出す／出さないの条件は public/js/wakeari-compare.js。相手が在庫0・非公開・
            comingSoon・限定枠の期間外・内容量ちがい・安くない・ライブ値未取得なら出ない。 */
      compareToId: 'P025',
      productId: 'P087', variantId: 'WAKEARI-AKAMI-YAKINIKU', sku: 'EDA-WAKEARI-AKAMI-YAKI-200',
      stripePriceId: '',
      name: '訳あり赤身焼肉', variant: '1袋 200g',
      /* 🔴 在庫は田崎さんの指示待ちで 0。0 のままなら会員限定ページのカードが
         「完売しました」になり買えない＝これが意図した状態。
         noPreorder で商品ページの予約注文も閉じてある（在庫0は予約として
         決済が通る仕様なので、これが無いと止まらない）。
         在庫が決まったら products シートに行を足し、stock を入れ、
         ここの noPreorder を外すこと。 */
      price: 2180, weight: 200, stock: 0, temp: '冷凍',
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Lean Yakiniku',
      /* 説明文は 2026-11-15 にレビュー担当の指摘を反映した版。
         「一頭から約3%」「最もやわらかい」など出所不明・最上級の表現は外し、
         2枚目の写真が商品そのものではないことを本文で明示してある。 */
      description: 'ウデの赤身を焼肉用にしました。噛みごたえのある赤身です。1袋200g。冷凍する過程で表面の色が濃く変わった部分が混ざります。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      /* 1枚目＝通常品の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P065 / P043 と同じ運用）。 */
      images: [
        'public/images/products/drive/akami-yakiniku.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    /* ===== 訳ありステーキ 3枚セット 3本（P093 / P094 / P095）=====
       2026-11-29 田崎さん価格決裁。12/2(水)18:30 の配信で出し、12/6(日)17:30 の
       最終案内を経て 12/6 いっぱいで終了する。

       会期: 12/02 18:30 発売 → 12/06 23:59 販売停止 → 12/07 12:00 表示終了

       🔴 名前は products シート(本番DB)の name と1文字も変えない。
          decrementStockAfterOrder / validateStockBeforeCheckout は
          商品名の完全一致でしか動かない。
       🔴 本番 products シートに同じ内容の3行を足すこと（承認後）。
          未登録だと在庫チェックが fail-open で売り越す。
          components は S列にも入れる（入れないと決済前の在庫チェックも
          決済後の在庫減算も効かない）。
       🔴 listPrice は入れていない。product.html の renderPrice は
          listPrice > price のとき「商品名の無い取り消し線」を出すだけで、
          訳あり品はその価格で売られていたことが一度も無いため
          「この商品が値下げされた」と読めて二重価格表示になる
          （public/js/wakeari-compare.js の冒頭に同じ注意がある）。
          通常品との比較を出したいなら compareToId を使う仕組みがあるが、
          内容量が違う相手（単品 1枚 vs セット 3枚）では出ない仕様。
          ＝今回は取り消し線・「◯%OFF」を一切出さない。
       🔴 limitedTotal は 2026-11-29 田崎さん確定（赤身1 / サーロイン1 / ミスジ3）。
          ミスジは当初2だったが、構成品 P083 の在庫を9枚（＝3セット分）にしたため
          実際には3セット売れる。画面に数は一切出ない（セット商品は isBom=true で
          「◯セット限定」の総数バッジを出さない／残数表示もオフ）ので見え方は
          変わらないが、社内の記録を実態に合わせて 2→3 にした（田崎さん指示）。
          0 だと limited-stock.js の対象外になり期間制御（発売前・販売停止・
          表示終了）が一切効かないので、必ず 1 以上にする。
       🔴 セットの stock は products-loader.js の applyBomStock が構成品から
          作り直して上書きする（p.stock = 構成品から作れるセット数）。
          ＝セット側の stock 欄は画面では使われない。実際に買える数は
            floor(構成品の在庫 ÷ 3)。単品とセットは同じ在庫を食い合う。
       🔴 残数（残り◯セット）は出さない。data-limited-left は使わない。
       🖼 画像は 2026-11-29 に田崎さんから受領した3枚セットの撮り下ろしに差し替え済み
          （元データ 3750x3750 PNG → EC標準の 1200x1200 JPEG に変換。既存の
          nikunohi-* / yaiba-sauce / steak3-set と同じ寸法・容量帯にそろえた。
          EC商品画像に png は1枚も無いので拡張子は jpg のまま）。
          1枚目は商品ごとの wakeari-*-3set.jpg。このファイルを差し替えるだけで、
          商品ページ（この images）と shop.html / products.html のカード
          （CSS の data-label が同じパスを指している）の両方が同時に変わる。
          🔴 2枚目の fusoroi-sample.jpg は外さないこと。1枚目は整った見た目の
             撮り下ろしなので、実物の色変わりを見せる2枚目と、説明文の
             「形や厚みがそろわなかったもの／色が濃く変わった部分があるもの」が
             そろって初めて実態と合う（P081〜P087 と同じ扱い）。
       ⚠️ 赤身ステーキの原料は【ウチモモのみ】（2026-11-29 田崎さん確定。ランプは使わない）。
          原価はロット台帳 2026/11/02 の ¥1,276/枚、利益率 22.9% で確定。 */
    {
      /* 🧮 比較は「通常の単品ステーキ◯枚分」との対比（2026-12-28 田崎さん決裁）。
         同じ部位の3枚セットの通常品はシートに無いので、単品 赤身ステーキ × 3枚 の合計と比べる。
         compareToQty は必ず書く（wakeari-compare.js は既定値を持たない）。
         相手が在庫0・非公開なら比較ごと出ない。
         🔴 判定に使うのは本番シートのライブ値であって、このファイルの stock ではない
            （products-loader.js が GAS の public_catalog で丸ごと上書きする）。
            このファイルの stock はライブ取得に失敗したときの控えで、実在庫とは
            一致しない（2026-12-28 時点の控えは 15/18/7、本番は P023/P001/P002 とも 0）。
            ＝「いま出るか」をここの数字から読まないこと。 */
      compareToId: 'P002', compareToQty: 3,
      productId: 'P093', variantId: 'WAKEARI-AKAMI-STEAK3', sku: 'EDA-WAKEARI-AKAMI-STEAK3-600',
      stripePriceId: '',
      name: '訳あり赤身ステーキ 3枚セット', variant: '赤身ステーキ200g×3 計600g',
      /* price / stock は GAS(products シート)のライブ値で上書きされる。ここはフォールバック */
      price: 7240, weight: 600, stock: 5, temp: '冷凍',
      /* 🔴 構成品は訳あり単品（P081）。正規品 P002 ではない。
          訳あり品は正規品と別枠在庫という決め（2026-11-15）に合わせる。
          ⚠️ セット1つで訳あり単品の在庫が3枚減る。P081 の在庫が3枚未満だと
             セットが買えない（validateStockBeforeCheckout で止まる）。 */
      components: [
        { name: '訳あり赤身ステーキ', qty: 3 }
      ],
      limitedTotal: 1,                        /* 2026-11-29 田崎さん確定 */
      limitedStartAt:   '2026/12/02 18:29',   /* parseUntil が秒を :59 で補うので 18:30:00 から買える */
      limitedSoldOutAt: '2026/12/06 23:59',   /* 12/07 00:00 ちょうどに販売停止 */
      limitedUntil:     '2026/12/07 12:00',   /* 12/7 昼まで「完売しました」を残す */
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Lean Steak Trio',
      description: 'ウチモモから取った赤身のステーキを3枚にまとめました。切り分けのときに形や厚みがそろわなかったもの、冷凍する過程で表面の色が濃く変わった部分があるものを集めた訳あり品です。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      images: [
        'public/images/products/drive/wakeari-akami-steak-3set.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 🧮 比較は「通常の単品ステーキ◯枚分」との対比（2026-12-28 田崎さん決裁）。
         同じ部位の3枚セットの通常品はシートに無いので、単品 サーロインステーキ × 3枚 の合計と比べる。
         compareToQty は必ず書く（wakeari-compare.js は既定値を持たない）。
         相手が在庫0・非公開なら比較ごと出ない。
         🔴 判定に使うのは本番シートのライブ値であって、このファイルの stock ではない
            （products-loader.js が GAS の public_catalog で丸ごと上書きする）。
            このファイルの stock はライブ取得に失敗したときの控えで、実在庫とは
            一致しない（2026-12-28 時点の控えは 15/18/7、本番は P023/P001/P002 とも 0）。
            ＝「いま出るか」をここの数字から読まないこと。 */
      compareToId: 'P001', compareToQty: 3,
      productId: 'P094', variantId: 'WAKEARI-SIRLOIN3', sku: 'EDA-WAKEARI-SIRLOIN3-600',
      stripePriceId: '',
      name: '訳ありサーロインステーキ 3枚セット', variant: 'サーロインステーキ200g×3 計600g',
      price: 7660, weight: 600, stock: 2, temp: '冷凍',
      /* ⚠️ セット1つで P082 の在庫が3枚減る。P082 の在庫は 2026-11-29 時点で 2 枚。 */
      components: [
        { name: '訳ありサーロインステーキ', qty: 3 }
      ],
      limitedTotal: 1,                        /* 2026-11-29 田崎さん確定 */
      limitedStartAt:   '2026/12/02 18:29',
      limitedSoldOutAt: '2026/12/06 23:59',
      limitedUntil:     '2026/12/07 12:00',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Sirloin Steak Trio',
      description: '背中の芯の部分から取った、サシの入ったステーキを3枚にまとめました。切り分けのときに形や厚みがそろわなかったもの、冷凍する過程で表面の色が濃く変わった部分があるものを集めた訳あり品です。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      images: [
        'public/images/products/drive/wakeari-sirloin-3set.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    {
      /* 🧮 比較は「通常の単品ステーキ◯枚分」との対比（2026-12-28 田崎さん決裁）。
         同じ部位の3枚セットの通常品はシートに無いので、単品 ミスジステーキ × 3枚 の合計と比べる。
         compareToQty は必ず書く（wakeari-compare.js は既定値を持たない）。
         相手が在庫0・非公開なら比較ごと出ない。
         🔴 判定に使うのは本番シートのライブ値であって、このファイルの stock ではない
            （products-loader.js が GAS の public_catalog で丸ごと上書きする）。
            このファイルの stock はライブ取得に失敗したときの控えで、実在庫とは
            一致しない（2026-12-28 時点の控えは 15/18/7、本番は P023/P001/P002 とも 0）。
            ＝「いま出るか」をここの数字から読まないこと。 */
      compareToId: 'P023', compareToQty: 3,
      productId: 'P095', variantId: 'WAKEARI-MISUJI3', sku: 'EDA-WAKEARI-MISUJI3-450',
      stripePriceId: '',
      name: '訳ありミスジステーキ 3枚セット', variant: 'ミスジステーキ150g×3 計450g',
      /* 🔴 ミスジだけ 150g 規格。3枚で 450g（他の2本は 600g）。
          2026-11-29 田崎さん決裁で「450g のまま・4枚600gにはしない」。 */
      price: 7450, weight: 450, stock: 2, temp: '冷凍',
      /* ⚠️ セット1つで P083 の在庫が3枚減る。P083 の在庫は 2026-11-29 時点で 2 枚。 */
      components: [
        { name: '訳ありミスジステーキ', qty: 3 }
      ],
      limitedTotal: 3,                        /* 2026-11-29 田崎さん確定（2→3・構成品9枚ぶん） */
      limitedStartAt:   '2026/12/02 18:29',
      limitedSoldOutAt: '2026/12/06 23:59',
      limitedUntil:     '2026/12/07 12:00',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Misuji Steak Trio',
      description: '肩甲骨の内側にある、一頭からわずかしか取れない希少部位を3枚にまとめました。切り分けのときに形や厚みがそろわなかったもの、冷凍する過程で表面の色が濃く変わった部分があるものを集めた訳あり品です。中身は通常の江田和牛と同じものです。2枚目の写真は、色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。冷凍便でお届けします。',
      images: [
        'public/images/products/drive/wakeari-misuji-3set.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    /* ===== 訳あり切り落とし 3つセット（P100）2026-12-29 田崎さん価格・在庫決裁 =====
       売価 ¥3,400（税込）。通常の切り落とし P005 ¥1,600 × 3袋 = ¥4,800 の 29% オフ
       （¥3,408 → 10円切り捨てで ¥3,400／実オフ率 29.17%）。既存の3枚セット
       （P093〜P095）と同じ算出方法。
       掲載先は会員限定ページ line-members-wakeari.html の1枚だけ。
       shop.html / products.html / index.html には出さない（カードを足していない）。

       🔴 名前は products シート(本番DB)の name と1文字も変えない。
          decrementStockAfterOrder / validateStockBeforeCheckout は
          商品名の完全一致でしか動かない。
       🔴 構成品は訳あり単品（P041 訳あり切り落とし）×3。正規品 P005 ではない。
          訳あり品は正規品と別枠在庫という決め（2026-11-15）に合わせる。
          ⚠️ セット1つで P041 の在庫が3袋減る。
          ⚠️ 決済前チェック validateStockBeforeCheckout（gas/Code.gs 4238行）で
             止まるのは「P041 の在庫が1〜2袋のとき」だけ。在庫が0のときは
             `stock <= 0 && preorderEnabled_()` に当たって continue で素通りし、
             予約として決済が通る。だから noPreorder を立てて商品ページ側の
             予約導線を閉じてある（下）。
       🔴 noPreorder: 'TRUE'。P079〜P087 の9品と同じ扱い。構成品が0になったとき
          商品ページが「ご予約を承ります」に切り替わるのを止める。12/31 で終わる
          商品の予約を受けてしまうため。products シートに noPreorder 列は無いが、
          products-loader.js の keep() が同梱マスターにフォールバックするので効く。
       🔴 セットの stock は products-loader.js の applyBomStock が構成品から
          作り直して上書きする＝セット側の stock 欄は画面では使われない。
          実際に買える数は floor(P041 の在庫 ÷ 3)。2026-12-29 時点で 20 ÷ 3 = 6セット。
       🔴 limitedTotal / limitedStartAt / limitedSoldOutAt は入れない。
          limitedTotal > 0 にすると「残り◯セット」が出る（出さない決裁がある）。
          12/31 23:59 の締切は会員限定ページの endAt と public/js/sale-close.js が持つ。
       🔴 listPrice は入れない。product.html の renderPrice は listPrice > price のとき
          「商品名の無い取り消し線」を出すだけで、訳あり品はその価格で売られたことが
          一度も無いため二重価格表示になる。比較は compareToId / compareToQty で出す。
       🖼 写真は P041 と同じ kiriotoshi-2026.jpg（実物の肉写真は無い）。
          2枚目の fusoroi-sample.jpg は外さないこと（P041 / P079〜P087 と同じ運用）。
       📝 説明文は P041 訳あり切り落としの既存の文を正本にして、3袋まとめの分だけ
          書き足したもの。価格の数字は本文に入れていない（P041 の本文にある
          「1袋400円お安く」はセットでは金額が変わるため持ち込まない）。 */
    {
      /* 🧮 比較は「通常の切り落とし 3袋ぶん」との対比。compareToQty は必ず書く
         （wakeari-compare.js は既定値を持たない）。相手が在庫0・非公開なら出ない。
         🔴 判定に使うのは本番シートのライブ値であって、このファイルの stock ではない。 */
      compareToId: 'P005', compareToQty: 3,
      productId: 'P100', variantId: 'WAKEARI-KIRI3', sku: 'EDA-WAKEARI-KIRI3-600',
      stripePriceId: '',
      name: '訳あり切り落とし 3つセット', variant: '切り落とし200g×3 計600g',
      /* price / stock は GAS(products シート)のライブ値で上書きされる。ここはフォールバック */
      price: 3400, weight: 600, stock: 6, temp: '冷凍',
      noPreorder: 'TRUE',
      components: [
        { name: '訳あり切り落とし', qty: 3 }
      ],
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Kiriotoshi Trio',
      description: 'ウデ・肩ロース・ソトモモから取れる切り落としを、200gずつ脱気包装にして3袋にまとめました。冷凍する過程で表面の色が濃くなった部分が混ざる訳あり品で、中身は通常の切り落としと同じ江田和牛です。煮込み、炒め、丼にそのまま使えます。2枚目の写真は、色が変わった状態の見本です。冷凍便でお届けします。',
      images: [
        'public/images/products/drive/kiriotoshi-2026.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    /* ===== 訳あり霜降り焼肉（P096）2026-12-03 田崎さん価格決裁 =====
       掲載先は会員限定ページ line-members-wakeari.html の1枚だけ。
       shop.html / products.html / index.html には出さない（カードを足していない）。

       🔴 売価 ¥1,800（税込・1袋200g）。案A/Bより下げた判断で、理由は
          「結構状態悪いから」（2026-12-03 田崎さん決裁）。
          原価 ¥1,466/袋（ロット台帳 2026/10/12 リブかぶり・3.7kg・歩留13パックで実機確認）
          → 税抜売価 ¥1,667 で粗利 ¥201・粗利率 12.1パーセント。
          通常品 P062 霜降り焼肉 ¥2,600（粗利率 39.1パーセント）より薄いので、
          値戻しするならこの行の price を直すこと。
       🔴 正規品 P062 とは別商品・別枠在庫。components は持たせない
          ＝これが売れても P062 霜降り焼肉の在庫は減らない。
       🔴 在庫 7袋（2026-12-03 田崎さん決裁「7パック、訳あり品」）。
          10/12 ロットの歩留13パックのうち7を訳ありに回す。
          🔴 noPreorder: 'TRUE' は戻した（2026-12-03）。本番 products シートには
             stock 0 で追記する（実棚が確定していないので7は入れない）運びになり、
             在庫0のまま予約注文が通ると実物が無いのに売れてしまう。
             preorder.js は「在庫0＝予約」として通す仕様なので、閉じるのは
             この印だけ。実棚が確定して stock を入れたら外してよい。
             （products シートに noPreorder 列は無いが、products-loader.js の
               keep() が同梱マスターにフォールバックするので列が無くても効く）
          ⚠️ 数が合っていない。public_catalog 実測(2026-12-03)で P062 霜降り焼肉の
             在庫は【5】。13パックは 2026/10/19 11:41 に P062 へ反映済みで、
             そこから8パック売れて5になっている。ここから7を抜くと -2 になる。
             ロット台帳の実販売数が 0 のままなのは、台帳の商品名
             「霜降り　焼肉カット」(全角スペース入り)が products の name
             「霜降り焼肉」と一致せず実売が拾えていないため。
             ＝訳ありに回せる実物が何袋あるかは田崎さんの確認待ち。
       🔴 本番 products シートには、まだ登録していない（マージと公開が承認待ちのため）。
          未登録だと決済前の在庫チェックが fail-open で売り越し、
          決済後の在庫減算（name 完全一致）も効かない。
          順番厳守（2026-12-03 決め）: ①products シートに P096 の行を追記
          （name「訳あり霜降り焼肉」・price 1800・【stock 0】・published TRUE）
          ②このPRをマージ ③実棚が確定したら stock を入れて noPreorder を外す。
          🔴 ①は②より先。行が無いままマージすると validateStockBeforeCheckout が
             fail-open で素通りし、実物が無くても注文が通る。
          🔴 ①の stock は 0。7 ではない。P062 の本番在庫が5しかなく、
             7を抜くと −2 になる件が実棚確認待ちのため。
             stock 0 なら会員限定ページのカードは「完売しました」で枠だけ出て、
             商品ページ側も noPreorder: 'TRUE' で予約が通らない。
       🔴 name は products シートの name と1文字も変えない。通常品が
          「霜降り焼肉」(P062) なので「り」を残して揃えてある
          （「霜降スライス」系は り を外す規格なので混ぜない）。
       🔴 listPrice は置かない。この商品がその価格で売られたことは一度も無く、
          取り消し線を出すと二重価格表示になる。価格比較は compareToId: 'P062' で
          「通常の霜降り焼肉（1袋 200g）¥2,600」をライブ値から出す
          （条件は public/js/wakeari-compare.js）。
       🔴 説明文に金額を1円も書かない（2026-11-15 田崎さん指示。
          public/js/wakeari-compare.js 冒頭「金額は products のライブ値から毎回計算する。
          手書きの数字は置かない」）。手書きで差額を書くと compare.js の安全弁
          （相手が在庫0・非公開・内容量ちがい・限定枠の期間外なら比較ごと出さない）を
          迂回してしまう。既存の訳あり9本(P079〜P087)も description に金額ゼロ。
       🔴 説明文の順番は ①部位と内容量 ②中身は同じ江田和牛 ③状態 ④実物写真の注意
          ⑤逃げ道。傷の説明からは入らない。
       🔴 味は断定しない。P062 の「サシがよく入った霜降りで、焼くと脂が甘く溶けます」は
          流用しない——変色が広範囲なら風味・食感に影響しうるので、状態が悪い前提の
          値付けと矛盾する（2026-12-03 レビュー指摘）。
       🔴 変色の原因は書かない。ロット台帳 2026/10/12「リブかぶり／霜降り　焼肉カット」
          （ミートクレスト・3.7kg・歩留13パック・¥1,466/パック・状態「EC未登録」）を
          実機で確認したが、変色の原因を記録した欄が台帳に無く、冷凍工程が原因だという
          裏が取れない。＝状態の記述だけに留める。
       🔴 ロット依存の表現（「この回は」等）は書かない。掲載終了日が未定で、
          次のロットに替わった時点で説明文が嘘になる。
       🖼 2枚目は9本共用の fusoroi-sample.jpg＝通常程度の色変わりの見本で、
          このロットの実物より軽い。実物の肉写真が無く撮影は田崎さんしかできないので、
          **本文に「実際の商品は、この写真よりも色の変わりが強く出ています」と明記**して
          逃がしてある（実物が写真より悪いのを黙っているのが一番クレームになる）。
          このロットの撮影が上がったら1枚目を差し替え、この一文を見直すこと。 */
    {
      compareToId: 'P062',
      productId: 'P096', variantId: 'WAKEARI-SHIMOFURI-YAKINIKU', sku: 'EDA-WAKEARI-SHIMOYAKI-200',
      stripePriceId: '',
      name: '訳あり霜降り焼肉', variant: '1袋 200g',
      price: 1840, weight: 200, stock: 7, temp: '冷凍',
      /* 🚫 予約注文を受けない（在庫0のまま予約が通ると売り越す）。 */
      noPreorder: 'TRUE',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Marbled Yakiniku',
      description: 'リブロースを焼肉用にカットしました。1袋200g。中身は通常の江田和牛と同じものです。表面の色が濃く変わった部分が広い範囲に出ていて、これまでの訳あり品よりも色変わりの程度が大きいものです。切り分けのときに形や厚みがそろわなかったものも混ざります。2枚目の写真は色が変わった状態の見本です。写っているのは切り落としのパックで、この商品そのものではありません。実際の商品は、この写真よりも色の変わりが強く出ています。見た目を気にされる方は、通常の霜降り焼肉をお選びください。冷凍便でお届けします。',
      /* 1枚目＝通常品 P062 の写真を流用。2枚目＝色が変わった状態の見本。
         🔴 訳あり・不揃い品は images の2枚目に fusoroi-sample.jpg を入れる
            （P079〜P087 / P093〜P095 と同じ運用）。 */
      images: [
        'public/images/products/drive/shimofuri-yakiniku.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },

    /* ===== リブローススライス（P097）2026-12-11 田崎さん決裁 =====
       リブロースの中心＝リブロース芯を、すき焼き・しゃぶしゃぶ用の薄切りにしたもの。
       🔴 12/17(木) 00:00 発売。そこから先は終了日を持たない【定番商品】。
          limitedStartAt だけを置き、limitedSoldOutAt / limitedUntil は付けない
          （P041 と同じ「発売前ゲートだけ」の使い方）。
          limitedTotal は limited-stock.js が商品を見るための起動条件なので必要。
          limitedUntil が無いと showTotal が false になるので「◯袋限定」の総数バッジは
          出ない（limited-stock.js 545行）。締切も残り時間も出ないため、12/17 を過ぎると
          限定の帯ごと消えて普通の商品ページに戻る（空の帯は 575〜580行が隠す）。
       🔴 12/21(月) 00:00 に値上げする（2026-12-11 田崎さん確定）。切替は
          【PR #515】feat/ribroast-price-1221-v2 に用意済み（#508 はその作り直し元でCLOSED）。
          金額と当日の手順（本番DBの G93 を先に 4200 → すぐマージ）は #515 の本文。
          ブランチはマージ後に消えるので、探すときは PR 番号 #515 で引くこと。
          🔴 applyMaster() が本番DBの price で表示も data-variants も上書きするので、
             切替は「本番DBの price を先に上げる → すぐPRをマージ」の順。
       🔴🔴 価格併記について【2026-12-16 田崎さん決裁で変更】
          ここには 2026-12-11 の決裁として「旧価格も新価格も price 以外には書かない。
          listPrice を持たせない・取り消し線も OFF 率も出さない」と書いてあったが、
          2026-12-16 の決裁で **取り消し線を出す** に変わった。下の listPrice が それ。
          ・出すもの … <s>¥4,200</s> ¥3,200（会期 12/17 00:00〜12/20 23:59）
          ・出さないもの … 「通常」の見出しと OFF 率。
            ¥4,200 は過去の販売価格ではなく【12/21 からの将来価格】なので、
            「通常価格」と書くと事実に反する。was-label の whitelist
            （product.html の wasLabel）に P097 を足さないこと。
          🔴 この併記は「過去価格との比較」ではなく「将来価格との比較」。
             ¥4,200 での販売実績は決裁時点でゼロ（発売が 12/17、値上げが 12/21）。
             消費者庁の8週間ルールを満たさないリスクは田崎さんが承知のうえで引き受けた
             判断（2026-12-16）。EC運営部からは listPrice を使わず
             お米と同じ .rice-price-notice 方式（「12/21から ¥4,200」）を具申したが、
             取り消し線で出す、という結論になっている。
             🔴 再提案はしない。変えるときは田崎さんの新しい決裁を取ること。
          🔴 併記が 12/21 以降に残ると【表示と請求が逆転する】。applyMaster() は
             <s> を保存したまま売価だけ本番DBの値に差し替えるので、本番DBの price を
             4200 にした瞬間「<s>¥4,200</s> ¥4,200」になる。これを止めるために
             栓は2本あるが、【カードは2本・PDPは1本だけ】。ここを取り違えないこと。
               ① listPriceUntil（日付ゲート）… カードと PDP の両方で効く。
                  12/20 23:59 を過ぎたら消す。parseUntil が秒を :59 に補うので
                  12/21 00:00:00 ちょうどで消える。日付はこのファイルだけに書く
                  （HTML/JS に日付を書かない方針）。
                  ・カード … limited-stock.js の applyWasPrice()。GAS が落ちていても
                    同梱マスターで動き、60秒ごとに再評価する。
                  ・PDP  … product.html の renderPrice()。【読み込み時に1回だけ】。
               ② listPrice > price の整合チェック（本番DBの price に追いつかれたら消す）
                  … 【カードだけ】。products.html / shop.html の applyMaster に入れた。
                  本番DBの price が 4200 になった時点で 4200 > 4200 が偽になり、
                  日付と無関係に消える。
                  🔴 PDP ではこの栓は【効かない】。renderPrice() は読み込み時に
                     1回走るだけで、ライブ価格が届いても呼び直されないため
                     （pdpApplyStock() が同期するのは stock と freeShip だけ。
                     cur.price も listPrice も更新せず renderPrice() も呼ばない）。
                     ＝ PDP の listPrice > price は常に同梱マスターの 4200 対 3200 を
                     見ており、本番DBを 4200 にしても偽にならない。
       🔴🔴 したがって【PDP は ① の日付だけが頼り】。listPriceUntil を消したり
          未来にずらしたりすると、PDP の取り消し線を止めるものが何も無くなる。
          「二重だから日付を直し忘れても大丈夫」は PDP には当てはまらない。
          さらに PDP には 60秒の再評価が無いので、商品ページを開いたまま日付をまたいだ
          タブには取り消し線が残る（カード側は limited-stock.js 末尾の
          setInterval(apply, 60*1000) と hookAround('refreshProductCards') で消える）。
          → PDP を自己修正させるには pdpApplyStock() から renderPrice() を呼ぶ必要が
             あるが、renderPrice() を引数無しで呼ぶとパック数の選択状態（1925行の
             override）が基準価格に戻るため、安易に足さないこと。
       🔴 stripePriceId は空のままにする。固定額の Price ID が付くと、シートの price を
          変えても旧価格で請求される（⑤価格変更の罠）。
       🔴 同じリブロースを使う P062「霜降り焼肉」とは別商品・別在庫。
          説明文で「焼肉用に厚く切ったもの」との違いが読めるようにしてある。
       🔴 components は持たせない（単品）。P098 セットの構成品として名前で引かれるので、
          この行を消すと validateStockBeforeCheckout が fail-open で素通りし売り越す。 */
    {
      productId: 'P097', variantId: 'RIBROAST-SLICE', sku: 'EDA-RIBSLICE-200',
      stripePriceId: '',
      name: 'リブローススライス', variant: '1袋 200g',
      price: 3200, weight: 200, stock: 20, temp: '冷凍',
      /* 🔴 listPrice = 12/21 からの価格。取り消し線で併記する（2026-12-16 田崎さん決裁）。
         listPriceUntil を過ぎたら併記だけ消える。商品カードと商品ページは残る
         （終了日を持たない定番商品なので limitedUntil は付けない）。 */
      listPrice: 4200,
      listPriceUntil: '2026/12/20 23:59',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Rib Loin Slice',
      limitedTotal: 20,
      limitedStartAt: '2026/12/17 00:00',
      description: 'リブロースの中心「リブロース芯」を薄切りにしています。サシが細かく入っていて、すき焼き・しゃぶしゃぶにすると脂の甘みがだしに溶けます。同じリブロースでも、焼肉用に厚く切った「霜降り焼肉」とは切り方と使いどころが違います。冷凍便でお届けします。',
      images: ['public/images/products/drive/ribroast-slice.jpg']
    },

    /* ===== 赤身ウデスライス（P099）2026-12-16 田崎さん決裁 =====
       🔴 単品では売らない。店頭にカードを作らない。P098「スライス4種セット」の
          構成品としてだけ使う内部商品。
       🔴 それでも products / このファイルの両方に登録が要る。理由（2026-12-16 コード実測）:
          ・GAS 側（決済・在庫）… validateStockBeforeCheckout と
            decrementStockAfterOrder は products シートを直接読み、expandBundles_ で
            name をキーに引く。published 列は一切見ない。
            登録しないと fail-open で在庫上限が効かず売り越す。
          ・フロント側（残数表示）… public_catalog は products を published で
            絞らずに全行返す（gas/Code.gs 3929行。絞っているのは gifts と plans だけ）。
            products-loader.js は全行を normalize したうえで applyBomStock を
            かけるので、published:false の行も構成品として解決できる。
          ・このファイル側 … GAS が落ちたときは applyBomStock(masterList()) が
            このファイルだけで走る（products-loader.js 293行）。ここに無いと
            solve() が null を返し、セットの残数が凍った値のまま出る。
       🔴 published: false なので、どのページのカード生成もこの商品を拾わない
          （カードは全部ハードコードで、この商品のカードは作っていない）。
       原価の根拠（2026-12-16・仕入れ台帳＋加工台帳の実績）:
          仕入 ¥4,500/kg（仕入れ台帳 全行一律）＋ スライス加工賃 ¥590/kg（Jコーポ直近）
          ÷ 歩留 ÷ 5 ＝ 200g あたりの原価。
          歩留56%（ウデ6ロットの焼肉カット平均55.87%）で ¥1,818、
          歩留69%（ソトモモのスライス実績並み）で ¥1,475。ウデのスライス歩留は実績ゼロ。
       🔴 ウデのスライス加工は【一度も発注したことがない】。加工台帳のウデ10行は
          全部「焼肉カット」。2026-12-16 時点で現物はまだ無く、田崎さん確認で
          「ウデは来週入る。12/27 のお届けには間に合う」。この前提で stock 20 を
          先に入れてある（＝入荷前から売れる状態で出す、という田崎さんの判断）。
       🔴 ロット台帳の「入荷済」チェックで自動加算されると二重になる。
          この20は実棚への先入れなので、入荷時は加算ではなく実数への上書きにすること。 */
    {
      productId: 'P099', variantId: 'AKAMI-UDE-SLICE', sku: 'EDA-UDESLICE-200',
      stripePriceId: '',
      name: '赤身ウデスライス', variant: '1袋 200g',
      price: 2900, weight: 200, stock: 20, temp: '冷凍',
      published: false,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Lean Chuck Slice',
      description: '前脚の「ウデ」を薄切りにしています。よく動く部位で繊維が細かく、薄く引くと赤身の味がまっすぐ出ます。すき焼き・しゃぶしゃぶに。',
      images: ['public/images/products/drive/akami-ude-slice.jpg']
    },

    /* ===== スライス4種セット（P098）2026-12-16 田崎さん決裁 =====
       2026-12-11 に「スライス3種セット ¥7,600」として決裁したものを、12-16 に
       4種・計800g・¥9,980 へ変更した（公式LINE 12/17 18:30 配信に合わせる）。
       会期 12/17(木) 00:00 〜 12/20(日) 23:59。表示も 12/20 23:59 まで
       （limitedSoldOutAt と同値。12/21 00:00 にカードごと消える）。
       🔴 ここを 12/21 以降にずらさないこと。理由は下の limitedUntil のコメント。

       🔴🔴 名前と表示の使い分け（2026-12-16 田崎さん指示。ここが一番の地雷）
          商品名そのものの改称は【やらない】。お客様に部位が伝わればよい、という指示。
          ・components の name … 実在する商品名と完全一致。
            「霜降スライス」「リブローススライス」「赤身スライス」「赤身ウデスライス」。
            🔴 ここを部位名（カタロース 等）に書き換えると、決済・在庫自動減算・
               在庫チェックが全部 name の完全一致で引いているので黙って壊れる。
          ・variant / description / カードの product-stat-item … 【部位名で書く】。
            カタロース／リブロース／ソトモモ／ウデ（2026-12-16 に「霜降り」「赤身」の冠を外した）。
            こちらは表示テキストなので、どう書いても在庫には影響しない。

       🔴 components あり＝isBom。applyBomStock が構成品4品の最小値で stock を上書きする。
          実売上限は構成品の在庫であって、下の2つの数字ではない。
          ・stock: 20 … 取得失敗時のフォールバック。2026-12-16 に田崎さん指示で
            構成品を20にそろえたので最小値は20。本番DB I94 と対で直すこと
          ・limitedTotal: 15 … limited-stock.js を動かすための起動条件。
            isBom なので「◯セット限定」の総数バッジには出ない
       🔴 商品名を「スライス3種セット」から変えたので、名前で引いている箇所を
          対で直してある（2026-12-16 時点で全2箇所）:
            ・public/js/sale-close.js の CLOSE_AT のキー
            ・products.html のカードの data-limited-scope / data-limited-prestart /
              .product-name
          本番DB products 行94 の name もこの名前に直すこと。
          まだ一度も発売していない＝過去の注文に旧名は1件も無いので、
          orders 側の突合漏れは起きない（2026-12-16 全151件を照合して確認）。
       🔴 構成品の在庫は【本番DBが正】。このファイルの各商品の stock は取得失敗時の
          フォールバック。2026-12-16 時点の本番DB実値 … 霜降スライス I28=44 /
          リブローススライス I93=15 / 赤身スライス I5=15 / 赤身ウデスライス=未登録(0)。
       🔴 霜降スライス・リブローススライス・赤身スライスは【単品でも売っている】。
          セットが売れると単品の在庫も同じだけ減る。赤身ウデスライスだけは
          単品で売らない（published:false・カード無し）。
       🔴 listPrice は【入れていない】（2026-12-16）。取り消し線が成立する条件は
          「会期中ずっと、構成品の全部が実際にその価格で単品でも買えること」。
          赤身ウデスライスを単品で売らないと決めた時点で、4品の単品合計
          ¥12,400 は成り立たない。
          ・単品で買える3品の合計は ¥9,500（霜降3,700＋リブ3,200＋ソトモモ2,600）で、
            セット価格 ¥9,980 のほうが【高い】。3品合計との比較も使えない。
          ・田崎さんが「ウデも単品で出す」に戻した場合にだけ listPrice: 12400 を
            足す。足すときは products.html のカードの product-price に
            <span class="was-label">通常</span><s>&yen;12,400</s> も対で入れる。
            この2箇所だけ。価格 9980 と components は触らない。
       🔴 12/21 00:00 でカート残の栓を締める＝public/js/sale-close.js に登録済み。
          limitedSoldOutAt('2026/12/20 23:59') は parseUntil が秒を :59 に補うので
          12/21 00:00 に店頭から消えて新規のカート追加が止まる。sale-close.js は秒を
          補わないので、すでにカートに入れている分の猶予なしで同時に締まる。 */
    {
      productId: 'P098', variantId: 'SLICE4-SET', sku: 'EDA-SLICE4-SET',
      stripePriceId: '',
      name: 'スライス4種セット', variant: 'カタロース200g / リブロース200g / ソトモモ200g / ウデ200g / 計800g',
      price: 9980, weight: 800, stock: 20, temp: '冷凍',
      published: true,
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Slice 4 Cuts Set',
      /* 🔴 name は実在する商品名と完全一致。部位名に書き換えないこと（上のコメント参照）。 */
      components: [
        { name: '霜降スライス',       qty: 1 },
        { name: 'リブローススライス', qty: 1 },
        { name: '赤身スライス',       qty: 1 },
        { name: '赤身ウデスライス',   qty: 1 }
      ],
      limitedTotal: 15,
      limitedStartAt:   '2026/12/17 00:00',
      limitedSoldOutAt: '2026/12/20 23:59',
      /* 🔴 limitedUntil は limitedSoldOutAt と同じ 12/20 23:59 にそろえてある。
         ずらして 12/21 以降にすると、販売停止後もカードが表示されたまま残り
         （limited-stock.js の activeLimited 117行）、12/21 にリブローススライスが
         値上げされたあとも古い価格のカードが出続ける。
         12/21 00:00 にカードごと消す＝取り外し忘れの事故が起きない。 */
      limitedUntil:     '2026/12/20 23:59',
      limitedUnit: 'セット',
      /* 🔴 説明文は 2026-12-16 田崎さん指定の7行だけ。一字一句この通り。
         もともと下にあった部位の解説1段落は、同日「これいらない」で削除した。
         🔴 そのとき「冷凍便でお届けします。」も一緒に消えている。ページ上の
            温度帯の記載は説明文の外に3箇所残っているので表示は欠けない
            （スペック帯の「冷凍便でお届け」／統計の「冷凍で保存」／
            商品仕様の「保管 冷凍 (-18°C 以下)」）。説明文に勝手に戻さないこと。
         🔴 product.html の renderDescription は「・」で始まる行だけを箇条書きにし、
            それ以外の行は段落で出す（2026-12-16 にそう直した）。だから
            見出し2行＝段落 / 部位4行＝箇条書き / 本文＝段落、で出る。
         会期は 12/17 00:00〜12/20 23:59 の4日間、お届けは 12/27 以降＝年末。
         「年末限定」は【この商品が年末だけの品である】という意味で、
         「年末まで買える」という意味ではない。締切そのものは limitedSoldOutAt から
         帯に出るので、ここに日付は書かない（日付をベタ書きすると会期が動いたとき
         本文だけ古くなる。この repo は HTML/JS に日付を書かない方針）。
         🔴 P097 リブローススライスには絶対に書かないこと。あれは 12/21 以降も
            ¥4,200 で定番として売り続ける商品で、限定なのは価格だけ。
            商品そのものを限定と書くと嘘になる。
         🔴 2026-12-16 田崎さん判断：提供写真をそのまま使用
         （4皿が霜降りに見える件は承知のうえ。「※画像はイメージです」の追記もしない）。 */
      description: '年末限定特別価格\n豪華スライス4種セット。\n以下の部位が同梱されています。\n・カタロース\n・リブロース\n・ソトモモ\n・ウデ',
      images: ['public/images/products/drive/slice4-set.jpg']
    },
    /* ===== 訳あり切り落とし（会員限定ページ line-members-wakeari.html の商品）=====
       🔴 訳あり・不揃い品は images の2枚目に必ず fusoroi-sample.jpg（実物の一例）を入れる。
          説明文と実物写真はカードではなく【この商品詳細ページ】に置く（2026-09-02 ryotaro指示）。
       通常の「切り落とし」(P005 ¥1,600) とは別商品で、在庫も別枠（componentsなし）。 */
    /* ===== 会員限定セット（line-members.html の商品）=====
       🔴 2026-09-03 追加。ここに無いと product.html?id=P033 / P034 が
          サーロインに化ける（会員限定ページのカードから詳細へ飛べるようにするため必須）。
       products シートでは published=false（通常の一覧には出さない）。値はシートが正。 */
    {
      productId: 'P033', variantId: 'YAKINIKU-SET-2', sku: 'EDA-YAKINIKU-SET2',
      stripePriceId: '',
      name: 'LINE会員限定 焼肉2種セット', variant: '赤身焼肉200g＋バラ焼肉200g',
      price: 3800, weight: 400, stock: 13, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Members Yakiniku Set',
      description: '赤身のうまみのウデと、脂ののったトモバラ。1袋ずつ買うより500円お得な公式LINE会員限定セット。ご家庭の焼肉・BBQに。',
      images: ['public/images/products/drive/yakiniku-set-2.jpg']
    },
    {
      productId: 'P034', variantId: 'SHIMOFURI-MEMBER', sku: 'EDA-SHIMO-MEMBER',
      stripePriceId: '',
      name: 'LINE会員限定 霜降スライス まとめ買い', variant: '200g×2袋 ／ 200g×3袋',
      price: 6280, weight: 400, stock: 41, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Members Marbled Slice Bulk',
      description: '肩ロースの霜降りを薄切りに。夏は冷しゃぶで、たれを変えるだけで最後まで飽きません。1袋ずつ買うより2袋で1,120円、3袋で2,720円お得です。',
      images: ['public/images/products/drive/shimofuri-slice.jpg']
    },
    /* ===== 限定　和牛ミンチ（会員限定ページ line-members-osusume.html の商品）=====
       🔴 2026-09-03 追加。ここに無いと product.html?id=P042 がサーロインに化け、
          不揃い品セットの「まとめてご注文」にも出せない。値は products シートが正。 */
    {
      productId: 'P042', variantId: 'GENTEI-MINCE', sku: 'EDA-GENTEI-MINCE-200',
      stripePriceId: '',
      name: '限定　和牛ミンチ', variant: '1袋 200g',
      price: 2400, weight: 200, stock: 10, temp: '冷凍',
      /* 🛒 まとめ買いの選択肢（商品ページ product.html 用）— 2026-11-15 田崎さん指示。
         この品は1袋売りを作らない＝2袋／3袋の2択（最低2袋から）。会員限定ページ
         (line-members.html / line-members-osusume.html)と同じ値をそのまま使う。
         🔴 t（ラベル）は会員限定ページと1文字も変えない（GASの在庫減算が読む）。
         🔴 listPrice は比較用の「通常のミンチ」(P010B) 200g ¥1,350。
            price(2400) より小さいので単体では取り消し線にならず、
            2つ/3つを選んだときだけ ¥2,700 / ¥4,050 との比較が出る。
         🔴 price(2400) は2袋の価格。選択肢を描くと内容量が「2袋 計400g」に直る。 */
      listPrice: 1350, compareName: '通常のミンチ', limitedUnit: '袋',
      variantsLabel: '袋数',
      variants: [
        { t: '2つセット', p: 2400, id: 50903002400202 },
        { t: '3つセット', p: 3050, id: 50903002400203 }
      ],
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Gentei Wagyu Minced',
      description: '和牛のミンチ。ハンバーグ、そぼろ、ミートソースに。2袋からのお届けです。',
      images: [
        'public/images/products/drive/minced.jpg'
      ]
    },
    {
      productId: 'P041', variantId: 'WAKEARI-KIRI', sku: 'EDA-WAKEARI-KIRI-200',
      stripePriceId: '',
      name: '訳あり切り落とし', variant: '1袋 200g',
      price: 1130, weight: 200, stock: 20, temp: '冷凍',
      /* ⛔ 2026/11/04〜11/30 は販売停止（2026-11-04 田崎さん指示）。
         期間限定の P076「訳あり切り落とし 期間限定」(50パック) は、この P041 と
         同じ現物を売る。両方開けておくと同じ肉を二重に売り、しかも同じものが
         ¥900 と ¥1,200 で同時に買える状態がお客様に見える。だから期間中は
         P041 を閉じて P076 だけで売る。
         🔴 止め方は limitedStartAt（発売前ゲート）。12/01 00:00 まで
            product.html?id=P041 の購入導線（数量・カート・ギフト・stickyCTA）が
            閉じ、「12月1日 発売予定です」に差し替わる。**12/1 に自動で戻る。**
         🔴 stock を 0 にする手は使わない。在庫0は「予約」として決済が通る仕様で、
            止めたことにならない（2026-10-13 に実害で判明）。
         🔴 本番 products シートの P041（price 1200 / stock 30 / published TRUE）は
            触っていない。products-loader.js の keep() がシートに列が無い限り
            ここの値を引き継ぐので、シート操作なしで効く。
         🔴 会員限定ページ 2枚（line-members.html / line-members-wakeari.html）は
            limited-stock.js を読み込まないので別口。各カードの endAt で閉じてある。
         ✅ 2026-12-29 に後片付け済み（下の「限定枠を外した」コメントを参照）。 */
      /* 🧹 2026-12-29 会期切れの limitedTotal: 30 / limitedStartAt: '2026/12/01 00:00'
         の2行を外した。P100「訳あり切り落とし 3つセット」の構成品にするため
         在庫を 0 → 20 に戻したのに合わせた後片付け。
         ⚠️ 事実関係（実機で確認）: 外す前も「残り20袋」は**出ていなかった**。
            limited-stock.js は在庫があるあいだ .limited-left を空にし、中身が
            空の行は行ごと、全行が空なら帯ごと display:none にする（2026-10-11 の
            「残数を出さない」決裁への対応が実装済み）。総数バッジ「30袋限定」も
            showTotal = !isBom && !!until の条件で、limitedUntil を持たない
            この品では出ない。＝今回の削除は表示上は no-op。
         外した理由:
         ① 会期（limitedStartAt 2026/12/01）はとうに過ぎていて、もう何の制御も
            していない。残しておくと limited-stock.js の activeLimited に
            載り続け、在庫や会期の条件が変われば帯が出うる状態が残る。
         ② 「残り◯個」「◯個限定」を出さないのが田崎さんの決裁
            （2026-08-31 / 2026-10-11）。訳あり単品 P079〜P087 は
            products-master.js に limited* を1つも持たない形なので、それに揃えた。
            （会員限定ページ ITEMS 側の limitedTotal: 0 は別フィールドで、
              このファイルの limitedTotal とは無関係。混同しないこと。）
         🔴 limitedTotal だけ外すと limited-stock.js の対象から外れて
            limitedStartAt も効かなくなる。誤解を残さないよう2行とも外した。
         🔴 limitedSoldOutAt / limitedUntil はもともと入っていない（確認済み）。
         🔴 本番 products シートの P041（published TRUE / stock 20）は触っていない。
         ⏪ 再び期間限定で売るときは limitedTotal を 1 以上にして
            limitedStartAt / limitedSoldOutAt / limitedUntil を入れ直すこと。 */
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Kiriotoshi',
      description: '江田和牛の切り落としを200gずつ脱気包装にしました。冷凍する過程で表面の色が濃くなった部分が混ざるため、通常の切り落とし 200g ¥1,600 より1袋400円お安くしています。中身は同じ江田和牛です。煮込み、炒め、丼にそのまま使えます。2枚目が実際の商品の一例です。',
      images: [
        'public/images/products/drive/kiriotoshi-2026.jpg',
        'public/images/products/drive/fusoroi-sample.jpg'
      ]
    },
    /* ===== 訳あり切り落とし 期間限定（賞味期限 2026/12/15・P076）=====
       2026-11-04 田崎さん指示。賞味期限が近い在庫を期間限定で値下げして売り切る。
       🔴 通常の「切り落とし」(P005 ¥1,600) とも、通年の「訳あり切り落とし」(P041 ¥1,200)
          とも **名前が別** であること。GAS の在庫減算・決済・在庫チェックは products の
          name の完全一致でしか動かないので、同名にすると別商品の在庫から減る。
       🔴 1/3/5パックは **別商品ではなく数量バリアント** にしてある。
          gas/Code.gs の variantUnits が /([2-9])\s*(?:つ|個)\s*セット/ を読むので
          「3つセット」=3口 /「5つセット」=5口 で stock が正しく減る。
          3商品に分けると在庫が3つの別プールになり、同じ現物を三重に売る。
       🔴 limitedTotal が 0 だと public/js/limited-stock.js の対象外になり、
          期間制御（発売前・販売停止・表示終了）が一切効かない。必ず 1 以上にする。
       ⚠️ 販売期間は 2026/11/04〜2026/11/30 で田崎さん確定（2026-11-04）。
          最終注文 11/30 → 最短お届け3日で 12/3 着、賞味期限 12/15 まで12日残る。
       ✅ 50パックで田崎さん確定（2026-11-04）。
          ここは取得失敗時のフォールバックで、正は products シート。
       🔴 写真は kiriotoshi-2026.jpg の1枚だけ（2026-11-04 田崎さん指示）。
          訳あり品は2枚目に fusoroi-sample.jpg を入れる決まりがあるが、ラベルの
          賞味期限が「27.2.6」と読めて 12/15 の訴求と食い違うため今回は入れない。
          賞味期限は商品説明の本文に明記してある。 */
    {
      productId: 'P076', variantId: 'WAKEARI-KIRI-GENTEI', sku: 'EDA-WAKEARI-KIRI-GENTEI-200',
      stripePriceId: '',
      name: '訳あり切り落とし 期間限定', variant: '1袋 200g',
      /* price / stock は GAS(products シート)のライブ値で上書きされる。ここはフォールバック */
      /* listPrice は取り消し線の定価。店頭の通常「切り落とし」(P005) 200g ¥1,600 が基準。
         ¥1,200 の P041 は会員限定ページの価格で、一般のお客様が見られる売価ではないので
         比較対照にしない（2026-11-04）。 */
      price: 900, listPrice: 1600, weight: 200, stock: 50, temp: '冷凍',
      /* 🛒 パック数の選択肢（商品ページ product.html 用）— 2026-11-04 田崎さん指示。
         🔴 t（ラベル）は products.html / shop.html のカードの data-variants と
            **1文字も変えない**。GAS の variantUnits が /([2-9])\s*(?:つ|個)\s*セット/ で
            読むので「3つセット」=3口 /「5つセット」=5口 として stock が減る。
            「3パック」「3袋セット」等に書き換えると ×1 でしか減らず売り越す。
         🔴 id もカードと同じ数値にそろえてある。カート行のキーなので、
            違う値にすると一覧から入れた分と商品ページから入れた分が別行になる。
         🔴 価格は 900 / 2,500 / 3,980 で田崎さん確定（2026-11-04）。変更禁止。
            在庫は50パックの1プール。3つセットは3口、5つセットは5口。
         ⚠️ price（1つの売価）を変えるときは下の p も一緒に直す。
            この variants は products シートに列が無く、ここだけが正。 */
      variantsLabel: 'パック数',
      /* 3つ・5つセットの取り消し線に添える「何と比べた額か」で使う商品名（2026-11-04）。
         比べているのは、いま店頭で売っている通常の「切り落とし」200g ¥1,600（P005）。
         listPrice(1600) × 袋数 が比較額になる。
         🔴 この名前を空にすると比較の1文ごと出なくなる（金額だけが出ることはない）。
         🔴 P076 自身の1袋 ¥900 と取り違えられない書き方にすること。 */
      compareName: '通常の切り落とし',
      variants: [
        { id: 51104009000761, t: '1つ',     p: 900  },
        { id: 51104009000762, t: '3つセット', p: 2500 },
        { id: 51104009000763, t: '5つセット', p: 3980 }
      ],
      limitedTotal: 50,
      limitedStartAt:   '2026/11/04 00:00',   /* 2026-11-21 田崎さん確定: 11/4〜11/23 に前倒し */
      /* 最終販売日 11/23 23:59 ／ 最終配送日 11/25 ／ 最終お届け日 11/27
         （賞味期限 2026/12/1 に間に合わせるため。2026-11-21 田崎さん指示） */
      limitedSoldOutAt: '2026/11/23 23:59',
      limitedUntil:     '2026/11/23 23:59',
      limitedUnit: '袋',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Wakeari Kiriotoshi Limited',
      description: '江田和牛の切り落としを200gずつ脱気包装にしました。冷凍する過程で表面の色が濃くなった部分が混ざります。中身は通常の切り落としと同じ江田和牛です。賞味期限が2026年12月1日の在庫を、期間限定でお安くしました。煮込み、炒め、丼にそのまま使えます。お届け後はお早めにお召し上がりください。',
      images: [
        'public/images/products/drive/kiriotoshi-2026.jpg'
      ]
    },
    {
      productId: 'P039', variantId: 'TABEKURABE-A', sku: 'EDA-TABEKURABE-A',
      stripePriceId: '',
      name: 'Aセット｜赤身ステーキ2枚＋ミスジ1枚', variant: '赤身ステーキ200g×2 ＋ ミスジステーキ150g×1',
      price: 9270, listPrice: 10300, weight: 550, stock: 7, temp: '冷凍',
      limitedTotal: 7,
      limitedSoldOutAt: '2026/08/31 23:59',
      limitedUntil:     '2026/09/01 12:00',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Tasting Set A',
      description: '同じ焼き方で、赤身とサシを食べ比べ。モモの中心から取った赤身ステーキを2枚に、一頭からわずかしか取れないミスジを1枚。赤身をしっかり食べたい方はこちら。',
      images: ['public/images/products/drive/tabekurabe-a.jpg']
    },
    {
      productId: 'P040', variantId: 'TABEKURABE-B', sku: 'EDA-TABEKURABE-B',
      stripePriceId: '',
      name: 'Bセット｜ミスジ2枚＋赤身ステーキ1枚', variant: 'ミスジステーキ150g×2 ＋ 赤身ステーキ200g×1',
      price: 9360, listPrice: 10400, weight: 500, stock: 3, temp: '冷凍',
      limitedTotal: 3,
      limitedSoldOutAt: '2026/08/31 23:59',
      limitedUntil:     '2026/09/01 12:00',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Tasting Set B',
      description: '同じ焼き方で、赤身とサシを食べ比べ。一頭からわずかしか取れないミスジを2枚に、赤身ステーキを1枚。希少部位を主役にしたい方はこちら。',
      images: ['public/images/products/drive/tabekurabe-b.jpg']
    },
    /* ===== 刃（YAIBA）コラボ 特別セット品 — 2026-09-25 =====
       株式会社ITADAKI（山口県下松市）のタレ「刃」との共同商品。
       価格・商品説明は刃公式サイト(itadaki-yaiba.com)の記載に合わせている。
       🔴 products シート(本番DB)にも2行を登録すること。未登録だと
          ①在庫チェックが fail-open で売り越す ②PDPリンクが切れて
          「お取り扱いを終了しました」になる。 */
    {
      productId: 'P049', variantId: 'YAIBA-YS-SET', sku: 'EDA-YAIBA-YS',
      stripePriceId: '',
      name: 'YAIBA × 江田和牛 焼肉200g / ステーキ200g', variant: '赤身焼肉 200g ＋ 赤身ステーキ 200g',
      price: 10800, weight: 400, stock: 10, temp: '冷凍',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'YAIBA × EDA Wagyu',
      description: '六十年の家族の味を、最高峰の素材で再構築した JAPANESE EXPERIENCE SAUCE「刃」。沖縄産アップルバナナ、和歌山産あら川の桃、鳥取産西条柿、香川産和三盆。化学調味料も保存料も使わず、希少な果実の個性が溶け合う一点だけを掬い取ったタレです。',
      images: [
        'public/images/products/drive/yaiba-set.jpg?v=5',
        'public/images/products/drive/yaiba-yakiniku.jpg?v=5',
        'public/images/products/drive/yaiba-steak.jpg?v=5'
      ]
    },
    {
      productId: 'P050', variantId: 'YAIBA-ROAST-SET', sku: 'EDA-YAIBA-ROAST',
      stripePriceId: '',
      name: 'YAIBA × 江田和牛 プレミアム生ロースト200g', variant: 'プレミアム生ロースト 200g',
      /* 2026-12-11 田崎さん指示「ローストビーフ全部売り切れにしといて」。
         本番 products シートの stock も 0 にしてある（こちらは通信できない時のフォールバック）。
         noPreorder を書かないと在庫0でも「◯月◯日〜お届け／予約可」で売れ続ける。 */
      price: 7400, weight: 200, stock: 0, noPreorder: 'TRUE', temp: '冷凍',
      /* 🛒 ローストビーフの本数（2026-11-22 田崎さん指示）。
         ベースは「刃のソース ＋ 生ロースト200g」で ¥7,400。
         2つセットは 生ロースト200g×2（計400g）＋ 刃のソース1本 で ¥11,000
         （2026-11-22 田崎さん決裁。ソースは2本ではなく1本）。
         🔴 t（ラベル）は shop.html / products.html のカードの data-variants と
            1文字も変えない。GAS の variantUnits_ が
            /([2-9])\s*(?:つ|個)\s*セット/ で読むので「2つセット」で2口として
            stock が減る。「2本」「2本セット」に書き換えると ×1 でしか減らず売り越す。
         🔴 ソースの本数はラベルと説明文の両方に明記する（書かないと問い合わせになる）。
            2つセットでもソースは1本。肉だけが2つになる。
         🔴 hideBulkSaving: まとめ買いの「¥◯お得」を出さない。1つ×2個（¥14,800）と
            2つセット（¥11,000）は中身が違う（ソース2本 vs 1本）ので、差額を
            「お得額」として出すと比較対照が成立しない（2026-11-22 判断）。 */
      /* 🫙 刃ソースの追加を選択肢の中に入れた（2026-11-22 田崎さん指示）。
         別建てのアドオン枠（赤字の囲み＋追加するボタン）はこの商品では出さない。
         🔴 addSauce を持つ選択肢は、カートに2行積む（P050 と P091）。
            在庫は商品名の完全一致でしか引かないので（GAS decrementStockAfterOrder）、
            ソースを P050 のバリアントにしてしまうと P091 の在庫が減らない。
            実際に積むのは pdpPushToCart。
         🔴 base には「肉の中身が同じ選択肢の id」を入れる。カートに積む
            variantId / variant / price はその base のものを使う＝
            GAS の variantUnits が読むラベルが従来と1文字も変わらない。
            p（¥10,640 / ¥14,240）は画面に出す合計額で、カートには積まない。
         🔴 ラベルに「2つセット」を残すこと。変えると ×1 でしか在庫が減らず売り越す。 */
      /* 🔴 t = カートに積む文字列。d = 画面に出す文字列。別物にしてある。
         GAS の variantUnits_ は /([2-9])\s*(?:つ|個)\s*セット/ で口数を読むので、
         t から「2つセット」が消えると1口としか数えられず売り越す。t は触らない。
         読みやすい「ローストビーフ2本 ／ 刃ソース1本」は d 側に書く
         （2026-11-22 田崎さん指示「お肉が何本・刃ソースが何本かが分かれば大丈夫」）。
         🔴 shop.html / products.html のカードの data-variants もカート側の文字列なので
            そちらは t と同じまま。画面表示だけを d で変えている。 */
      variantsLabel: 'ローストビーフの本数 ／ 刃ソースの本数',
      variants: [
        { id: 50925010800021, t: '1つ（ソース1本）',     d: 'ローストビーフ1本 ／ 刃ソース1本', p: 7400  },
        { id: 50925010800023, t: '1つ ＋ 刃ソースもう1本（ソース2本）', d: 'ローストビーフ1本 ／ 刃ソース2本', p: 10640, base: 50925010800021, addSauce: 1 },
        { id: 50925010800022, t: '2つセット（ソース1本）', d: 'ローストビーフ2本 ／ 刃ソース1本', p: 11000 },
        { id: 50925010800024, t: '2つセット ＋ 刃ソースもう1本（ソース2本）', d: 'ローストビーフ2本 ／ 刃ソース2本', p: 14240, base: 50925010800022, addSauce: 1 }
      ],
      hideBulkSaving: true,
      limitedUnit: '本',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'YAIBA × EDA Wagyu',
      description: '江田和牛の赤身を、岩塩のみで仕上げたプレミアム生ロースト。味つけは岩塩だけ。余計なものを足さず、肉そのものの香りと甘みを残しました。合わせるのは、六十年の家族の味を最高峰の素材で再構築した JAPANESE EXPERIENCE SAUCE「刃」。沖縄産アップルバナナ、和歌山産あら川の桃、鳥取産西条柿、香川産和三盆。化学調味料も保存料も使わず、希少な果実の個性が溶け合う一点だけを掬い取ったタレです。生ロースト200gに刃のソースを1本お付けします。2つセットは生ロースト200gが2本（計400g）で、刃のソースは1本です。',
      images: ['public/images/products/drive/yaiba-roast.jpg?v=5']
    },
    /* ===== 刃ソース単体（アドオン用）— 2026-11-22 田崎さん指示・承認待ち =====
       全商品の「無添加 刃ソースもつける」ボタンで積まれる行の正本。
       🔴 temp は「冷凍」。お肉と同じ便で同梱するため。「常温」にすると
          checkout.html の RICE_TITLES / GAS の riceShipping_ が常温便として拾い、
          送料が ¥1,100 余計にかかる（お米と同じ扱いになる）。
       🔴 category は 'sauce'。'rice' にしても同じ事故になる。
       🔴 name は products シート(本番DB)の name と1文字も変えない。
          decrementStockAfterOrder は商品名の完全一致でしか在庫を引かない。
       🔴 本番 products シートに同じ内容の1行を足すこと（承認後）。
          未登録だと在庫チェックが fail-open で売り越す。
       🖼 画像はソース単体のカット yaiba-sauce.jpg（2026-11-25 差し替え済み）。 */
    {
      productId: 'P091', variantId: 'YAIBA-SAUCE-80', sku: 'EDA-YAIBA-SAUCE-80',
      stripePriceId: '',
      name: 'YAIBA JAPANESE EXPERIENCE SAUCE', variant: '1本 80ml',
      price: 3240, weight: 80, stock: 50, temp: '冷凍',
      category: 'sauce', categoryLabel: 'ソース', tagEn: 'YAIBA Sauce 80ml',
      description: '六十年の家族の味を、最高峰の素材で再構築した JAPANESE EXPERIENCE SAUCE「刃」。沖縄産アップルバナナ、和歌山産あら川の桃、鳥取産西条柿、香川産和三盆。化学調味料も保存料も使わず、希少な果実の個性が溶け合う一点だけを掬い取ったタレです。',
      images: ['public/images/products/drive/yaiba-sauce.jpg?v=6']
    },

    /* ===== エダチク米（自社田・ヒノヒカリ／常温便） =====
       🔴 米は常温便。送料は固定 ¥1,100(税込) で、冷凍便の「¥11,000以上 送料無料」の
          対象外。送料の規則は checkout.html の renderSummary と
          gas/Code.gs の riceShipping_ / calcShipping の2箇所に同じものが入っている。
       🔴 listPrice は「1月1日からの価格」(1,600円/kg 税抜=税込1,728円/kg)。
          price は12月31日までの価格(660円/kg 税抜)。
          🔴 これは「通常価格」ではない。販売実績ゼロで消費者庁の8週間ルールを
             満たさないため、過去価格としての二重価格表示は不当表示になる。
             画面には必ず「1月1日から ¥◯」という将来価格の形で出すこと。
             「通常価格」「定価」「○○%OFF」とは書かない。
       🔴 精米は受注後精米。一括表示（名称・原料玄米・内容量・精米年月日・販売者）は
          public/data/pdp-content.js の riceLabel から商品詳細ページに出る。 */
    {
      productId: 'P066', variantId: 'RICE-SEIMAI-5', sku: 'EDA-RICE-S-5KG',
      stripePriceId: '',
      name: 'エダチク米 精米 5kg', variant: '1袋 5kg',
      price: 3564, weight: 5000, stock: 60, temp: '常温',
      listPrice: 8640,
      category: 'rice', categoryLabel: '米', tagEn: 'Edachiku Rice (Milled) 5kg',
      description: '宮崎県の大地で牛と米を育てています。牛舎から出た堆肥を田んぼに入れ、刈り取った藁は牛の飼料になります。霧島連山のふもとで、循環させて育てた令和7年産のヒノヒカリです。単一原料米を、ご注文をいただいてから精米して、1袋 5kgでお送りします。常温便でのお届けです。',
      images: ['public/images/products/drive/rice-seimai.jpg']
    },
    {
      productId: 'P067', variantId: 'RICE-SEIMAI-10', sku: 'EDA-RICE-S-10KG',
      stripePriceId: '',
      name: 'エダチク米 精米 10kg', variant: '5kg×2袋',
      price: 7128, weight: 10000, stock: 30, temp: '常温',
      listPrice: 17280,
      category: 'rice', categoryLabel: '米', tagEn: 'Edachiku Rice (Milled) 10kg',
      description: '宮崎県の大地で牛と米を育てています。牛舎から出た堆肥を田んぼに入れ、刈り取った藁は牛の飼料になります。霧島連山のふもとで、循環させて育てた令和7年産のヒノヒカリです。単一原料米を、ご注文をいただいてから精米して、5kg×2袋でお送りします。常温便でのお届けです。',
      images: ['public/images/products/drive/rice-seimai.jpg']
    },
    {
      productId: 'P068', variantId: 'RICE-SEIMAI-15', sku: 'EDA-RICE-S-15KG',
      stripePriceId: '',
      name: 'エダチク米 精米 15kg', variant: '5kg×3袋',
      price: 10692, weight: 15000, stock: 10, temp: '常温',
      listPrice: 25920,
      category: 'rice', categoryLabel: '米', tagEn: 'Edachiku Rice (Milled) 15kg',
      description: '宮崎県の大地で牛と米を育てています。牛舎から出た堆肥を田んぼに入れ、刈り取った藁は牛の飼料になります。霧島連山のふもとで、循環させて育てた令和7年産のヒノヒカリです。単一原料米を、ご注文をいただいてから精米して、5kg×3袋でお送りします。常温便でのお届けです。',
      images: ['public/images/products/drive/rice-seimai.jpg']
    },
    {
      productId: 'P069', variantId: 'RICE-SEIMAI-20', sku: 'EDA-RICE-S-20KG',
      stripePriceId: '',
      name: 'エダチク米 精米 20kg', variant: '5kg×4袋',
      price: 14256, weight: 20000, stock: 8, temp: '常温',
      listPrice: 34560,
      category: 'rice', categoryLabel: '米', tagEn: 'Edachiku Rice (Milled) 20kg',
      description: '宮崎県の大地で牛と米を育てています。牛舎から出た堆肥を田んぼに入れ、刈り取った藁は牛の飼料になります。霧島連山のふもとで、循環させて育てた令和7年産のヒノヒカリです。単一原料米を、ご注文をいただいてから精米して、5kg×4袋でお送りします。常温便でのお届けです。',
      images: ['public/images/products/drive/rice-seimai.jpg']
    },
    {
      productId: 'P070', variantId: 'RICE-GENMAI-5', sku: 'EDA-RICE-G-5KG',
      stripePriceId: '',
      name: 'エダチク米 玄米 5kg', variant: '1袋 5kg',
      price: 3564, weight: 5000, stock: 30, temp: '常温',
      listPrice: 8640,
      category: 'rice', categoryLabel: '米', tagEn: 'Edachiku Rice (Brown) 5kg',
      description: '宮崎県の大地で牛と米を育てています。牛舎から出た堆肥を田んぼに入れ、刈り取った藁は牛の飼料になります。霧島連山のふもとで、循環させて育てた令和7年産のヒノヒカリです。単一原料米を、玄米のまま1袋 5kgで。ご家庭の精米機で、お好みの分づきに。常温便でのお届けです。',
      images: ['public/images/products/drive/rice-genmai.jpg']
    },
    {
      productId: 'P071', variantId: 'RICE-GENMAI-10', sku: 'EDA-RICE-G-10KG',
      stripePriceId: '',
      name: 'エダチク米 玄米 10kg', variant: '5kg×2袋',
      price: 7128, weight: 10000, stock: 15, temp: '常温',
      listPrice: 17280,
      category: 'rice', categoryLabel: '米', tagEn: 'Edachiku Rice (Brown) 10kg',
      description: '宮崎県の大地で牛と米を育てています。牛舎から出た堆肥を田んぼに入れ、刈り取った藁は牛の飼料になります。霧島連山のふもとで、循環させて育てた令和7年産のヒノヒカリです。単一原料米を、玄米のまま5kg×2袋で。ご家庭の精米機で、お好みの分づきに。常温便でのお届けです。',
      images: ['public/images/products/drive/rice-genmai.jpg']
    },
    {
      productId: 'P072', variantId: 'RICE-GENMAI-15', sku: 'EDA-RICE-G-15KG',
      stripePriceId: '',
      name: 'エダチク米 玄米 15kg', variant: '5kg×3袋',
      price: 10692, weight: 15000, stock: 6, temp: '常温',
      listPrice: 25920,
      category: 'rice', categoryLabel: '米', tagEn: 'Edachiku Rice (Brown) 15kg',
      description: '宮崎県の大地で牛と米を育てています。牛舎から出た堆肥を田んぼに入れ、刈り取った藁は牛の飼料になります。霧島連山のふもとで、循環させて育てた令和7年産のヒノヒカリです。単一原料米を、玄米のまま5kg×3袋で。ご家庭の精米機で、お好みの分づきに。常温便でのお届けです。',
      images: ['public/images/products/drive/rice-genmai.jpg']
    },
    {
      productId: 'P073', variantId: 'RICE-GENMAI-20', sku: 'EDA-RICE-G-20KG',
      stripePriceId: '',
      name: 'エダチク米 玄米 20kg', variant: '5kg×4袋',
      price: 14256, weight: 20000, stock: 6, temp: '常温',
      listPrice: 34560,
      category: 'rice', categoryLabel: '米', tagEn: 'Edachiku Rice (Brown) 20kg',
      description: '宮崎県の大地で牛と米を育てています。牛舎から出た堆肥を田んぼに入れ、刈り取った藁は牛の飼料になります。霧島連山のふもとで、循環させて育てた令和7年産のヒノヒカリです。単一原料米を、玄米のまま5kg×4袋で。ご家庭の精米機で、お好みの分づきに。常温便でのお届けです。',
      images: ['public/images/products/drive/rice-genmai.jpg']
    },
    {
      /* ============================================================
         肉の日セット 2本（2026-10-28 田崎さん指示・P074/P075）
         ※P075 は 2026-11-15 に「霜降り・赤身スライス食べ比べセット」へ改名して継続中
         10/29(木) 18:30 の肉の日配信で出す2品。PDP直リンクで販売する。

         🔴 products シートに行を足すだけでは PDP に出ない。
            product.html は window.EDA_PRODUCTS_MASTER を同期で読むが
            （1284行 `const all = ...products`）、products-loader.js の
            GAS fetch は非同期なので、このファイルに無い新商品は
            `!product` に落ちて「お取り扱いを終了しました」が出る。
            実測 2026-10-28: シート登録だけでは P074 が終了案内になった。
            新商品を出すときは必ずここにも並べること。

         🔴 在庫は構成品と食い合う。ヒレは単品に2枚残す指示のため
            セットは8。霜降スライスは在庫10をセットで使い切る。
         ============================================================ */
      productId: 'P074', variantId: 'NIKUNOHI-STEAK3', sku: 'EDA-NIKUNOHI-STEAK3',
      stripePriceId: '',
      name: '肉の日 ステーキ3種セット', variant: 'ヒレ150g＋サーロイン200g＋赤身ステーキ200g 計550g',
      price: 9800, listPrice: 11750, weight: 550, stock: 8, temp: '冷凍',
      published: false,  /* 2026-11-02 店頭から下げる（肉の日企画終了）。行は残す */
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Niku-no-Hi Steak Trio',
      components: [
        { name: 'ヒレステーキ', qty: 1 },
        { name: 'サーロインステーキ', qty: 1 },
        { name: '赤身ステーキ', qty: 1 }
      ],
      description: 'ヒレ150g・サーロイン200g・赤身ステーキ200gの計550g。ヒレは一頭から約3%だけの、繊維が細かい中心部。サーロインはロース芯、赤身はモモの中心から。1枚ずつ単品で買うと11,750円です。塩だけで、フライパンに90秒。冷凍便でお届けします。',
      images: ['public/images/products/drive/nikunohi-steak3.jpg']
    },
    {
      productId: 'P075', variantId: 'NIKUNOHI-SLICE2', sku: 'EDA-NIKUNOHI-SLICE2',
      stripePriceId: '',
      name: '霜降り・赤身スライス食べ比べセット', variant: '霜降スライス200g＋赤身スライス200g 計400g',
      price: 5900, listPrice: 6300, weight: 400, stock: 50, temp: '冷凍',
      published: false,  /* 2026-11-21 田崎さん指示で非表示。店頭のカードも撤去済み（旧: 2026-11-09 再公開／11-15 改名） */
      /* 🔴 販売期限 2026-11-15(日) 23:59（2026-11-15 田崎さん指示で 11/22 から前倒し）。
         公式LINEの配信文で「11/15(日)23:59まで」と締切を約束しているので、
         商品側にも必ず入れておく。limitedTotal が入っていないと
         limited-stock.js が作動せず締切の帯も自動停止も出ないため、
         分母として 50 を置く（products シートの stock と同じ数）。
         🔴 この品は components を持つセット＝isBom なので applyPdp の
            showTotal が false になり「50セット限定」の総数バッジは出ない。
            出るのは「11/15（日）23:59まで」と残り時間だけ。
            残りセット数の行は labelFor が空文字を返すので行ごと消える
            （残数を出さない方針＝2026-10-11／2026-11-09 田崎さん指示）。
         🔴 limitedSoldOutAt を過ぎると closeSales() が stock を 0 に落とし、
            PDPの購入導線も closePdpSales で閉じる＝11/16 以降は手作業不要。 */
      limitedTotal: 50,
      limitedSoldOutAt: '2026/11/15 23:59',
      limitedUntil: '2026/11/15 23:59',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Marbled & Lean Slice Duo',
      components: [
        { name: '霜降スライス', qty: 1 },
        { name: '赤身スライス', qty: 1 }
      ],
      description: '肩ロースの霜降りと、ソトモモの赤身を同量200gずつ。霜降りは薄く引くと脂の甘みがだしに溶け、赤身は繊維がしっかりしているぶん肉の味がまっすぐ出ます。同じ鍋に並べて、2種を食べ比べる400g。すき焼き・しゃぶしゃぶに。冷凍便でお届けします。',
      images: ['public/images/products/drive/shimofuri-akami-kurabe-set.jpg']  /* 2026-11-15 新しい商品写真に差し替え */
    },
    /* ===== 江田和牛 ハンバーグと平飼い鶏の食卓セット（P077）=====
       2026-11-09 田崎さん確定。単品合計 ¥4,120（ハンバーグ130g ¥760×3 ＋
       平飼い鶏 ムネ200g ¥920×2）→ ¥3,830（7%オフ）。
       🔴 name は products シート(E列)と1文字も変えない。決済も在庫減算も名前で引く。
       🔴 components は products シート(S列)が正。ここは取得失敗時のフォールバック。
       🔴 limited* はカードの data-limited-scope / data-limited-prestart を効かせるために
          入れてある。scope が無いと shop.html の LIMIT=2 プレビューから溢れて見えない。
          prestart は limitedStartAt が無いとカードごと消える(安全側)ので必ず対で置く。 */
    {
      productId: 'P077', variantId: 'HAMBURG-CHK-SET', sku: 'EDA-HAMBURG-CHK-SET',
      stripePriceId: '',
      name: '江田和牛 ハンバーグと平飼い鶏の食卓セット',
      variant: 'ハンバーグ130g×3＋平飼い鶏ムネ200g×2 計790g',
      /* price / stock は GAS(products シート)のライブ値で上書きされる。ここはフォールバック */
      price: 3830, listPrice: 4120, weight: 790, stock: 50, temp: '冷凍',
      published: true,
      /* 🔴 販売期限 2026-11-15(日) 23:59（2026-11-15 田崎さん指示）。
         それまで締切が一切入っておらず、翌日以降も買えてしまう状態だった。
         P075・P076・P078 と同じ方式でそろえる。
         limitedTotal が入っていないと limited-stock.js の対象外になり、
         締切の帯も自動停止も一切効かない。分母として 50 を置く
         （products シートの stock と同じ数）。
         🔴 この品は components を持つセット＝isBom なので applyPdp の
            showTotal が false になり「50セット限定」の総数バッジは出ない。
            出るのは「11/15（日）23:59まで」と残り時間だけ。
            残りセット数の行は labelFor が空文字を返すので行ごと消える
            （残数を出さない方針＝2026-10-11／2026-11-09 田崎さん指示）。
         🔴 limitedStartAt は置かない。すでに発売中なので開始ゲートを付けると
            カードが消える。カード側に data-limited-prestart も付けない。
         🔴 limitedSoldOutAt を過ぎると closeSales() が stock を 0 に落とし、
            PDPの購入導線も closePdpSales で閉じる＝手作業不要。
         🔴 締切を 2026-11-16(月)00:00 に変更（2026-11-15 田崎さん指示）。
            00:00 でカードが消えて新しくカートに入れられなくなる。
            そこから丸1日、すでにカートに入れている方の決済だけは受ける
            ＝在庫0は「予約」として通る既存の仕様をそのまま猶予に使う。
            その猶予の終わり（11/16 23:59）は public/js/sale-close.js が締める。
            🔴 この2つは対。日付を動かすときは sale-close.js も一緒に直す。 */
      limitedTotal: 50,
      limitedSoldOutAt: '2026/11/16 00:00',
      limitedUntil:     '2026/11/16 00:00',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Hamburg & Chicken Set',
      components: [
        { name: 'ハンバーグ', qty: 3 },
        { name: '平飼い鶏 ムネ', qty: 2 }
      ],
      description: '無添加の和牛ハンバーグ130gを3個と、平飼い鶏ムネ200gを2袋。ハンバーグの日と、鶏を使う日。一週間の食卓をまとめて。計790g。冷凍便でお届けします。',
      images: ['public/images/products/drive/hamburg-chicken-set.jpg']
    },
    /* ===== 無投薬の焼肉セット 800g（P078）=====
       2026-11-15 田崎さん承認。11/16(月)00:00 〜 11/22(日)23:59 の7日間・11セット限定。
       中身＝赤身焼肉200g ＋ バラ焼肉200g ＋ 平飼い鶏モモ200g ＋ 平飼い鶏ムネ200g（計800g）。
       単品合計 ¥6,200（¥2,400＋¥1,900＋¥980＋¥920）→ ¥5,980。
       🔴 name は products シート(E列)と1文字も変えない。決済も在庫減算も名前で引く。
       🔴 既存の P046「焼肉セット」とは別商品。名前を絶対に揃えない（同名にすると
          在庫減算が両方に当たる／当たらない事故になる）。
       🔴 limitedTotal=11 は表示の分母。実売上限は products シートの stock(=11)。
          律速は赤身焼肉の在庫11。
       🔴 残数（個数）は出さない。
       🔴 components は products シート(S列)が正。ここは取得失敗時のフォールバック。
       🔴 limitedStartAt が来るまではカードごと非表示＝当日の手動publishは不要。
          limitedSoldOutAt / limitedUntil で 11/22 23:59 に自動で締まる。 */
    {
      productId: 'P078', variantId: 'MUTOYAKU-YAKINIKU-800', sku: 'EDA-MUTOYAKU-YAKINIKU-800',
      stripePriceId: '',
      name: '無投薬の焼肉セット 800g',
      variant: '4品 各200g・計800g',
      /* price / stock は GAS(products シート)のライブ値で上書きされる。ここはフォールバック */
      price: 5980, listPrice: 6200, weight: 800, stock: 11, temp: '冷凍',
      published: true,
      limitedTotal: 11,
      limitedStartAt:   '2026/11/16 00:00',
      limitedSoldOutAt: '2026/11/22 23:59',
      limitedUntil:     '2026/11/22 23:59',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Antibiotic-Free Yakiniku Set',
      components: [
        { name: '赤身焼肉', qty: 1 },
        { name: 'バラ焼肉', qty: 1 },
        { name: '平飼い鶏 モモ', qty: 1 },
        { name: '平飼い鶏 ムネ', qty: 1 }
      ],
      description: '抗生物質・ホルモン剤を使わずに育てた江田和牛の赤身焼肉200gとバラ焼肉200g、同じ考え方で育てた平飼い鶏のモモ200g・ムネ200g。牛2種と鶏2種を一度に焼ける計800gです。冷凍便でお届けします。',
      images: ['public/images/products/drive/mutoyaku-yakiniku-set.jpg']
    },
    /* =====================================================================
       いい肉の日 セット3本（P092 / P090 ＋ 再開の P064）
       2026-11-21 田崎さん決裁。2026-11-24 決裁で P088/P089 を外し P092 を入れた。
       価格・構成は決裁どおりで動かさない。
       ---------------------------------------------------------------------
       会期 2026/11/25(水) 00:00 〜 2026/11/29(日) 23:59
         limitedStartAt   2026/11/25 00:00  … これ以前はカードが出ない（COMING SOON）
         limitedSoldOutAt 2026/11/29 23:59  … 販売停止（stock を0扱いにして完売表示）
         limitedUntil     2026/11/29 23:59  … 表示終了（カード・帯が自動で消える）
       🔴 11/25(水)18:30 の配信で「今日から」と案内する。開始を 00:00 にしてあるので
          配信時刻には必ず売れる状態になっている＝当日の手作業は不要。
       🔴 P076 訳あり切り落とし期間限定・お米の締切（11/30 23:59）とは別。混ぜない。
       🔴 name は products シート(E列)と1文字も変えない。決済も在庫減算も名前で引く。
       🔴 limitedTotal 20 は表示の分母だけ。実売上限は構成品の在庫
          （3本とも components あり＝applyBomStock が構成品の最小値で stock を上書きする）。
       🔴 残数（残り◯セット）は出さない。
       🔴 listPrice は単品合計（P026 ¥3,700 / P002 ¥3,400 の実価格から計算）。
       ===================================================================== */

    /* ===== ① 霜降スライス 3パック（P092）=====
       霜降スライス200g×3 ＝ 600g。単品合計 ¥11,100（3,700×3）→ ¥7,880（29%オフ）。
       2026-11-24 田崎さん決裁で P088 赤身仕立て / P089 霜降り仕立て と入れ替えた。
       🔴 商品名は 2026-11-24 時点で案。田崎さんの最終確認で変わりうる。
          変えるときは products シート E列 / shop.html / products.html /
          line-members-nikunohi.html の4箇所を同時に直す（決済も在庫減算も名前で引く）。
       🔴 画像は田崎さん支給（2026-11-24 受領）。
          public/images/products/drive/nikunohi-slice-shimofuri3.jpg（1200×1200・既存と同規格）。 */
    {
      productId: 'P092', variantId: 'NIKUNOHI-SLICE-SHIMO3', sku: 'EDA-NIKUNOHI-SLICE-SHIMO3',
      stripePriceId: '',
      name: '江田和牛 霜降スライス お得セット',
      variant: '霜降スライス200g×3 計600g',
      /* price / stock は products シートのライブ値で上書きされる。ここはフォールバック */
      price: 7880, listPrice: 11100, weight: 600, stock: 20, temp: '冷凍',
      published: true,
      limitedTotal: 20,
      limitedStartAt:   '2026/11/25 00:00',
      limitedSoldOutAt: '2026/11/29 23:59',
      limitedUntil:     '2026/11/29 23:59',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Marbled Slice Trio',
      /* 🔴 構成品名は products の name と完全一致。「霜降スライス」に「り」は入れない。 */
      components: [
        { name: '霜降スライス', qty: 3 }
      ],
      /* 📝 部位の箇条書きだけ（グラム数・用途・味・配送は書かない）。
         改行＝product.html が <ul> にする。1行だけでも箇条書きになる。 */
      description: '・霜降スライス：肩ロースを使用',
      images: ['public/images/products/drive/nikunohi-slice-shimofuri3.jpg']
    },
    /* ===== ③ 赤身ステーキ2枚（P090）=====
       赤身ステーキ200g×2 ＝ 400g。単品合計 ¥6,800（3,400×2）→ ¥5,000。
       🔴 画像は 2026-11-21 時点で未支給。
          public/images/products/drive/nikunohi-akami-steak2.jpg を置けば差し替わる。
          置くまでカードの写真枠は無地になるが、レイアウトは崩れない。 */
    {
      productId: 'P090', variantId: 'NIKUNOHI-STEAK2', sku: 'EDA-NIKUNOHI-STEAK2',
      stripePriceId: '',
      name: '江田和牛 赤身ステーキ 2枚セット',
      variant: '赤身ステーキ200g×2 計400g',
      price: 5000, listPrice: 6800, weight: 400, stock: 20, temp: '冷凍',
      published: true,
      limitedTotal: 20,
      limitedStartAt:   '2026/11/25 00:00',
      limitedSoldOutAt: '2026/11/29 23:59',
      limitedUntil:     '2026/11/29 23:59',
      limitedUnit: 'セット',
      category: 'beef', categoryLabel: '牛肉', tagEn: 'Lean Steak Duo',
      components: [
        { name: '赤身ステーキ', qty: 2 }
      ],
      /* 📝 2026-11-21 田崎さん指示。部位の箇条書きだけ（グラム数・用途・味・配送は書かない）。
         並び順は products.html の内訳表と同じ。改行＝product.html が <ul> にする。 */
      description: '・赤身ステーキ：ウチモモを使用',
      images: ['public/images/products/drive/nikunohi-akami-steak2.jpg']
    }
  ];

  /* バージョン情報（キャッシュバスター用） */
  const PRODUCTS_VERSION = '2026.11.24-021-nikunohi-p092-shimofuri3';

  /* ヘルパー：カテゴリ別取得 */
  function getByCategory(cat) {
    return PRODUCTS_MASTER.filter(p => p.category === cat);
  }

  /* ヘルパー：variantId で検索 */
  function getByVariantId(vid) {
    return PRODUCTS_MASTER.find(p => p.variantId === vid);
  }

  /* グローバル公開 */
  global.EDA_PRODUCTS_MASTER = {
    version: PRODUCTS_VERSION,
    products: PRODUCTS_MASTER,
    getByCategory: getByCategory,
    getByVariantId: getByVariantId
  };

  /* CommonJS 互換（Node でも使えるように） */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.EDA_PRODUCTS_MASTER;
  }
})(typeof window !== 'undefined' ? window : globalThis);
