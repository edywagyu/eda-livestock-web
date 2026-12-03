#!/usr/bin/env node
/* 先行販売の受注上限（public/js/senkou-limits.js）から、GAS に入れる形を作る。
   Apps Script はリポジトリの JS を読めないので、表は GAS 側にも要る。
   手で書き写すとズレるので、必ずこれで作る。送料表(senkou-shipping-to-gas.js)と同じ建て付け。

     node scripts/senkou-limits-to-gas.js           … 貼る形を標準出力に出す
     node scripts/senkou-limits-to-gas.js --check   … GAS 側とズレていないか検査（ズレたら終了コード1） */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

global.window = global;
require(path.join(ROOT, 'public/js/senkou-limits.js'));
const L = global.EDA_SENKOU_LIMITS;

const lines = [];
lines.push('/* 🧮 先行販売(senkou.html)の受注上限 — 商品ごと（2026-12-03 田崎さん確定）');
lines.push('   1注文あたりではなく、この先行販売の通期の受注総数。');
lines.push('   🔴 この表は手で書かない。正本は public/js/senkou-limits.js で、');
lines.push('      node scripts/senkou-limits-to-gas.js が出したものを貼ること。 */');
lines.push('var SENKOU_LIMIT_BY_TITLE_ = {');
const rows = L.ITEMS.map(it => "  '" + L.PREFIX + it.label + "': " + it.limit + ',');
rows[rows.length - 1] = rows[rows.length - 1].replace(/,$/, '');
lines.push(...rows);
lines.push('};');
const block = lines.join('\n') + '\n';

if (process.argv.slice(2).includes('--check')) {
  /* 🔴 .patch も必ず見る（2026-12-03 レビュー指摘）。
     README のとおり「本番に当てるのは .patch」なので、.new だけ直して .patch を
     直し忘れると、検査は通るのに本番GASの表は古いまま、という抜けが起きる
     （実際に刃ソースの上限20で起きた）。
     .patch は差分ファイルなので、各行の頭に '+' が付いた形で入っている。 */
  const targets = [
    'gas/patches/2026-12-03-senkou-shipping-by-pref.Code.gs.patch',
    'gas/patches/2026-12-03-senkou-shipping-by-pref.Code.gs.new',
    'gas/Code.gs'
  ].map(f => path.join(ROOT, f)).filter(f => fs.existsSync(f));
  /* 差分ファイル用に、各行の頭へ '+' を付けた形も作っておく */
  const plusBlock = block.trim().split('\n').map(l => '+' + l).join('\n');
  let bad = 0, seen = 0;
  targets.forEach(f => {
    const src = fs.readFileSync(f, 'utf8');
    const want = f.endsWith('.patch') ? plusBlock : block.trim();
    if (src.indexOf('SENKOU_LIMIT_BY_TITLE_') < 0) return;
    seen++;
    if (src.indexOf(want) >= 0) console.log('OK   ' + path.relative(ROOT, f));
    else { console.error('ズレ ' + path.relative(ROOT, f) + ' — 表が public/js/senkou-limits.js と一致しません'); bad++; }
  });
  if (!seen) { console.error('検査対象が見つかりません（GAS 側にまだ表が入っていない）'); process.exit(1); }
  process.exit(bad ? 1 : 0);
}
process.stdout.write(block);
