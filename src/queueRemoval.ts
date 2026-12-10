/**
 * 再生キューから1曲だけ外す操作（スワイプ。曲は端末から削除しない）の、並びとカーソルの計算。
 *
 * ストレージにも React Native にも触れない純粋な関数だけを置く（tools/check-queue-removal.ts で確かめる）。
 * 実際に外す処理は src/playback.tsx の removeFromQueue()。外せるかの最終判定は、ネイティブが行う
 * （鳴っている曲・最後の1曲・曲IDの不一致は外さない）。ここは、外せたあとの保存内容を作る。
 */

import type { ShuffleState } from './shuffle';

/**
 * 外せる行か。鳴っている曲（外すと音が切れる）と、最後の1曲は外せない。
 * 画面が、スワイプを許す行を決めるのにも使う。
 */
export function canRemoveFromQueue(count: number, current: number, index: number): boolean {
  if (count <= 1) return false;
  if (!Number.isInteger(index) || index < 0 || index >= count) return false;
  return index !== current;
}

/**
 * シャッフルの順列から index の曲を外した状態。外した曲のIDは skipped に足す（この巡のあいだ、
 * 再開しても順列へ入れ直されないように。次の巡の順列は skipped を持たないので、そこで戻る）。
 * newCursor は、外したあとの「鳴っている曲」の位置（ネイティブが返す値。鳴っている曲より前を
 * 外すと1つ詰まる）。
 */
export function removeFromOrder(
  state: ShuffleState,
  index: number,
  newCursor: number
): ShuffleState {
  const id = state.order[index];
  const skipped = state.skipped ?? [];
  return {
    order: state.order.filter((_, i) => i !== index),
    cursor: newCursor,
    skipped: id === undefined || skipped.includes(id) ? skipped : [...skipped, id],
  };
}

/**
 * 順番再生（seq:）の並びから index の曲を外した並び。並びは保存時点のスナップショットなので、
 * 外した曲は、あとで戻らない（その並びから、ずっと外れる）。
 */
export function removeFromOrdered(ids: readonly string[], index: number): string[] {
  return ids.filter((_, i) => i !== index);
}

/**
 * この巡に属する曲のID（順列と、外した曲）。同じキューを始め直す操作を「何もしなくてよいか」の
 * 判定（src/shuffleRestart.ts）は、外した曲を含めて、キューの元の曲と比べる。
 * 含めないと、外したあとの押し直しが毎回積み直しになり、5秒前の保存位置まで巻き戻る。
 */
export function idsInPass(state: ShuffleState): string[] {
  return state.skipped && state.skipped.length > 0 ? [...state.order, ...state.skipped] : state.order;
}
