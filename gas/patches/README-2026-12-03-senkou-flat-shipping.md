# 先行販売の送料を全国一律 ¥800 にする — GAS 側の修正コード

**まだ本番GASには入れていません。** `clasp push` は田崎さんの承認後、田崎さんが実行してください。
（EC運営部の私はpushできません）

## 中身

- `2026-12-03-senkou-flat-shipping.Code.gs.patch` — **これを当てる**。`gas/Code.gs` に対する差分
- `2026-12-03-senkou-flat-shipping.Code.gs.new` — 差分を当てた結果の**見本**。読んで確認するためだけのもの

🔴 **`.new` を本番の `Code.gs` に丸ごと上書きしないこと。**
本番GASにはリポジトリに反映されていない他の作業が入っています（例: お米の常温便 `riceShipping_`）。
丸ごと差し替えると**それを全部消します**。入れるのは差分だけです。

## 変える規則（2026-12-03 田崎さん確定）

- 商品名が `先行｜` で始まる品が1点でもあれば、その注文の送料は**全国一律 ¥800（税込）**
- **お届け方法で変わらない**。ギフトとして送る／年末の定期便に同梱／お届け日を指定する、3つとも ¥800
- 「¥11,000以上で送料無料」「freeShip 商品」「リピート送料半額」は**どれも適用しない**
- 北海道・沖縄の ¥2,200 加算も**当面しない**（最終確認中）。分けることになったら
  `SENKOU_SHIP_REMOTE_FEE_` を使う形に変えるだけでよい
- 先行品が1点も無ければ `null` を返す＝**通常の注文の挙動は一切変わらない**

同じ規則が `checkout.html` の `renderSummary`（`SENKOU_SHIP_FEE`）にもあります。
**片方だけ直すと「画面¥800・請求¥1,100」になります。必ず両方そろえてください。**

## どこを変えるか（`gas/Code.gs`・3か所）

| 箇所 | 今の行 | 変更 |
|---|---|---|
| `createCheckout`（549行付近） | `const shipping = invoiceShippingOverride_(body, (_selfSubtotal > 0 && !_freeShipItem) ? calcShipping(…) : 0);` | 手前に `const _senkouShip = senkouShipping_(items);` を足し、`_senkouShip !== null` のときは `_senkouShip` を使う |
| `createBankOrder`（740行付近） | 同じ行がもう1つある | 同じ変更 |
| `calcShipping` の直前（4150行付近） | — | `senkouShipping_` と定数3本を新規追加 |

## 入れ方（承認が出てから）

1. `clasp pull` で**本番の現物**を取る
2. その現物に差分を当てる

   ```
   cd ~/eda-livestock-web
   git apply --3way gas/patches/2026-12-03-senkou-flat-shipping.Code.gs.patch
   ```

   このリポジトリの `gas/Code.gs` に対しては `git apply --check` が通ること、
   当てた結果が `.new` と1バイトも違わないことを 2026-12-03 に確認済みです。

3. `clasp push` → **デプロイの版を上げる**（`AKfycbx7u3D5…`＝商品・在庫・staff系）。
   push だけでは Web API の挙動は変わりません。
4. push 後にもう一度 `clasp pull` して、意図した差分だけが入っているか照合する

### 🔴 お米の常温便（`riceShipping_`）と同じ行を触ります

`gas/patches/2026-10-26-rice-shipping.*` も**同じ2行**を書き換えます。
本番にお米の分が既に入っている場合、この差分は**そのままでは当たりません**。
そのときは手で、最終形を次の形にしてください（先行の ¥800 と、お米の常温便 ¥1,100 は別便なので足し算）。

```js
const _senkouShip = senkouShipping_(items);
const _riceShip = riceShipping_(items);
const shipping = invoiceShippingOverride_(body,
  ((_senkouShip !== null) ? _senkouShip
    : ((_selfSubtotal > 0 && !_freeShipItem) ? calcShipping(_selfSubtotal, body.customer && body.customer.pref, _halfShip) : 0))
  + _riceShip);
```

**当たらないときに force で通さないこと。** 本番側が動いているということです。
