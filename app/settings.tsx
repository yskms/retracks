/**
 * 設定画面（要件 10.6）。
 *
 * デバッグ画面と違い、こちらは製品として公開する画面。
 * 除外フォルダの一覧・追加・削除は専用画面（app/excluded-folders.tsx）。
 */

import { memo, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { SUPPORTED_LANGUAGES } from '../src/i18n';
import { THRESHOLD_BOUNDS, useSettings, type LanguagePreference, type TabEntry } from '../src/settings';
import { TAB_LABEL_KEY } from '../src/tabs';
import { colors } from '../src/theme';
import { PRIVACY_POLICY_URL } from '../src/legalUrls';
import { isAdPrivacyOptionsRequired, showAdPrivacyOptions } from '../src/adInit';
import { getIsPro, onProStatusChange } from '../src/purchases';
import {
  EQUALIZER_BAND_LABELS,
  EQUALIZER_LABEL_KEY,
  EQUALIZER_MAX_STEP,
  EQUALIZER_PRESET_IDS,
  formatStepDb,
  useEqualizer,
} from '../src/equalizer';

const LANGUAGE_LABEL_KEY = {
  auto: 'settings.languageAuto',
  ja: 'settings.languageJa',
  en: 'settings.languageEn',
  pt: 'settings.languagePt',
  ru: 'settings.languageRu',
  hi: 'settings.languageHi',
} as const satisfies Record<LanguagePreference, string>;

const LANGUAGE_OPTIONS: LanguagePreference[] = ['auto', ...SUPPORTED_LANGUAGES];

/**
 * スライダーを上から並べる順（帯域の添字）。上が高音（14 kHz）、下が低音（60 Hz）。
 * 「高い音は上」に合わせる利用者の判断（1.6.1）。逆にするのは表示だけで、`steps`・`EQUALIZER_BAND_LABELS`・
 * Kotlin の `ANCHOR_HZ` は低→高のまま（保存済みの曲線の意味が変わり、プリセットも別の音になる）。
 */
const BAND_DISPLAY_ORDER = EQUALIZER_BAND_LABELS.map((_, band) => band).reverse();

/**
 * イコライザーの1本分のスライダー。段（整数）を直接指すので、値が変わったときだけ再レンダーする
 * （同じ value で毎回描き直すと、ネイティブ側の Slider が重くなる前例がある。app/player.tsx の
 * PositionSlider）。動かすたびに onChange が走り、音は動かしている最中から変わる。
 */
const EqualizerBandSlider = memo(function EqualizerBandSlider({
  band,
  label,
  step,
  onChange,
}: {
  band: number;
  label: string;
  step: number;
  onChange: (band: number, step: number) => void;
}) {
  return (
    <View style={styles.bandRow}>
      <Text style={styles.bandLabel}>{label}</Text>
      <Slider
        style={styles.bandSlider}
        minimumValue={-EQUALIZER_MAX_STEP}
        maximumValue={EQUALIZER_MAX_STEP}
        step={1}
        value={step}
        // 色付きの区間は、左端（-6dB）からつまみまで伸びてしまい、0dBでも「上げている」ように
        // 見える。値はつまみの位置だけで示す（両側とも同じ色）
        minimumTrackTintColor={colors.border}
        maximumTrackTintColor={colors.border}
        thumbTintColor={colors.accent}
        accessibilityLabel={label}
        accessibilityValue={{ text: formatStepDb(step) }}
        onValueChange={(value) => onChange(band, value)}
      />
      <Text style={styles.bandValue}>{formatStepDb(step)}</Text>
    </View>
  );
});

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    language,
    excludeShortTracks,
    shortTrackThresholdSec,
    excludeNonMusic,
    excludedFolderIds,
    ignoreLeadingThe,
    ignoreLeadingAAn,
    tabs,
    setLanguage,
    setExcludeShortTracks,
    setShortTrackThresholdSec,
    setExcludeNonMusic,
    setIgnoreLeadingThe,
    setIgnoreLeadingAAn,
    setTabs,
  } = useSettings();

  const visibleTabCount = tabs.filter((tab) => tab.visible).length;

  // Android のみ（iOS・標準のイコライザーが無い端末では available が false で、カードごと出さない）
  const equalizer = useEqualizer();

  // 同意設定（撤回・変更）の導線は、EEA/UK/スイス等の対象地域のユーザーにのみ出す
  const [adPrivacyOptionsRequired, setAdPrivacyOptionsRequired] = useState(false);
  useEffect(() => {
    isAdPrivacyOptionsRequired().then(setAdPrivacyOptionsRequired);
  }, []);

  // Pro行のヒント表示切り替え用（購読中は「広告を非表示にする」ではなく利用中である旨を出す）
  const [isPro, setIsPro] = useState(false);
  useEffect(() => {
    getIsPro().then(setIsPro);
    return onProStatusChange(setIsPro);
  }, []);

  const handleAdPrivacyOptions = async () => {
    try {
      await showAdPrivacyOptions();
      // フォームを閉じた後に同意状況が変わりうる（例: 同意を撤回して
      // privacyOptionsRequirementStatusがNOT_REQUIREDへ変わる）ため、この画面の
      // 「同意設定」行の表示要否も併せて更新する
      setAdPrivacyOptionsRequired(await isAdPrivacyOptionsRequired());
    } catch {
      Alert.alert(t('common.error'), t('settings.adPrivacyOptionsError'));
    }
  };

  // id をもとに更新関数で書き込む。▲▼は連打される種類のボタンなので、
  // 素の配列を作ってから setTabs に渡すと、レンダーが追いつかない間の
  // 2回目のタップが1回目の結果を知らずに上書きしてしまう（lost update）。
  // 加えて、タップした時点の index をそのまま閉じ込めて使うと、1回目の
  // 並べ替えで配列の並びが変わった後の2回目が、別のタブを動かしてしまう。
  // id で毎回引き直すことで、どちらの問題も避けられる。
  const moveTab = (id: TabEntry['id'], delta: number) => {
    setTabs((prev) => {
      const index = prev.findIndex((tab) => tab.id === id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const toggleTabVisible = (id: TabEntry['id'], visible: boolean) => {
    setTabs((prev) => prev.map((tab) => (tab.id === id ? { ...tab, visible } : tab)));
  };

  // ＋／－の表示は毎タップ即座に動かし、実際の適用（曲一覧の絞り込み再計算・
  // 保存）は操作が落ち着いてからにする。連打のたびに1000曲超の一覧を
  // 並べ替え直すと重く、タップ自体が拾われないことがあった
  // （区間設定の連打対策 → src/playback.tsx と同じ考え方）。
  //
  // 値は ref で持つ。state（displayThreshold）だけを見て積み上げる実装だと、
  // 連打の間隔が再レンダーより短いとき、まだ古い値を閉じ込めたままの
  // onPress が呼ばれてしまい、タップした数より加算が少ないことがあった。
  const [displayThreshold, setDisplayThreshold] = useState(shortTrackThresholdSec);
  const displayThresholdRef = useRef(shortTrackThresholdSec);
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    displayThresholdRef.current = shortTrackThresholdSec;
    setDisplayThreshold(shortTrackThresholdSec);
  }, [shortTrackThresholdSec]);

  useEffect(() => {
    return () => {
      // タイマーが残っている＝保留中の変更がある状態。単に捨てると、
      // ＋を押した直後に画面を離れたときだけ変更が保存されない。
      // 保留中の値を即座にコミットしてから片付ける。
      if (commitTimer.current) {
        clearTimeout(commitTimer.current);
        setShortTrackThresholdSec(displayThresholdRef.current);
      }
    };
  }, [setShortTrackThresholdSec]);

  const nudgeThreshold = (delta: number) => {
    const next = Math.min(
      THRESHOLD_BOUNDS.max,
      Math.max(THRESHOLD_BOUNDS.min, displayThresholdRef.current + delta)
    );
    displayThresholdRef.current = next;
    setDisplayThreshold(next);
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = setTimeout(() => {
      commitTimer.current = null;
      setShortTrackThresholdSec(next);
    }, 300);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable hitSlop={12} onPress={() => router.back()}>
          <Ionicons name="arrow-back-outline" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('settings.title')}</Text>
        <View style={{ width: 20 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.card}>
          <Pressable style={styles.linkRow} onPress={() => router.push('/pro')}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{t('settings.proTitle')}</Text>
              <Text style={styles.rowHint}>
                {isPro ? t('settings.proActiveHint') : t('settings.proHint')}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('settings.languageSectionTitle')}</Text>
          <View style={styles.segmented}>
            {LANGUAGE_OPTIONS.map((option) => (
              <Pressable
                key={option}
                style={[
                  styles.segment,
                  option === 'auto' && styles.segmentFullWidth,
                  language === option && styles.segmentActive,
                ]}
                onPress={() => setLanguage(option)}
              >
                <Text
                  style={[styles.segmentText, language === option && styles.segmentTextActive]}
                >
                  {t(LANGUAGE_LABEL_KEY[option])}
                </Text>
              </Pressable>
            ))}
          </View>
          {language !== 'auto' && (
            <Text style={styles.rowHint}>{t('settings.languageWidgetHint')}</Text>
          )}
        </View>

        {equalizer.available && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('settings.soundSectionTitle')}</Text>
            {EQUALIZER_PRESET_IDS.map((id) => {
              const selected = equalizer.preset === id;
              return (
                <Pressable
                  key={id}
                  style={styles.row}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => equalizer.setPreset(id)}
                >
                  <Text style={[styles.rowLabel, styles.rowText, selected && styles.rowLabelSelected]}>
                    {t(EQUALIZER_LABEL_KEY[id])}
                  </Text>
                  {selected && <Ionicons name="checkmark" size={18} color={colors.accent} />}
                </Pressable>
              );
            })}
            {/* 最後にスライダーで作った曲線。プリセットやオフを選んでも残り、ここから戻せる。
                行は常に出す：初めてスライダーを動かしたときに行が挿入されると、ドラッグ中の
                スライダーが指の下から押し下げられる（実機で確認）。曲線が無いうちは薄くして押せなくする */}
            <Pressable
              style={[styles.row, !equalizer.custom && styles.rowDisabled]}
              disabled={!equalizer.custom}
              accessibilityRole="radio"
              accessibilityState={{ selected: equalizer.preset === 'custom', disabled: !equalizer.custom }}
              onPress={equalizer.selectCustom}
            >
              <Text
                style={[
                  styles.rowLabel,
                  styles.rowText,
                  equalizer.preset === 'custom' && styles.rowLabelSelected,
                ]}
              >
                {t('settings.equalizerCustom')}
              </Text>
              {equalizer.preset === 'custom' && (
                <Ionicons name="checkmark" size={18} color={colors.accent} />
              )}
            </Pressable>
            <Text style={[styles.cardTitle, styles.bandsTitle]}>{t('settings.equalizerBandsTitle')}</Text>
            {BAND_DISPLAY_ORDER.map((band) => (
              <EqualizerBandSlider
                key={EQUALIZER_BAND_LABELS[band]}
                band={band}
                label={EQUALIZER_BAND_LABELS[band]}
                step={equalizer.steps[band] ?? 0}
                onChange={equalizer.setStep}
              />
            ))}
            <Text style={styles.rowHint}>{t('settings.equalizerHint')}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('settings.filterSectionTitle')}</Text>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{t('settings.excludeNonMusic')}</Text>
              <Text style={styles.rowHint}>{t('settings.excludeNonMusicHint')}</Text>
            </View>
            <Switch
              value={excludeNonMusic}
              onValueChange={setExcludeNonMusic}
              trackColor={{ true: colors.accentDim, false: colors.surfaceHigh }}
              thumbColor={excludeNonMusic ? colors.accent : colors.textDim}
            />
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{t('settings.excludeShortTracks')}</Text>
              <Text style={styles.rowHint}>{t('settings.excludeShortTracksHint')}</Text>
            </View>
            <Switch
              value={excludeShortTracks}
              onValueChange={setExcludeShortTracks}
              trackColor={{ true: colors.accentDim, false: colors.surfaceHigh }}
              thumbColor={excludeShortTracks ? colors.accent : colors.textDim}
            />
          </View>
          {excludeShortTracks && (
            <View style={styles.stepperRow}>
              <Pressable
                style={[
                  styles.stepperButton,
                  displayThreshold <= THRESHOLD_BOUNDS.min && styles.stepperButtonDisabled,
                ]}
                hitSlop={10}
                disabled={displayThreshold <= THRESHOLD_BOUNDS.min}
                accessibilityLabel={t('settings.thresholdDecreaseA11y')}
                onPress={() => nudgeThreshold(-THRESHOLD_BOUNDS.step)}
              >
                <Text style={styles.stepperButtonText}>−</Text>
              </Pressable>
              <Text style={styles.stepperValue}>
                {t('settings.thresholdLabel', { sec: displayThreshold })}
              </Text>
              <Pressable
                style={[
                  styles.stepperButton,
                  displayThreshold >= THRESHOLD_BOUNDS.max && styles.stepperButtonDisabled,
                ]}
                hitSlop={10}
                disabled={displayThreshold >= THRESHOLD_BOUNDS.max}
                accessibilityLabel={t('settings.thresholdIncreaseA11y')}
                onPress={() => nudgeThreshold(THRESHOLD_BOUNDS.step)}
              >
                <Text style={styles.stepperButtonText}>＋</Text>
              </Pressable>
            </View>
          )}
          {Platform.OS === 'android' && (
            <Pressable
              style={styles.linkRow}
              onPress={() => router.push('/excluded-folders')}
            >
              <View style={styles.rowText}>
                <Text style={styles.rowLabel}>{t('settings.excludedFoldersTitle')}</Text>
                <Text style={styles.rowHint}>
                  {excludedFolderIds.length > 0
                    ? t('settings.excludedFoldersCount', { count: excludedFolderIds.length })
                    : t('settings.excludedFoldersHint')}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('settings.sortSectionTitle')}</Text>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{t('settings.ignoreLeadingThe')}</Text>
              <Text style={styles.rowHint}>{t('settings.ignoreLeadingTheHint')}</Text>
            </View>
            <Switch
              value={ignoreLeadingThe}
              onValueChange={setIgnoreLeadingThe}
              trackColor={{ true: colors.accentDim, false: colors.surfaceHigh }}
              thumbColor={ignoreLeadingThe ? colors.accent : colors.textDim}
            />
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{t('settings.ignoreLeadingAAn')}</Text>
              <Text style={styles.rowHint}>{t('settings.ignoreLeadingAAnHint')}</Text>
            </View>
            <Switch
              value={ignoreLeadingAAn}
              onValueChange={setIgnoreLeadingAAn}
              trackColor={{ true: colors.accentDim, false: colors.surfaceHigh }}
              thumbColor={ignoreLeadingAAn ? colors.accent : colors.textDim}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('settings.tabsSectionTitle')}</Text>
          <Text style={styles.rowHint}>{t('settings.tabsHint')}</Text>
          {visibleTabCount <= 1 && (
            <Text style={styles.rowHint}>{t('settings.tabsMinVisibleHint')}</Text>
          )}
          {tabs.map((tab, index) => (
            <View key={tab.id} style={styles.tabRow}>
              <View style={styles.tabReorder}>
                <Pressable
                  style={[styles.stepperButton, index === 0 && styles.stepperButtonDisabled]}
                  hitSlop={10}
                  disabled={index === 0}
                  accessibilityLabel={t('settings.tabMoveUpA11y')}
                  onPress={() => moveTab(tab.id, -1)}
                >
                  <Text style={styles.stepperButtonText}>▲</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.stepperButton,
                    index === tabs.length - 1 && styles.stepperButtonDisabled,
                  ]}
                  hitSlop={10}
                  disabled={index === tabs.length - 1}
                  accessibilityLabel={t('settings.tabMoveDownA11y')}
                  onPress={() => moveTab(tab.id, 1)}
                >
                  <Text style={styles.stepperButtonText}>▼</Text>
                </Pressable>
              </View>
              <Text style={[styles.rowLabel, styles.tabLabel, !tab.visible && styles.tabLabelHidden]}>
                {t(TAB_LABEL_KEY[tab.id])}
              </Text>
              <Switch
                value={tab.visible}
                onValueChange={(value) => toggleTabVisible(tab.id, value)}
                disabled={tab.visible && visibleTabCount <= 1}
                trackColor={{ true: colors.accentDim, false: colors.surfaceHigh }}
                thumbColor={tab.visible ? colors.accent : colors.textDim}
              />
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('settings.aboutSectionTitle')}</Text>
          <Pressable
            style={styles.linkRow}
            onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
            accessibilityRole="link"
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{t('settings.privacyPolicy')}</Text>
              <Text style={styles.rowHint}>{t('settings.privacyPolicyHint')}</Text>
            </View>
            <Ionicons name="open-outline" size={18} color={colors.textDim} />
          </Pressable>
          {adPrivacyOptionsRequired && (
            <Pressable style={styles.linkRow} onPress={() => void handleAdPrivacyOptions()}>
              <View style={styles.rowText}>
                <Text style={styles.rowLabel}>{t('settings.adPrivacyOptions')}</Text>
                <Text style={styles.rowHint}>{t('settings.adPrivacyOptionsHint')}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          )}
        </View>

        {__DEV__ && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('settings.developerSectionTitle')}</Text>
            <Pressable style={styles.button} onPress={() => router.push('/debug')}>
              <Text style={styles.buttonText}>{t('settings.openDebug')}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 48,
  },
  headerTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.surface, borderRadius: 10, padding: 12, gap: 12 },
  cardTitle: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chevron: { color: colors.textDim, fontSize: 20 },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { color: colors.text, fontSize: 14 },
  rowLabelSelected: { color: colors.accent, fontWeight: '600' },
  rowHint: { color: colors.textDim, fontSize: 12 },
  rowDisabled: { opacity: 0.4 },
  bandsTitle: { marginTop: 4 },
  bandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bandLabel: { color: colors.text, fontSize: 13, width: 56 },
  bandSlider: { flex: 1, height: 36 },
  bandValue: { color: colors.textDim, fontSize: 13, width: 56, textAlign: 'right' },
  // 言語は6択（端末に従う＋5言語）なので折り返す。「端末に従う」は文言が長いので1行を使い、言語は1行に3つずつ並べる
  segmented: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segment: {
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.surfaceHigh,
  },
  segmentFullWidth: { flexBasis: '100%' },
  segmentActive: { backgroundColor: colors.accent },
  segmentText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  segmentTextActive: { color: '#1a1206' },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingTop: 4,
  },
  stepperButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonDisabled: { opacity: 0.35 },
  stepperButtonText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  stepperValue: { color: colors.text, fontSize: 13, fontWeight: '600', minWidth: 120, textAlign: 'center' },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabReorder: { flexDirection: 'row', gap: 6 },
  tabLabel: { flex: 1 },
  tabLabelHidden: { color: colors.textDim },
  button: {
    backgroundColor: colors.surfaceHigh,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  buttonText: { color: colors.text, fontSize: 13, fontWeight: '600' },
});
