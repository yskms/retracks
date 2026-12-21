/**
 * リピートOFFで鳴り終えたときに何をするかの判定（src/queueEnd.ts）を確かめる。
 * 判定を呼ぶ側（src/playback.tsx）と、実際に先頭へ戻ることは、ここでは確かめない。
 * そちらはエミュレータで、main と比べる（docs/requirements.md 6.2・v2.166）。
 *
 * 実行: npm run check:queue-end
 */
// このプロジェクトは @types/node を入れていないので、型なしで読む
const assert = require('assert');

import { decideQueueEndAction, type QueueEndInput } from '../src/queueEnd';

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    console.error(`NG: ${name}`);
    throw error;
  }
}

const shuffle: QueueEndInput = {
  queueIds: ['a', 'b', 'c'],
  index: 2,
  id: 'c',
  hasShuffle: true,
  orderedLive: false,
};
const ordered: QueueEndInput = { ...shuffle, hasShuffle: false, orderedLive: true };

check('シャッフルを最後の曲まで鳴り終えたら、次の巡へ組み直す', () => {
  assert.strictEqual(decideQueueEndAction(shuffle), 'next-cycle');
});
check('順番再生を最後の曲まで鳴り終えたら、同じ並びで先頭へ戻す', () => {
  assert.strictEqual(decideQueueEndAction(ordered), 'rewind-ordered');
});
check('続きを保存しない再生（シャッフルも順番再生も無い）は、何もしない', () => {
  assert.strictEqual(
    decideQueueEndAction({ ...shuffle, hasShuffle: false, orderedLive: false }),
    'ignore'
  );
});
check('空のキューは、何もしない', () => {
  assert.strictEqual(decideQueueEndAction({ ...shuffle, queueIds: [], index: -1, id: '' }), 'ignore');
});
check('添字がキューの最後でなければ、触らない（食い違い）', () => {
  assert.strictEqual(decideQueueEndAction({ ...shuffle, index: 1, id: 'b' }), 'ignore');
});
check('添字が範囲外でも、触らない', () => {
  assert.strictEqual(decideQueueEndAction({ ...shuffle, index: 3 }), 'ignore');
});
check('添字は最後に合うが曲IDが違えば、触らない（同じ曲数の別のキューへ入れ替わった）', () => {
  assert.strictEqual(decideQueueEndAction({ ...shuffle, id: 'x' }), 'ignore');
  assert.strictEqual(decideQueueEndAction({ ...ordered, id: 'x' }), 'ignore');
});
check('1曲のキューでも、添字と曲IDが合えば処理する', () => {
  assert.strictEqual(
    decideQueueEndAction({ ...shuffle, queueIds: ['a'], index: 0, id: 'a' }),
    'next-cycle'
  );
});
check('1曲のキューで、曲IDが違えば触らない（古いイベントが新しい1曲キューに当たる）', () => {
  assert.strictEqual(
    decideQueueEndAction({ ...shuffle, queueIds: ['z'], index: 0, id: 'a' }),
    'ignore'
  );
});
check('起動時の復元（曲IDなし）は、添字が最後なら処理する', () => {
  assert.strictEqual(decideQueueEndAction({ ...shuffle, id: null }), 'next-cycle');
  assert.strictEqual(decideQueueEndAction({ ...ordered, id: null }), 'rewind-ordered');
});
check('起動時の復元（曲IDなし）でも、添字が最後でなければ触らない', () => {
  assert.strictEqual(decideQueueEndAction({ ...shuffle, index: 0, id: null }), 'ignore');
});
check('シャッフルと順番再生の両方が立っていたら、シャッフルを優先する（playback.tsx の onTrackChange と同じ）', () => {
  assert.strictEqual(
    decideQueueEndAction({ ...shuffle, hasShuffle: true, orderedLive: true }),
    'next-cycle'
  );
});

console.log(`all ${passed} passed`);
