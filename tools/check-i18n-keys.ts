/**
 * ja / en / pt / ru / hi の翻訳キーが一致しているかを確認する。
 *
 * ja が正本（i18next.d.ts の型もここから作る）。en・pt 側のキー抜けは
 * fallbackLng: ['en', 'ja'] で ja に着地するので実害はないが、
 * 抜けたまま気づかず放置されるのを防ぐためにここでチェックする。
 * 言語を足すときは、下の TRANSLATIONS に1行足す。
 *
 * 実行: npx tsx tools/check-i18n-keys.ts
 */
import ja from '../src/i18n/locales/ja';
import en from '../src/i18n/locales/en';
import pt from '../src/i18n/locales/pt';
import ru from '../src/i18n/locales/ru';
import hi from '../src/i18n/locales/hi';

/** ja 以外の翻訳。ja と同じキー集合・同じプレースホルダを持つことを検査する。 */
const TRANSLATIONS: Record<string, object> = { en, pt, ru, hi };

type Flat = Record<string, string>;

function flatten(obj: object, prefix = ''): Flat {
  const out: Flat = {};
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object') {
      Object.assign(out, flatten(value, path));
    } else {
      out[path] = String(value);
    }
  }
  return out;
}

function placeholders(s: string): string[] {
  return [...s.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();
}

const jaFlat = flatten(ja);
const jaKeys = Object.keys(jaFlat);

/** 翻訳だけが持つキーは、i18next の複数形サフィックス（_one など）のうち
 * ja では単一の _other に畳まれているものだけを許す。
 * ja 側にその _other が実在するかを見る（翻訳自身を見ても内部整合性しか
 * 確認できず、ja が丸ごと欠けているケースを見逃す）。 */
function isPluralOnlyKey(key: string): boolean {
  return /_(zero|one|two|few|many)$/.test(key) && `${key.replace(/_(zero|one|two|few|many)$/, '_other')}` in jaFlat;
}

let failed = false;
const summary: string[] = [`ja: ${jaKeys.length} keys`];

for (const [lang, resource] of Object.entries(TRANSLATIONS)) {
  const flat = flatten(resource);
  const keys = Object.keys(flat);
  summary.push(`${lang}: ${keys.length} keys`);

  const missing = jaKeys.filter((k) => !(k in flat));

  // その言語の複数形のカテゴリ（Node の CLDR）ぶんのキーが、数え上げのキーごとに揃っているか
  // （ロシア語は _one / _few / _many / _other。足りないと、その数のときだけ別の言語が混ざる）
  const categories = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;
  const missingPlural: string[] = [];
  for (const jaKey of jaKeys.filter((k) => k.endsWith('_other'))) {
    const base = jaKey.replace(/_other$/, '');
    for (const category of categories) {
      if (!(`${base}_${category}` in flat)) missingPlural.push(`${base}_${category}`);
    }
  }
  const extra = keys.filter((k) => !(k in jaFlat) && !isPluralOnlyKey(k));

  /**
   * ja が _other だけ持ち、翻訳が同じキーの _one も持っている場合、ja にも
   * _one を足す必要がある。無いと、fallbackLng（['en', 'ja']）が
   * count===1 のときだけ翻訳側の _one を拾ってしまい、日本語画面に
   * "1 song" のような外国語が混ざる（2026-09-11 に実際に発生）。
   * 日本語は単数/複数で言い方が変わらないので、_one は _other と
   * 同じ文言でよい。
   */
  const missingJaOneVariant = keys
    .filter((k) => k.endsWith('_one'))
    .map((k) => k.replace(/_one$/, ''))
    .filter((base) => `${base}_other` in jaFlat && !(`${base}_one` in jaFlat));

  let placeholderMismatches = 0;
  for (const key of jaKeys) {
    if (!(key in flat)) continue;
    const jp = placeholders(jaFlat[key]);
    const tp = placeholders(flat[key]);
    if (JSON.stringify(jp) !== JSON.stringify(tp)) {
      console.error(`placeholder mismatch: ${key} ja=${jp} ${lang}=${tp}`);
      placeholderMismatches++;
    }
  }

  if (missing.length > 0) {
    console.error(`missing in ${lang}:`, missing);
    failed = true;
  }
  if (missingPlural.length > 0) {
    console.error(`missing plural forms in ${lang} (${categories.join('/')}):`, missingPlural);
    failed = true;
  }
  if (extra.length > 0) {
    console.error(`unexpected extra keys in ${lang} (not a plural variant of a ja key):`, extra);
    failed = true;
  }
  if (missingJaOneVariant.length > 0) {
    console.error(
      `ja has _other but no _one for keys where ${lang} has both (count===1 would leak ${lang}):`,
      missingJaOneVariant.map((base) => `${base}_one`)
    );
    failed = true;
  }
  if (placeholderMismatches > 0) {
    failed = true;
  }
}

if (failed) {
  console.error(`\nFAILED (${summary.join(', ')})`);
  process.exit(1);
}

console.log(`OK (${summary.join(', ')}; no missing keys or placeholder mismatches)`);
