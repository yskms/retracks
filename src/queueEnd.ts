/**
 * リピートOFFで最後の曲まで鳴り終えたとき（ネイティブの onQueueEnd、または起動時の復元で
 * 「鳴り終えた状態」で接続したとき）に、何をするかの判定。
 * 依存を持たない純粋な関数にしてある（tools/check-queue-end.ts で確かめる）。
 *
 * - 'next-cycle'：シャッフルのキュー。順列を作り直して、カーソル0・位置0で止めておく
 *   （次に同じキューを始めたとき、最後の1曲だけ鳴って止まらないように）。
 * - 'rewind-ordered'：保存している順番再生（seq:）。同じ並びのまま、カーソル0・位置0で止める。
 * - 'ignore'：何もしない。続きを保存しない再生（曲タブのタップなど）、JS が持つキューと食い違う
 *   イベント（届く前にキューが入れ替わった、など）。
 *
 * 理由と経緯は docs/requirements.md 6.2（v2.166）。
 */

export type QueueEndAction = 'next-cycle' | 'rewind-ordered' | 'ignore';

export type QueueEndInput = {
  /** JS が持っている再生キュー（playback.tsx の queueRef）の曲ID。 */
  queueIds: string[];
  /** 鳴り終えた曲の、ネイティブのキュー内の添字。 */
  index: number;
  /**
   * ネイティブが送った、鳴り終えた曲のID。起動時の復元（ネイティブのキューをそのまま引き継いだ直後）は
   * 食い違いようが無いので null。
   */
  id: string | null;
  /** シャッフルの状態（shuffleRef）を持っているか。 */
  hasShuffle: boolean;
  /** 保存している順番再生（seq:）を鳴らしているか（orderedLiveRef）。 */
  orderedLive: boolean;
};

export function decideQueueEndAction(input: QueueEndInput): QueueEndAction {
  const { queueIds, index, id, hasShuffle, orderedLive } = input;
  if (queueIds.length === 0) return 'ignore';
  // JS が持つキューの最後でなければ、食い違っている。触らない（従来どおり最後の曲で止まる）
  if (index !== queueIds.length - 1) return 'ignore';
  // 添字だけでは、同じ長さの別のキューに入れ替わっていても通ってしまう。曲IDでも合わせる
  if (id !== null && id !== queueIds[queueIds.length - 1]) return 'ignore';
  if (hasShuffle) return 'next-cycle';
  if (orderedLive) return 'rewind-ordered';
  return 'ignore';
}
