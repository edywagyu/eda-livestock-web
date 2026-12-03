# 先行販売の送料を「都道府県ごと」にする — GAS 側の修正コード

**まだ本番GASには入れていません。** `clasp push` は田崎さんの承認後、田崎さんが実行してください。
（EC運営部の私はpushできません）

## 中身

- `2026-12-03-senkou-shipping-by-pref.Code.gs.patch` — **これを当てる**。`gas/Code.gs` に対する差分
- `2026-12-03-senkou-shipping-by-pref.Code.gs.new` — 当てた結果の見本（**丸ごと上書き禁止**）

🔴 **`.new` を本番の `Code.gs` に丸ごと上書きしないこと。**
本番GASにはリポジトリに反映されていない他の作業が入っています（例: お米の常温便 `riceShipping_`）。
丸ごと差し替えると**それを全部消します**。入れるのは差分だけです。

## 送料表（2026-12-03 田崎さん確定）

ヤマトの実費（宮崎発・80サイズ・冷凍・税抜）を6地帯にまとめ、**47都道府県すべて**に単価を持たせる。設定額は税込。

| 地帯 | 実費(税抜) | 設定額(税込) | 県数 |
|---|---|---|---|
| 北海道 | 2,590 | ¥2,900 | 1 |
| 東北・沖縄 | 1,970 | ¥2,200 | 7 |
| 関東・信越 | 1,690 | ¥1,900 | 10 |
| 中部・北陸 | 1,450 | ¥1,600 | 7 |
| 関西・四国 | 1,330 | ¥1,500 | 10 |
| 中国・九州 | 1,220 | ¥1,400 | 12 |

- **無料ラインは無し。** 先行品は金額にかかわらず必ず頂く（`subtotal >= 11000 → 0` を適用しない）
- **お届け方法3つとも同じ**（ギフト／年末の定期便に同梱／お届け日を指定）。ギフト宛の 0 円も適用しない
- `freeShip` 商品・リピート送料半額も適用しない
- **お届け先が複数あるときは、宛先ごとにそれぞれ頂く（合算）。** 宛先が3つなら3つ分。
  同じ都道府県の宛先が2つあるときも2回分（宛先の数で数える）。
  例: 東京(¥1,900) と 名古屋(¥1,600) の2か所 → 送料計 **¥3,500**
- 自宅(非ギフト)の宛先が先行の対象なら、その宛先の通常送料(`calcShipping`)は取らない（二重取りの防止）。
  先行がギフト宛にしか無ければ、自宅の通常商品には従来どおりの送料がかかる
- 先行品が1点も無ければ `null` を返す＝**通常の注文の挙動は一切変わらない**

## 🔴 表は手で書かない

正本は **`public/js/senkou-shipping.js`**（画面側もこれを読む）。GAS 側の表はそこから作ります。

```
node scripts/senkou-shipping-to-gas.js           # GAS に貼る形を出力
node scripts/senkou-shipping-to-gas.js --check   # GAS 側とズレていないか検査
```

金額や区分を変えるときは `public/js/senkou-shipping.js` だけを直し、`--check` が通る状態にしてください。
（Apps Script はリポジトリの JS を読めないので、表の実体は2か所に要ります。
書き写しではなく生成にしてあるのはそのためです。）

## どこを変えるか（`gas/Code.gs`・3か所）

| 箇所 | 変更 |
|---|---|
| `createCheckout`（549行付近） | `senkouShipping_(items, body)` の結果（宛先ごとの合算）を使い、自宅が対象なら `calcShipping` を足さない |
| `createBankOrder`（740行付近） | 同じ行がもう1つあるので同じ変更 |
| `calcShipping` の直前（4150行付近） | 送料表（`SENKOU_SHIP_FEE_BY_PREF_`）と `senkouIsItem_` / `senkouHasItem_` / `senkouShipping_` を新規追加 |

`senkouShipping_` は **`body.destinations[]` のうち先行品が入っている宛先**だけを数え、
その宛先の `pref` で1件ずつ引いて足します。戻りは `{ total, rows, selfCharged, unresolved }`。
`selfCharged` が true のとき（自宅の宛先が先行の対象）だけ、呼び出し側は通常の
`calcShipping` を足しません。都道府県が取れない宛先は取りそこねないよう最高額（¥2,900）に倒し、
`senkou_shipping_pref_missing` をログに残します。フォームの都道府県は必須なので通常ここは通りません。

## 入れ方（承認が出てから）

1. `clasp pull` で**本番の現物**を取る
2. その現物に差分を当てる

   ```
   cd ~/eda-livestock-web
   git apply --3way gas/patches/2026-12-03-senkou-shipping-by-pref.Code.gs.patch
   ```

   このリポジトリの `gas/Code.gs` に対して `git apply --check` が通ること、
   当てた結果が `.new` と1バイトも違わないこと、`--check` スクリプトが OK を返すことを
   2026-12-03 に確認済みです。

3. `clasp push` → **デプロイの版を上げる**（`AKfycbx7u3D5…`＝商品・在庫・staff系）。
   push だけでは Web API の挙動は変わりません。
4. push 後にもう一度 `clasp pull` して、意図した差分だけが入っているか照合する

### 🔴 お米の常温便（`riceShipping_`）と同じ行を触ります

`gas/patches/2026-10-26-rice-shipping.*` も**同じ2行**を書き換えます。
本番にお米の分が既に入っている場合、この差分は**そのままでは当たりません**。
そのときは手で、最終形を次の形にしてください（先行の送料と、お米の常温便 ¥1,100 は別便なので足し算）。

```js
const _senkouShip = senkouShipping_(items, body);
const _normalShip = (_senkouShip && _senkouShip.selfCharged)
  ? 0
  : ((_selfSubtotal > 0 && !_freeShipItem) ? calcShipping(_selfSubtotal, body.customer && body.customer.pref, _halfShip) : 0);
const _riceShip = riceShipping_(items);
const shipping = invoiceShippingOverride_(body,
  (_senkouShip ? _senkouShip.total : 0) + _normalShip + _riceShip);
```

**当たらないときに force で通さないこと。** 本番側が動いているということです。

## 入れるまでの間

画面は都道府県ごとの金額を出しますが、**GASに入れるまで請求は従来の計算（¥1,100 / 北海道・沖縄 ¥2,200 /
¥11,000以上 無料）のまま**です。画面と請求がズレるので、**ページの公開とGASのpushは同時に**してください。
