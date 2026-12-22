/**
 * イコライザー（Android のみ。設定画面の「音質」）。
 *
 * 曲線の正本はネイティブ側（modules/retracks-player/.../EqualizerController.kt の
 * EqualizerPresets・EqualizerStore）。ここは、設定画面に並べるプリセットのID・スライダーの
 * 見た目の定数と、状態の読み書きだけを持つ。曲線も JS では保存しない：サービスが JS なしで
 * 起きる（ウィジェットからの再生）ので、ネイティブが自分で保存して自分で読む。
 *
 * スライダーは5本（60Hz・230Hz・910Hz・3.6kHz・14kHz）、1段2dB、±3段。プリセットは、この段の
 * 並びのショートカット（選ぶとスライダーが動く）。スライダーを動かして、どのプリセットとも
 * 一致しない曲線になったら、プリセットは 'custom' になる（どの行も選ばれず、「カスタム」の行が出る）。
 *
 * EQUALIZER_PRESET_IDS は EqualizerPresets.ALL と同じIDにそろえること（ネイティブは知らない
 * IDをフラットとして扱うので、ずれると、その行を選んでもオフのままになる）。段の定数
 * （本数・範囲・刻み）も、Kotlin の ANCHOR_HZ・MAX_STEP・STEP_DB と同じにする。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { RetracksPlayer } from '../modules/retracks-player/src';

export const EQUALIZER_PRESET_IDS = ['flat', 'bass', 'treble', 'vocal', 'loudness'] as const;

export type EqualizerPresetId = (typeof EQUALIZER_PRESET_IDS)[number];

/** どのプリセットにも一致しない、スライダーで決めた曲線。 */
export const EQUALIZER_CUSTOM_ID = 'custom';

export type EqualizerSelection = EqualizerPresetId | typeof EQUALIZER_CUSTOM_ID;

/** スライダーの1段のdB。 */
export const EQUALIZER_STEP_DB = 2;
/** スライダーの範囲（±この段数）。 */
export const EQUALIZER_MAX_STEP = 3;
/** スライダーの本数と、1本ごとの周波数の表示（Kotlin の ANCHOR_HZ と同じ順）。 */
export const EQUALIZER_BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'] as const;

const FLAT_STEPS: readonly number[] = EQUALIZER_BAND_LABELS.map(() => 0);

/** 段の表示（`+2 dB`・`0 dB`・`-4 dB`）。 */
export function formatStepDb(step: number): string {
  const db = step * EQUALIZER_STEP_DB;
  return `${db > 0 ? '+' : ''}${db} dB`;
}

/** 設定画面の行のラベル（i18n キー）。 */
export const EQUALIZER_LABEL_KEY = {
  flat: 'settings.equalizerFlat',
  bass: 'settings.equalizerBass',
  treble: 'settings.equalizerTreble',
  vocal: 'settings.equalizerVocal',
  loudness: 'settings.equalizerLoudness',
} as const satisfies Record<EqualizerPresetId, string>;

function isPresetId(value: unknown): value is EqualizerPresetId {
  return (EQUALIZER_PRESET_IDS as readonly string[]).includes(value as string);
}

function toSelection(value: unknown): EqualizerSelection {
  if (value === EQUALIZER_CUSTOM_ID) return EQUALIZER_CUSTOM_ID;
  return isPresetId(value) ? value : 'flat';
}

/** ネイティブが返した段が、本数と範囲に合っているか。 */
function isSteps(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === EQUALIZER_BAND_LABELS.length &&
    value.every((v) => Number.isInteger(v) && Math.abs(v) <= EQUALIZER_MAX_STEP)
  );
}

/** 合わなければフラット。 */
function toSteps(value: unknown): number[] {
  return isSteps(value) ? value : [...FLAT_STEPS];
}

export type EqualizerSetting = {
  /** この端末で使えるか。iOS・標準の Equalizer が無い端末では false（設定の行ごと出さない）。 */
  available: boolean;
  /** いまの曲線と一致するプリセット。どれにも一致しなければ 'custom'。 */
  preset: EqualizerSelection;
  /** スライダー5本の段（60Hz から 14kHz の順）。 */
  steps: number[];
  /** 最後にスライダーで作った曲線の段。プリセットやオフを選んでも残る（無ければ null）。 */
  custom: number[] | null;
  /** プリセットを選ぶ（スライダーもそのプリセットの値へ動く）。 */
  setPreset: (id: EqualizerPresetId) => void;
  /** スライダー1本を動かす（band は 0 から 4、step は ±3 に丸められる）。 */
  setStep: (band: number, step: number) => void;
  /** 最後に作った自分の曲線へ戻す（custom が無ければ何もしない）。 */
  selectCustom: () => void;
};

export function useEqualizer(): EqualizerSetting {
  const [available, setAvailable] = useState(false);
  const [preset, setPresetState] = useState<EqualizerSelection>('flat');
  const [steps, setSteps] = useState<number[]>([...FLAT_STEPS]);
  const [custom, setCustom] = useState<number[] | null>(null);
  // スライダーを速く動かすと、再レンダーより先に次の値が来る。直近の段はここから読む。
  const stepsRef = useRef<number[]>([...FLAT_STEPS]);

  const adopt = useCallback((state: { preset?: unknown; steps?: unknown; custom?: unknown }) => {
    const nextSteps = toSteps(state.steps);
    stepsRef.current = nextSteps;
    setSteps(nextSteps);
    setPresetState(toSelection(state.preset));
    setCustom(isSteps(state.custom) ? state.custom : null);
  }, []);

  // ネイティブの状態へ読み直す（保存に失敗したときの戻し先）。
  const reload = useCallback(() => {
    try {
      adopt(RetracksPlayer.getEqualizer());
    } catch {
      adopt({});
    }
  }, [adopt]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    try {
      const state = RetracksPlayer.getEqualizer();
      setAvailable(state.available);
      adopt(state);
    } catch {
      // ネイティブ側がまだ対応していないビルド（古い開発用ビルドなど）。行を出さない。
      setAvailable(false);
    }
  }, [adopt]);

  const setPreset = useCallback(
    (id: EqualizerPresetId) => {
      try {
        // 実際に保存された状態（知らないIDはフラット）を、そのまま見た目にする。
        adopt(RetracksPlayer.setEqualizerPreset(id));
      } catch {
        reload();
      }
    },
    [adopt, reload]
  );

  const setStep = useCallback(
    (band: number, step: number) => {
      if (band < 0 || band >= EQUALIZER_BAND_LABELS.length) return;
      const clamped = Math.max(-EQUALIZER_MAX_STEP, Math.min(EQUALIZER_MAX_STEP, Math.round(step)));
      if (stepsRef.current[band] === clamped) return;
      const next = [...stepsRef.current];
      next[band] = clamped;
      try {
        adopt(RetracksPlayer.setEqualizerSteps(next));
      } catch {
        reload();
      }
    },
    [adopt, reload]
  );

  const selectCustom = useCallback(() => {
    if (!custom) return;
    try {
      adopt(RetracksPlayer.setEqualizerSteps(custom));
    } catch {
      reload();
    }
  }, [adopt, custom, reload]);

  return { available, preset, steps, custom, setPreset, setStep, selectCustom };
}
