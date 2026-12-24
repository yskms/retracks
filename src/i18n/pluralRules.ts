/**
 * `Intl.PluralRules` の代わり（実機の Hermes には無いため）。
 *
 * i18next は、`Intl.PluralRules` が無いと「count===1 なら one、それ以外は other」という
 * 英語の規則に落ちる（node_modules/i18next の PluralResolver の dummyRule）。ja・en・pt の
 * 数え上げは、これでほぼ足りていたが、ロシア語（one / few / many / other の4つ）は
 * 「2曲」と「5曲」で語形が変わるので、足りない。そこで、このアプリが対応する言語の
 * 規則（Unicode CLDR の cardinal）だけを自前で持ち、無い（または規則が違う）ときに
 * `Intl.PluralRules` へ差し込む。
 *
 * **数えるのは整数だけ**（曲数・件数）。小数は 'other' に倒す。言語を足すときは、
 * RULES に1行足し、`npm run check:plural-rules`（Node のネイティブ実装と全数比較）を通す。
 * 翻訳ファイルには、その言語の全カテゴリ分のキー（`_one` / `_few` / `_many` / `_other`）が要る
 * （`npm run check:i18n` が、Node のカテゴリと突き合わせて検査する）。
 */

export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';

export type PluralRule = {
  /** resolvedOptions().pluralCategories と同じ（並びは問わない） */
  categories: readonly PluralCategory[];
  select: (n: number) => PluralCategory;
};

const isInt = (n: number): boolean => Number.isInteger(n);

export const RULES: Readonly<Record<string, PluralRule>> = {
  // 日本語は区別しない
  ja: { categories: ['other'], select: () => 'other' },

  // 英語: 1 だけ one
  en: { categories: ['one', 'other'], select: (n) => (n === 1 ? 'one' : 'other') },

  // ポルトガル語: 0 と 1 が one。100万ちょうど（200万、…）は many（「1 milhão de músicas」の "de" が付く形）
  pt: {
    categories: ['one', 'many', 'other'],
    select: (n) => {
      if (!isInt(n)) return 'other';
      if (n === 0 || n === 1) return 'one';
      if (n % 1000000 === 0) return 'many';
      return 'other';
    },
  },

  // ヒンディー語: 0 と 1 が one
  hi: {
    categories: ['one', 'other'],
    select: (n) => (n === 0 || n === 1 ? 'one' : 'other'),
  },

  // ロシア語: 1・21・101…（11を除く）が one、2〜4（12〜14を除く）が few、それ以外の整数が many
  ru: {
    categories: ['one', 'few', 'many', 'other'],
    select: (n) => {
      if (!isInt(n)) return 'other';
      const m10 = n % 10;
      const m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return 'one';
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'few';
      return 'many';
    },
  },
};

/** 知らない言語は英語の規則（これまでの dummyRule と同じ） */
export function ruleFor(locale: string | undefined): PluralRule {
  const language = (locale ?? 'en').toLowerCase().split(/[-_]/)[0];
  return RULES[language] ?? RULES.en;
}

class PluralRulesPolyfill {
  private readonly locale: string;
  private readonly rule: PluralRule;

  constructor(locales?: string | readonly string[]) {
    const first = Array.isArray(locales) ? locales[0] : (locales as string | undefined);
    this.locale = first ?? 'en';
    this.rule = ruleFor(first);
  }

  select(n: number): PluralCategory {
    return this.rule.select(n);
  }

  resolvedOptions() {
    return { locale: this.locale, type: 'cardinal' as const, pluralCategories: [...this.rule.categories] };
  }

  static supportedLocalesOf(locales: string | readonly string[]): string[] {
    return (Array.isArray(locales) ? [...locales] : [locales as string]).filter(
      (l) => RULES[l.toLowerCase().split(/[-_]/)[0]] !== undefined
    );
  }
}

/** 端末の `Intl.PluralRules` が、ロシア語の規則（2→few、5→many、21→one）を返せるか */
function nativeIsUsable(): boolean {
  try {
    const IntlAny = Intl as unknown as { PluralRules?: new (l: string) => { select: (n: number) => string } };
    if (typeof IntlAny.PluralRules !== 'function') return false;
    const ru = new IntlAny.PluralRules('ru');
    return ru.select(2) === 'few' && ru.select(5) === 'many' && ru.select(21) === 'one';
  } catch {
    return false;
  }
}

/**
 * 端末の実装が使えなければ、上の実装を `Intl.PluralRules` に差し込む。
 * i18next が規則を初めて引く前（i18n の初期化より前）に呼ぶこと。
 * 戻り値は、差し込んだかどうか。
 */
export function installPluralRulesIfNeeded(): boolean {
  if (typeof Intl === 'undefined' || nativeIsUsable()) return false;
  (Intl as unknown as { PluralRules: unknown }).PluralRules = PluralRulesPolyfill;
  return true;
}
