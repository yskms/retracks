/**
 * 多言語化の初期化。
 *
 * 端末の優先言語リストを上から順に見て、対応言語（SUPPORTED_LANGUAGES）に
 * 最初に一致したものを使う。1件も一致しなければ英語にする（国際的に無難な
 * フォールバックとして英語を採用）。iOSがInfoPlist.strings（権限ダイアログ等の
 * システムUI）を選ぶ際も優先言語リストを上から探索するため、この並び方に
 * そろえることで両者のズレを減らしている（例: 優先言語が[fr, ja]の端末では
 * UIも権限ダイアログもjaになる）。リソースを直接渡しているため init は
 * 同期的に終わり、Suspense やローディング状態は不要。
 *
 * fallbackLng は ['en', 'ja'] のチェーンにしてある。ja が全キーの
 * 正本（i18next.d.ts の型はここから作る）なので、en・pt 側にキーの抜けが
 * あっても生キーがそのまま画面に出ることはなく、必ず ja に着地する。
 *
 * ポルトガル語（pt）は languageCode が 'pt' なら、ブラジル（pt-BR）でも
 * ポルトガル（pt-PT）でも同じ文言（ブラジル式）を使う。
 * ヒンディー語（hi）・ロシア語（ru）も languageCode で選ぶ。
 *
 * 実機の Hermes には Intl.PluralRules が無いので、./pluralRules.ts が差し込む
 * （ロシア語の複数形に必要。以前は ja/en の `_one`/`_other` だけで凌いでいた）。
 *
 * Fast Refresh でこのモジュールが再評価されても二重初期化しないよう
 * isInitialized を見る。
 *
 * 既知の残課題: 設定画面で言語を手動指定（'ja'/'en'固定）した場合、権限
 * ダイアログは端末の優先言語のまま変わらないため、UIと権限ダイアログの
 * 言語がずれることがある。権限ダイアログはOS側のプロセスが表示するため
 * アプリから言語を制御できない。
 */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';

import ja from './locales/ja';
import en from './locales/en';
import pt from './locales/pt';
import ru from './locales/ru';
import hi from './locales/hi';
import { installPluralRulesIfNeeded } from './pluralRules';

export const SUPPORTED_LANGUAGES = ['ja', 'en', 'pt', 'ru', 'hi'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function detectLanguage(): SupportedLanguage {
  const supported: readonly string[] = SUPPORTED_LANGUAGES;
  const match = Localization.getLocales().find((locale) => supported.includes(locale.languageCode ?? ''));
  return (match?.languageCode as SupportedLanguage | undefined) ?? 'en';
}

// 数え上げの語形（ロシア語の 1曲・2曲・5曲 など）を正しく選ぶため、i18next が規則を引く前に差し込む
installPluralRulesIfNeeded();

if (!i18next.isInitialized) {
  void i18next
    .use(initReactI18next)
    .init({
      resources: {
        ja: { translation: ja },
        en: { translation: en },
        pt: { translation: pt },
        ru: { translation: ru },
        hi: { translation: hi },
      },
      lng: detectLanguage(),
      fallbackLng: ['en', 'ja'],
      interpolation: { escapeValue: false },
    })
    .catch((error) => {
      if (__DEV__) console.warn('[i18n] init failed', error);
    });
}

export default i18next;
