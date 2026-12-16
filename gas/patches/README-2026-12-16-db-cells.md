# 本番EC注文DB `products` を直す — 2026-12-16（スライス4種セット）

PR のマージだけでは店頭が壊れます。**下の順番で入れてください。**

スプレッド: `1k98VW296Quw7F9-HqFNwtGKxfySGjdAA-FE1vobX3Nk` / `products` タブ（gid 144544549）
🔴 **行削除・シート削除・1行目の英語ヘッダー変更は厳禁。** 指定したセルだけ触ること。

## 触る範囲は2つだけ

**商品名の改称はやりません**（2026-12-16 田崎さん）。
既存の `霜降スライス` / `リブローススライス` / `赤身スライス` は**1文字も変えません**。
E5・E28・E93 と、既存セット（P031・P034・P045・P047・P075・P088・P089・P092）の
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
| I94 | `20` |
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
| I stock | `20` |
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

## 段3 構成品の在庫を20にそろえる＋リブローススライスのお届けの床

**20セット作る前提で、構成品を全部20にそろえる**（2026-12-16 田崎さん指示）。

| セル | 現在 | → | 商品 |
|---|---|---|---|
| I93 | 15 | `20` | リブローススライス P097 |
| I5 | 15 | `20` | 赤身スライス P004 |
| I28 | 44 | **そのまま** | 霜降スライス P026（足りている） |
| T93 | 2026-12-25 | `2026-12-27!` | リブローススライスのお届けの床 |

🔴 **赤身スライス P004 は単品でも販売中**です。I5 を20にすると単品側の在庫も20になります。
🔴 **ロット台帳の「入荷済」チェックによる自動加算と二重にしないこと。**
   この20は**実棚への先入れ（上書き）**です。現物が入荷したときは、加算ではなく
   実数への上書きで合わせてください。
🔴 **ウデの現物はまだありません。** 田崎さん確認で「ウデは来週入る。12/27 のお届けには
   間に合う」。入荷前から売れる状態で出す、という判断のうえでの20です。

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
| I94（セット自身の stock）を 0 にする | 🔴 **二重に効きません。** ①`expandBundles_`（`gas/Code.gs` 6267行）は、components を持つ行のタイトルを**構成品に置き換えてから** `next` に積むので、**セット自身の行は照合対象に残りません**＝ I94 をいくつにしても `validateStockBeforeCheckout` は素通りします。②仮に見ていたとしても、在庫0は「完売」ではなく「予約」として通ります（フロントの preorder.js もGASも在庫0を予約として受ける） |
| I5 / I28 / I93（構成品の stock）を 0 にする | 止まりますが、**この3品は単品でも販売中**なので単品の販売まで巻き添えで止まります |
| R94（published）を FALSE にする | `publicCatalog`（`gas/Code.gs` 3911〜3930行）は products を published で**絞らずに全行返し**ます。さらに P098 のカードは `products.html` にハードコードされているので、**店頭から消えず売れ続けます** |
| `noPreorder` 列に TRUE | 🔴 **この列は products シートに存在しません。** `products-master.js` の P098 に `noPreorder: 'TRUE'` を置けば画面側は止まりますが、GAS の `validateStockBeforeCheckout` は noPreorder を見ないので、**直リンクからの決済は止まりません** |

**🔴 本番DBのセルだけで止める手は【ありません】**

`products` シートは **22列（A〜V）しかありません**。2026-12-16 に1行目を実測した結果:

```
A productId / B variantId / C sku / D stripePriceId / E name / F variant /
G price / H weight / I stock / J temp / K category / L categoryLabel /
M tagEn / N description / O image / P isOrganic / Q comingSoon /
R published / S components / T shipFrom / U freeShip / V soldOutAt
```

**`limitedTotal` / `limitedStartAt` / `limitedSoldOutAt` / `limitedUntil` / `limitedUnit` /
`listPrice` / `noPreorder` は、どれもシートに存在しません。**
限定販売の会期は `public/data/products-master.js` のハードコードが正本です。
＝**会期を切るにはコードを直してPRをマージするしかありません。**

**止め方（この順で）**

1. **PRを1本出してマージする。** 同じPRに2つとも入れること。
   - `public/data/products-master.js` の P098 の `limitedSoldOutAt` と `limitedUntil` を
     過去時刻にする（例 `'2026/12/16 00:00'`）
   - `public/js/sale-close.js` の `'スライス4種セット'` の時刻も同じ過去時刻にする
     （カートに入っている分の栓。ここを忘れるとカート残から決済が通る）
   - ついでに `sw.js` の `CACHE_VERSION` を +1（上げないと古いJSが配られ続ける）

   `products.html` のカードを消すのも**同じPR・同じマージ**なので、
   「カードを消す」は別の手ではなく、1のPRに足せる作業です。確実にしたければ足してください。
   GitHub Pages の再ビルドで**反映まで1分弱**かかります。

2. **それでも古いタブを開いたままのお客様は `addToCart` が通ります。**
   サイトの表示を止めても本当の在庫は止まりません。即座に受注そのものを止めたいなら、
   **本番GASの Script Property `PREORDER_ENABLED` を `'false'` にする**のが唯一の即効手です。
   在庫0の品が `validateStockBeforeCheckout` で弾かれるようになります。
   🔴 ただし**全商品に効く全体スイッチ**です。他の予約販売中の品も同時に止まります。
   🔴 また、在庫が1以上ある品は止まりません（在庫0のものだけ弾く仕組みのため）。
      セットを止めるには、あわせて **`I95`（赤身ウデスライス）を 0** にしてください。
      🔴 **`I94`（セット自身）ではありません。** `expandBundles_`（`gas/Code.gs` 6267行）は
         components を持つ行のタイトルを構成品に置き換えてから積むので、
         セット自身の行は照合対象に残りません＝ I94 は何を入れても効きません。
      P099 赤身ウデスライスは**このセット専用**（`published:false`・カード無し・
         単品販売なし）なので、**I95 を 0 にするとこのセットだけが止まり、
         販売中の単品3品（霜降スライス・リブローススライス・赤身スライス）には
         一切影響しません。** ここが唯一の「セットだけ止める」レバーです。

**使ってはいけない手**

`I94` を0にする ／ `published` だけを FALSE にする ／ シートに `noPreorder` 列を
足して TRUE を入れる。上の表のとおり、どれも単独では止まりません。
