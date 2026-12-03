#!/usr/bin/env node
/* 先行販売の送料表（public/js/senkou-shipping.js）から、GAS に入れる形を作る。
   Apps Script はリポジトリの JS を読めないので、表は GAS 側にも要る。
   手で書き写すとズレるので、必ずこれで作る。

     node scripts/senkou-shipping-to-gas.js           … 貼る形を標準出力に出す
     node scripts/senkou-shipping-to-gas.js --check   … GAS 側とズレていないか検査（ズレたら終了コード1）

   検査が見るのは gas/patches/2026-12-03-senkou-shipping-by-pref.Code.gs.new
   （本番に入れる前の見本）。本番へ入れた後は gas/Code.gs を見る。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

global.window = global;
require(path.join(ROOT, 'public/js/senkou-shipping.js'));
const S = global.EDA_SENKOU_SHIPPING;

const lines = [];
lines.push('/* 🚚 先行販売(senkou.html)の送料表 — 都道府県ごと（2026-12-03 田崎さん確定）');
lines.push('   🔴 この表は手で書かない。正本は public/js/senkou-shipping.js で、');
lines.push('      node scripts/senkou-shipping-to-gas.js が出したものを貼ること。');
lines.push('   ヤマト実費（宮崎発・80サイズ・冷凍・税抜）を6地帯にまとめ、47都道府県を埋めてある。設定額は税込。 */');
lines.push('var SENKOU_SHIP_FEE_BY_PREF_ = {');
const rows = [];
S.ZONES.forEach(z => {
  rows.push('  /* ' + z.label + '（実費 ' + z.cost + ' 税抜） */');
  z.prefs.forEach(p => rows.push("  '" + p + "': " + z.fee + ','));
});
// 末尾のカンマを落とす
rows[rows.length - 1] = rows[rows.length - 1].replace(/,$/, '');
lines.push(...rows);
lines.push('};');
lines.push('var SENKOU_SHIP_MAX_FEE_ = ' + S.MAX_FEE + ';');
const block = lines.join('\n') + '\n';

const argv = process.argv.slice(2);
if (argv.includes('--check')) {
  const targets = [
    'gas/patches/2026-12-03-senkou-shipping-by-pref.Code.gs.new',
    'gas/Code.gs'
  ].map(f => path.join(ROOT, f)).filter(f => fs.existsSync(f));
  let bad = 0, seen = 0;
  targets.forEach(f => {
    const src = fs.readFileSync(f, 'utf8');
    if (src.indexOf('SENKOU_SHIP_FEE_BY_PREF_') < 0) return;   // まだ入っていないファイルは見ない
    seen++;
    if (src.indexOf(block.trim()) >= 0) console.log('OK   ' + path.relative(ROOT, f));
    else { console.error('ズレ ' + path.relative(ROOT, f) + ' — 表が public/js/senkou-shipping.js と一致しません'); bad++; }
  });
  if (!seen) { console.error('検査対象が見つかりません（GAS 側にまだ表が入っていない）'); process.exit(1); }
  process.exit(bad ? 1 : 0);
}
process.stdout.write(block);
