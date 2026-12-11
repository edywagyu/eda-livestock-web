/* ============================================================
   ギフトページで売る品の一覧（2026-12-07 分離）
   oseibo.html（一覧）と gift-item.html（商品ページ）の両方がこれを読む。
   ここを直せば両方に反映される。片方だけ直さないこと。
   ============================================================ */
window.EDA_GIFT_ITEMS = [
    /* ===== お歳暮 2026（営業担当がURLで案内する非公開ページ）=====
       🔴 name は決済と在庫減算の突合キー。ここの7品は products シートに「登録しない」ため、
          decrementStockAfterOrder は name が一致せず素通りする ＝ 単品在庫を一切減らさない。
          ＝「今の在庫と関係なく売る（受注生産）」という 2026-09-27 田崎さん指示の実装。
          そのぶん validateStockBeforeCheckout も効かない（未登録品は fail-open で通る）ので、
          受注の上限は下の stock（このページの画面上の上限）で持つ。
       🔴 既存の P049/P050（刃コラボ ¥10,800）とは name を変えてある。同じ name にすると
          単品在庫が減り、価格も取り違える。
       🔴 detailId は付けない。product.html は products-master.js を読むので、
          そこに無い品へ飛ばすと別商品に化ける。
       ⏳ 仮置き：stock(受注上限) は田崎さんの確定待ち。
       🔴 注文期限は出さない（2026-09-27 田崎さん指示）。endAt を外したので自動終了もしない。
          売り止めるときは stock を 0 にするか、このページを非公開にする。
       📅 お届け希望日・のし・お届け先（最大5箇所）は checkout.html 側が既に持っている。 */
    {
      productId: 'P051', variantId: 'OSEIBO-UME',
      name: 'スライス2種ギフト 400g',
      variant: '赤身スライス200g ＋ 霜降スライス200g（計400g）',
      price: 7500, listPrice: 0, stock: 30, limitedTotal: 0,
      img: 'public/images/products/drive/oseibo-slice-box.jpg'
    },
    {
      productId: 'P052', variantId: 'OSEIBO-TAKE',
      name: 'スライス2種ギフト 600g',
      variant: '赤身スライス200g ＋ 霜降スライス200g×2（計600g）',
      price: 11200, listPrice: 0, stock: 30, limitedTotal: 0,
      img: 'public/images/products/drive/oseibo-slice-box.jpg'
    },
    {
      productId: 'P053', variantId: 'OSEIBO-MATSU',
      name: 'ステーキ2種ギフト 400g',
      variant: '赤身ステーキ200g ＋ サーロインステーキ200g（計400g）',
      price: 8500, listPrice: 0, stock: 30, limitedTotal: 0,
      img: 'public/images/products/drive/oseibo-steak-box.jpg'
    },
    {
      productId: 'P054', variantId: 'OSEIBO-TOKUMATSU',
      name: 'ステーキ2種ギフト 800g',
      variant: '赤身ステーキ200g×2 ＋ サーロインステーキ200g×2（計800g）',
      price: 15000, listPrice: 0, stock: 20, limitedTotal: 0,
      img: 'public/images/products/drive/oseibo-steak-box.jpg'
    },
    {
      productId: 'P055', variantId: 'OSEIBO-YAIBA-YS',
      name: '刃ソース × 焼肉＆ステーキギフト',
      variant: '赤身焼肉200g ＋ 赤身ステーキ200g ＋ 刃ソース80ml（計400g）',
      price: 11200, listPrice: 0, stock: 20, limitedTotal: 0,
      img: 'public/images/products/drive/oseibo-yaiba-set-box.jpg', tag: '刃 コラボ'
    },
    {
      productId: 'P056', variantId: 'OSEIBO-YAIBA-ROAST',
      name: '刃ソース × プレミアム生ローストビーフギフト',
      variant: 'プレミアム生ロースト200g ＋ 刃ソース80ml（計200g）',
      /* 2026-12-11 田崎さん指示「ローストビーフ全部売り切れにしといて」。
         stock 0 で「完売しました」になり、カートにも入らない（oseibo.html / gift-item.html 共通）。
         fixedStock は P017 と同じ売り止め用の印。 */
      price: 8500, listPrice: 0, stock: 0, fixedStock: true, limitedTotal: 0,
      img: 'public/images/products/drive/oseibo-yaiba-roast-box.jpg', tag: '刃 コラボ'
    },
    /* ===== 既存のギフトボックス3点（2026-12-07 田崎さん指示でこのページにも載せる）=====
       🔴 上の7品と違い、この3点は products シートに登録がある正規の商品。
          name が一致するので在庫も価格もシート側と連動する（受注生産ではない）。 */
    {
      productId: 'P017', variantId: 'GIFT-MATSU',
      name: 'ヒレステーキギフト 450g',
      variant: 'ヒレステーキ150g×3（計450g）',
      /* 2026-12-07 田崎さん指示。ヒレの入荷が無いので予約を受けず、売り切れで止める。
         fixedStock を付けた品は、シートのライブ在庫で上書きしない。 */
      price: 12900, listPrice: 0, stock: 0, fixedStock: true, limitedTotal: 0,
      img: 'public/images/products/drive/gift-fillet-box.jpg?v=20261207'
    },
    {
      productId: 'P018', variantId: 'GIFT-TAKE',
      name: '赤身ステーキギフト 600g',
      variant: '赤身ステーキ200g×3（計600g）',
      price: 11000, listPrice: 0, stock: 12, limitedTotal: 0,
      img: 'public/images/products/drive/gift-akami-box.jpg?v=20261207'
    },
    {
      productId: 'P019', variantId: 'GIFT-UME',
      name: '和牛ハンバーグギフト 650g',
      variant: 'ハンバーグ130g×5（計650g）',
      price: 5500, listPrice: 0, stock: 18, limitedTotal: 0,
      img: 'public/images/products/drive/gift-hamburg-box.jpg?v=20261207'
    }
  
];

/* 刃ソースの追加オプション（2026-12-07 田崎さん指示）。
   ギフトに1本つけられるようにする。刃コラボの2品はもともと入っているので出さない。
   価格・内容量は products-master.js の P091 に合わせること。 */
window.EDA_GIFT_SAUCE = {
  productId: 'P091', variantId: 'YAIBA-SAUCE-80',
  name: 'YAIBA JAPANESE EXPERIENCE SAUCE',
  variant: '1本 80ml',
  price: 3240,
  img: 'public/images/products/drive/yaiba-sauce.jpg?v=6',
  /* すでにソースが入っている品では選べないようにする */
  excludeVariantIds: ['OSEIBO-YAIBA-YS', 'OSEIBO-YAIBA-ROAST']
};
