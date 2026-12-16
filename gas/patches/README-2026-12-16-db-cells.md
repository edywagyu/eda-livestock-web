# 本番EC注文DB `products` を直す — 2026-12-16（スライス4種セット）

PR のマージだけでは店頭が壊れます。**下の順番で入れてください。**

スプレッド: `1k98VW296Quw7F9-HqFNwtGKxfySGjdAA-FE1vobX3Nk` / `products` タブ（gid 144544549）
🔴 **行削除・シート削除・1行目の英語ヘッダー変更は厳禁。** 指定したセルだけ触ること。

## 触る範囲は2つだけ

**商品名の改称はやりません**（2026-12-16 田崎さん）。
既存の `霜降スライス` / `リブローススライス` / `赤身スライス` は**1文字も変えません**。
E5・E28・E97 と、既存セット（P031・P034・P045・P047・P075・P088・P089・P092）の
`components` は**一切触りません**＝定期便23軒の在庫自動減算も止まりません。

直すのは **行94（P098）と、新規の行95（P099）だけ**です。

## 段1 セット本体（行94・P098）

| セル | 値 |
|---|---|
| B94 | `SLICE4-SET` |
| C94 | `EDA-SLICE4-SET` |
| E94 | `スライス4種セット` |
| F94 | `霜降りカタロース200g＋霜降りリブロース200g＋赤身ソトモモ200g＋赤身ウデ200g 計800g` |
| G94 | `9980` |
| H94 | `800` |
| S94 | `[{"name":"霜降スライス","qty":1},{"name":"リブローススライス","qty":1},{"name":"赤身スライス","qty":1},{"name":"赤身ウデスライス","qty":1}]` |
| T94 | `2026-12-27!` |

🔴 **F94（variant）は部位名、S94（components）は商品名。** ここを取り違えないこと。
`components` の `name` は実在する商品名と完全一致でなければ、決済・在庫自動減算・
在庫チェックが全部黙って壊れます。`variant` は画面に出る文字列なので部位名で書きます。

🔴 **E94 を直さないまま 12/17 00:00 を迎えると、カードが一度も出ないまま会期が終わります。**
`limited-stock.js` の `applyPrestart` が「名前が一致しない＝安全側で隠す」ため、
`data-limited-scope="スライス4種セット"` のカードが丸ごと消えます。

🔴 **G94 が 7600 のままだと ¥9,980 のつもりで ¥7,600 で売れます。**
`applyMaster()` が本番DBの price でカードの表示も `data-variants` の `p` も上書きします。

## 段2 新規行95（P099 赤身ウデスライス）

**行95に1行追記**します（94の下。このシートに合計行はありません）。

| 列 | 値 |
|---|---|
| A productId | `P099` |
| B variantId | `AKAMI-UDE-SLICE` |
| C sku | `EDA-UDESLICE-200` |
| D stripePriceId | （空） |
| E name | `赤身ウデスライス` |
| F variant | `1袋 200g` |
| G price | `2900` |
| H weight | `200` |
| I stock | `0`（加工が上がったらパック数を入れる） |
| J temp | `冷凍` |
| K category | `beef` |
| L categoryLabel | `牛肉` |
| M tagEn | `Lean Chuck Slice` |
| N description | products-master.js の P099 と同文 |
| O image | `public/images/products/drive/akami-ude-slice.jpg` |
| P isOrganic | `FALSE` |
| Q comingSoon | （空） |
| R published | 🔴 `FALSE` |
| S components | （空） |
| T shipFrom | `2026-12-27!` |
| U freeShip | （空） |
| V soldOutAt | （空） |

🔴 **R95 は必ず `FALSE` と明示的に書くこと。** 空欄だとローダーが `'' !== 'FALSE'` で
**公開扱い**にします。ただしカードは作っていないので店頭には出ません。

## 段3 T93（リブローススライスのお届けの床）

| セル | 値 |
|---|---|
| T93 | `2026-12-27!` |

🔴 **末尾の `!` は必須。** 12/27 は日曜で、`!` が無いと `preorder.js` の
`skipSunday`（58行）が 12/28（月）へ送ります。
不要になったらこのセルを空にするだけで、全画面が通常の3日後に戻ります。

## 段4 PR #512 をマージする

GitHub Pages の再ビルドは1分弱。

## 段5 確認

1. SW を unregister ＋ caches を全削除してから `products.html` を開く
2. カードが「スライス4種セット ¥9,980 / 合計800g / 部位名4行」で出ているか
3. カートに入れて金額が ¥9,980 か（¥7,600 なら G94 が古い）
4. `product.html?id=P098` の「最短お届け」が **12月27日（日）** か（12/28 なら `!` 抜け）

---

## 🔴 緊急で売るのを止めたいとき

**使えない止め方**

| やりがちな手 | なぜ止まらないか |
|---|---|
| I94（stock）を 0 にする | **在庫0は「完売」ではなく「予約」として通ります。** フロント（preorder.js）もGAS（validateStockBeforeCheckout）も在庫0を予約として受けます |
| R94（published）を FALSE にする | `publicCatalog`（`gas/Code.gs` 3911〜3930行）は products を published で**絞らずに全行返し**ます。さらに P098 のカードは `products.html` にハードコードされているので、**店頭から消えず売れ続けます** |
| `noPreorder` 列に TRUE | 🔴 **この列は products シートに存在しません。** `products-master.js` の P098 に `noPreorder: 'TRUE'` を置けば画面側は止まりますが、GAS の `validateStockBeforeCheckout` は noPreorder を見ないので、**直リンクからの決済は止まりません** |

**確実に止まる手は2つだけ**

1. **本番DBの `limitedSoldOutAt` を過去時刻にする。**
   フロントは `limited-stock.js` が stock を0扱いにしてカードを完売表示にし、
   `public/js/sale-close.js` の `'スライス4種セット': '2026/12/21 00:00'` と対で
   カート残の栓も締まります。**こちらが第一手。**
2. **`products.html` の P098 カードを消す PR を出してマージする。**
   購入導線そのものが無くなるので確実ですが、マージとPagesの再ビルドに数分かかります。

🔴 **1と2は必ず両方やること。** 1だけだと、古いタブを開いたままのお客様の
`addToCart` は通ってしまいます（サイトの表示を止めても本当の在庫は止まらない）。
