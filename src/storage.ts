/**
 * 永続化の薄いラッパ。
 *
 * 保存先に AsyncStorage を選んだ理由：
 * 保存するのは「曲一覧のキャッシュ」と「シャッフルの順列＋カーソル」だけで、
 * 絞り込み・検索・アーティスト/アルバムの導出はすべて JS 側（src/playback.tsx /
 * src/library.ts）で行う。関係データベースを持つ動機が薄い。
 * 1025曲で約200KB、読み込みは起動時の一度きり。
 *
 * SQLite へ移すべきタイミング：再生回数や再生履歴を曲ごとに持ち始めたとき
 * （要件 Phase 2 の「最も再生された」「最近再生された」）。書き込みが高頻度になり、
 * JSON 全体の読み書きでは割に合わなくなる。
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'retracks';

export const StorageKeys = {
  library: `${PREFIX}:library:v1`,
  shuffle: (queueKey: string) => `${PREFIX}:shuffle:v1:${queueKey}`,
  /** 順列とは別に保存する。曲が変わるたびに書くため、順列本体を書き直さずに済む。 */
  shuffleCursor: (queueKey: string) => `${PREFIX}:shuffle-cursor:v1:${queueKey}`,
  /**
   * この巡の途中で、利用者が再生キューから外した曲のID（順列には無い）。無いときはキーごと書かない。
   * 順列と別にするのは、順列本体より小さく、無いのが普通だから。次の巡では戻る。→ shuffle.ts
   */
  shuffleSkipped: (queueKey: string) => `${PREFIX}:shuffle-skipped:v1:${queueKey}`,
  /**
   * 曲の途中まで再生した位置。アプリを終了して再開したときに続きから鳴らすため。
   * 区間再生時は区間の先頭を 0 とした値。
   */
  playbackPosition: (queueKey: string) => `${PREFIX}:position:v1:${queueKey}`,
  /**
   * 区間設定と、メドレーのON/OFF（rushOn）。永続化しないとアプリ再起動のたびに
   * 既定値へ戻り、ネイティブ側が「設定が変わった」と判定してキューを組み直してしまう。
   * rushOn も同じ理由でここに入れる。ネイティブは区間を控えて引き継ぐので、JS だけが
   * 毎回ONから始めると、OFFだった区間を起動の350ms後にONで組み直してしまう。
   */
  settings: `${PREFIX}:settings:v1`,
  /**
   * 【廃止】1.3.0・1.3.1 が書いていた、キューごとのリピート・メドレーの控え。いまは読み書きしない
   * （2026-12-10、利用者の判断）。残っている分を掃除する接頭辞として、キー名だけ残してある。
   * → queueStore.ts の purgeLegacyPlaybackSettings
   */
  playbackSettings: (queueKey: string) => `${PREFIX}:playback-settings:v1:${queueKey}`,
  /** アーティスト／アルバムタブの表示形式（一覧かグリッドか）。 */
  layout: `${PREFIX}:layout:v1`,
  /** 曲／アルバムタブの並べ替え軸と方向。→ sortOrder.ts */
  sortOrder: `${PREFIX}:sort-order:v1`,
  /** 言語・並べ替え・絞り込みなど、アプリ全体の設定（要件 10.6）。 */
  appSettings: `${PREFIX}:app-settings:v1`,
  /**
   * 保存しているキュー（シャッフル・順番再生とも）の一覧と最後に再生を始めた時刻。
   * 古いものを捨てるのと、キュータブの一覧に使う。→ queueStore.ts
   * 名前は順番再生を足す前のまま（保存済みのデータを読み続けるため）。
   */
  shuffleIndex: `${PREFIX}:shuffle-index:v1`,
  /** キューごとの表示用メタデータ（選んだ名前など）。→ queueKeys.ts の QueueMeta */
  queueMeta: `${PREFIX}:queue-meta:v1`,
  /**
   * 順番再生（seq:）のキューの曲IDの並び。シャッフルの順列（shuffle）とは
   * **別の名前空間**にしている。起動時の復元（playback.tsx）はネイティブから
   * 貰ったキーで shuffle を引いて並びが一致すれば「シャッフル中」とみなすため、
   * 同じ場所に入れると、順番再生が1巡して先頭へ戻るたびに順列を作り直してしまう。
   */
  ordered: (queueKey: string) => `${PREFIX}:ordered:v1:${queueKey}`,
  orderedCursor: (queueKey: string) => `${PREFIX}:ordered-cursor:v1:${queueKey}`,
  /** JS側の未捕捉例外の履歴。→ src/crashLog.ts、src/components/ErrorBoundary.tsx */
  crashLog: `${PREFIX}:crash-log:v1`,
} as const;

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw == null) return null;
    return JSON.parse(raw) as T;
  } catch {
    // 壊れた値は無いものとして扱う（次の書き込みで上書きされる）
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function remove(key: string): Promise<void> {
  await AsyncStorage.removeItem(key);
}

/** 指定した接頭辞で始まるキーを全部消す。 */
export async function removeByPrefix(prefix: string): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const stale = keys.filter((k) => k.startsWith(prefix));
  if (stale.length > 0) await AsyncStorage.multiRemove(stale);
}

/** デバッグ・動作確認用。retracks の保存内容だけを消す。 */
export async function clearAll(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const mine = keys.filter((k) => k.startsWith(`${PREFIX}:`));
  if (mine.length > 0) await AsyncStorage.multiRemove(mine);
}
