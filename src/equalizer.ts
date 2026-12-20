/**
 * イコライザー（Android のみ。設定画面の「音質」）。
 *
 * プリセットの正本はネイティブ側（modules/retracks-player/.../EqualizerController.kt の
 * EqualizerPresets）。ここは、設定画面に並べるIDと、選んだIDの読み書きだけを持つ。
 * 選んだIDも JS では保存しない：サービスが JS なしで起きる（ウィジェットからの再生）ので、
 * ネイティブが自分で保存して自分で読む。
 *
 * EQUALIZER_PRESET_IDS は EqualizerPresets.ALL と同じIDにそろえること（ネイティブは知らない
 * IDをフラットとして扱うので、ずれると、その行を選んでもオフのままになる）。
 */

import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { RetracksPlayer } from '../modules/retracks-player/src';

export const EQUALIZER_PRESET_IDS = ['flat', 'bass', 'treble', 'vocal', 'loudness'] as const;

export type EqualizerPresetId = (typeof EQUALIZER_PRESET_IDS)[number];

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

export type EqualizerSetting = {
  /** この端末で使えるか。iOS・標準の Equalizer が無い端末では false（設定の行ごと出さない）。 */
  available: boolean;
  preset: EqualizerPresetId;
  setPreset: (id: EqualizerPresetId) => void;
};

export function useEqualizer(): EqualizerSetting {
  const [available, setAvailable] = useState(false);
  const [preset, setPresetState] = useState<EqualizerPresetId>('flat');

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    try {
      const state = RetracksPlayer.getEqualizer();
      setAvailable(state.available);
      setPresetState(isPresetId(state.preset) ? state.preset : 'flat');
    } catch {
      // ネイティブ側がまだ対応していないビルド（古い開発用ビルドなど）。行を出さない。
      setAvailable(false);
    }
  }, []);

  const setPreset = useCallback((id: EqualizerPresetId) => {
    // 先に見た目を切り替える。実際に保存されたIDが違えば、戻り値で直す。
    setPresetState(id);
    try {
      const saved = RetracksPlayer.setEqualizerPreset(id);
      setPresetState(isPresetId(saved) ? saved : 'flat');
    } catch {
      // 保存できなかった。ネイティブの状態へ読み直す。
      try {
        const state = RetracksPlayer.getEqualizer();
        setPresetState(isPresetId(state.preset) ? state.preset : 'flat');
      } catch {
        setPresetState('flat');
      }
    }
  }, []);

  return { available, preset, setPreset };
}
