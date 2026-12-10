#!/usr/bin/env node
/* 先行販売の最短お届け日は、2026-12-10 の変更で**全国一律 12/24（木）**になった。
   （それ以前は「西日本22県＝12/21・それ以外25都道府県＝12/22」で分かれていた）
   県別の仕組みは消していないので、この照合は今後も使う。
   🔴 このスクリプトが見るのは**県リストだけ**で、日付は見ていない
   （2026-12-03 田崎さん確定・案1）。県の分け方の正本は **gas/Code.gs の WEST_NEXTDAY_PREFS**。
   画面側（public/js/senkou-delivery.js）はその写しを持つしかないので、
   独自のリストを作らず、このスクリプトで本家から作り／突き合わせる。

     node scripts/senkou-delivery-prefs.js           … 画面側に貼る形を出力
     node scripts/senkou-delivery-prefs.js --check   … gas/Code.gs の本家とズレていないか検査 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

/* gas/Code.gs の WEST_NEXTDAY_PREFS を読む（本家） */
function readGasPrefs() {
  const src = fs.readFileSync(path.join(ROOT, 'gas/Code.gs'), 'utf8');
  const m = src.match(/var WEST_NEXTDAY_PREFS = \[([\s\S]*?)\];/);
  if (!m) throw new Error('gas/Code.gs の WEST_NEXTDAY_PREFS が見つかりません');
  return (m[1].match(/'([^']+)'/g) || []).map(s => s.slice(1, -1));
}

const prefs = readGasPrefs();
const block = "  var WEST_NEXTDAY_PREFS = [\n"
  + prefs.map(p => "    '" + p + "'").join(',\n') + "\n  ];\n";

if (process.argv.slice(2).includes('--check')) {
  const jsPath = path.join(ROOT, 'public/js/senkou-delivery.js');
  if (!fs.existsSync(jsPath)) { console.error('public/js/senkou-delivery.js がありません'); process.exit(1); }
  const js = fs.readFileSync(jsPath, 'utf8');
  const jm = js.match(/var WEST_NEXTDAY_PREFS = \[([\s\S]*?)\];/);
  const jsPrefs = jm ? (jm[1].match(/'([^']+)'/g) || []).map(s => s.slice(1, -1)) : [];
  const same = jsPrefs.length === prefs.length && jsPrefs.every((p, i) => p === prefs[i]);
  console.log((same ? 'OK   ' : 'ズレ ') + 'public/js/senkou-delivery.js — gas/Code.gs の WEST_NEXTDAY_PREFS（'
    + prefs.length + '県）と' + (same ? '一致' : '不一致'));
  process.exit(same ? 0 : 1);
}
process.stdout.write(block);
