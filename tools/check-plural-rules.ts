/**
 * src/i18n/pluralRules.ts（Hermes に無い Intl.PluralRules の代わり）が、Node のネイティブ実装
 * （Unicode CLDR）と同じ答えを返すかを、整数で全数比較する。
 *
 * 範囲は 0〜20000 と、100万まわり・大きい数。曲数・件数は整数しか来ないので、小数は見ない。
 * 実行: npm run check:plural-rules
 */
import { RULES, installPluralRulesIfNeeded } from '../src/i18n/pluralRules';

let failed = false;
const fail = (message: string) => {
  console.error(message);
  failed = true;
};

const samples: number[] = [];
for (let n = 0; n <= 20000; n++) samples.push(n);
for (const big of [99999, 100000, 999999, 1000000, 1000001, 1999999, 2000000, 3000000, 10000000, 1000000000]) samples.push(big);

for (const [lang, rule] of Object.entries(RULES)) {
  const native = new Intl.PluralRules(lang);
  const nativeCategories = [...native.resolvedOptions().pluralCategories].sort();
  const ownCategories = [...rule.categories].sort();
  if (JSON.stringify(nativeCategories) !== JSON.stringify(ownCategories)) {
    fail(`${lang}: categories differ native=${nativeCategories} own=${ownCategories}`);
  }
  let mismatches = 0;
  for (const n of samples) {
    const expected = native.select(n);
    const actual = rule.select(n);
    if (expected !== actual) {
      if (mismatches < 5) fail(`${lang}: select(${n}) native=${expected} own=${actual}`);
      mismatches++;
    }
  }
  if (mismatches > 0) fail(`${lang}: ${mismatches} mismatches in ${samples.length} samples`);
}

// 差し込み: ネイティブが使える（Node）なら何もしない。使えない状態を作って、差し込んだ結果も確かめる
if (installPluralRulesIfNeeded()) fail('install: replaced a working native Intl.PluralRules');
const original = Intl.PluralRules;
try {
  (Intl as unknown as { PluralRules: unknown }).PluralRules = undefined;
  if (!installPluralRulesIfNeeded()) fail('install: did not install when PluralRules was missing');
  const ru = new Intl.PluralRules('ru-RU');
  const got = [1, 2, 5, 11, 21, 22].map((n) => ru.select(n)).join(',');
  if (got !== 'one,few,many,many,one,few') fail(`install: ru select gave ${got}`);
  if (new Intl.PluralRules('fr').select(1) !== 'one') fail('install: unknown language should use the English rule');
} finally {
  (Intl as unknown as { PluralRules: unknown }).PluralRules = original;
}

if (failed) {
  console.error('\nFAILED');
  process.exit(1);
}
console.log(`OK (${Object.keys(RULES).join(', ')}: ${samples.length} integers each, identical to Intl.PluralRules; install check passed)`);
