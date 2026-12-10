/**
 * 再生キューから1曲外す操作（src/queueRemoval.ts）と、その保存（外した曲 skipped）を確かめる。
 *
 * src/shuffle.ts・src/queueStore.ts を、AsyncStorage だけメモリのスタブに差し替えて動かす。
 * 実際に外す処理（src/playback.tsx の removeFromQueue）と、ネイティブの removeFromQueue は
 * ここでは確かめない。そちらは実機・エミュレータで見る（docs/requirements.md 10.2）。
 *
 * 実行: npm run check:queue-removal
 */
// このプロジェクトは @types/node を入れていないので、型なしで読む
const assert = require('assert');
const Module = require('module');

const store = new Map<string, string>();
const asyncStorageStub = {
  __esModule: true,
  default: {
    getItem: async (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k),
    multiRemove: async (ks: string[]) => ks.forEach((k) => store.delete(k)),
    getAllKeys: async () => [...store.keys()],
  },
};

// import は先頭に巻き上げられるので、スタブを入れてから require する
const origLoad = Module._load;
Module._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === '@react-native-async-storage/async-storage') return asyncStorageStub;
  return origLoad.call(this, request, ...rest);
};

const qr = require('../src/queueRemoval') as typeof import('../src/queueRemoval');
const sh = require('../src/shuffle') as typeof import('../src/shuffle');
const qs = require('../src/queueStore') as typeof import('../src/queueStore');
const { StorageKeys } = require('../src/storage') as typeof import('../src/storage');
const { canKeepActiveShuffle } = require('../src/shuffleRestart') as typeof import('../src/shuffleRestart');

let n = 0;
const ok = (name: string) => console.log(`ok ${++n} - ${name}`);

async function main() {
  // ---- canRemoveFromQueue ----------------------------------------------
  assert.strictEqual(qr.canRemoveFromQueue(5, 2, 0), true);
  assert.strictEqual(qr.canRemoveFromQueue(5, 2, 4), true);
  assert.strictEqual(qr.canRemoveFromQueue(5, 2, 2), false, '鳴っている曲は外せない');
  assert.strictEqual(qr.canRemoveFromQueue(1, 0, 0), false, '最後の1曲は外せない');
  assert.strictEqual(qr.canRemoveFromQueue(5, 2, -1), false);
  assert.strictEqual(qr.canRemoveFromQueue(5, 2, 5), false);
  assert.strictEqual(qr.canRemoveFromQueue(5, 2, 1.5), false);
  ok('canRemoveFromQueue: 鳴っている曲・最後の1曲・範囲外は外せない');

  // ---- removeFromOrder -------------------------------------------------
  const base = { order: ['a', 'b', 'c', 'd', 'e'], cursor: 2 };
  // 鳴っている曲（c）より後ろを外す: カーソルは動かない
  assert.deepStrictEqual(qr.removeFromOrder(base, 4, 2), {
    order: ['a', 'b', 'c', 'd'],
    cursor: 2,
    skipped: ['e'],
  });
  // 鳴っている曲より前を外す: ネイティブが返す新しい位置（1つ詰まる）がカーソルになる
  assert.deepStrictEqual(qr.removeFromOrder(base, 0, 1), {
    order: ['b', 'c', 'd', 'e'],
    cursor: 1,
    skipped: ['a'],
  });
  ok('removeFromOrder: 外した曲が順列から消え、skipped に入り、カーソルは渡した値になる');

  const twice = qr.removeFromOrder(qr.removeFromOrder(base, 4, 2), 3, 2);
  assert.deepStrictEqual(twice.skipped, ['e', 'd']);
  assert.deepStrictEqual(twice.order, ['a', 'b', 'c']);
  ok('removeFromOrder: 続けて外すと skipped が増える');

  // 元の状態は変えない
  assert.deepStrictEqual(base, { order: ['a', 'b', 'c', 'd', 'e'], cursor: 2 });
  ok('removeFromOrder: 渡した状態を書き換えない');

  // ---- removeFromOrdered -----------------------------------------------
  assert.deepStrictEqual(qr.removeFromOrdered(['a', 'b', 'c'], 1), ['a', 'c']);
  ok('removeFromOrdered: 順番再生の並びから外す');

  // ---- idsInPass -------------------------------------------------------
  assert.deepStrictEqual(qr.idsInPass(base), ['a', 'b', 'c', 'd', 'e']);
  assert.deepStrictEqual(qr.idsInPass({ order: ['a'], cursor: 0, skipped: ['x', 'y'] }), ['a', 'x', 'y']);
  ok('idsInPass: 順列と、外した曲');

  // ---- canKeepActiveShuffle との組み合わせ -------------------------------
  const removed = qr.removeFromOrder({ order: ['a', 'b', 'c'], cursor: 0 }, 2, 0);
  const keep = (activeOrder: readonly string[]) =>
    canKeepActiveShuffle({
      activeKey: 'artist:1',
      key: 'artist:1',
      activeOrder,
      sourceIds: ['a', 'b', 'c'],
      isPlaying: true,
    });
  assert.strictEqual(keep(qr.idsInPass(removed)), true, '外したあとも、同じキューの押し直しは何もしない');
  assert.strictEqual(keep(removed.order), false, '外した曲を含めないと、毎回積み直して巻き戻る（この組み合わせは使わない）');
  ok('外したあとの「押し直しは何もしない」判定は、外した曲を含めて比べる');

  // ---- reconcile（再開）---------------------------------------------------
  // 外した曲 c は、ライブラリにあるが順列に無い。新しく増えた曲ではないので、入れ直さない
  const resumed = sh.reconcile({ order: ['a', 'b'], cursor: 0, skipped: ['c'] }, ['a', 'b', 'c']);
  assert.deepStrictEqual(resumed.added, []);
  assert.deepStrictEqual(resumed.state.order, ['a', 'b']);
  assert.deepStrictEqual(resumed.state.skipped, ['c']);
  ok('reconcile: 外した曲は、再開しても順列へ入れ直さない');

  // 本当に新しく増えた曲（d）は、これまでどおり入る
  const grown = sh.reconcile({ order: ['a', 'b'], cursor: 0, skipped: ['c'] }, ['a', 'b', 'c', 'd']);
  assert.deepStrictEqual(grown.added, ['d']);
  assert.deepStrictEqual(grown.state.order.slice().sort(), ['a', 'b', 'd']);
  ok('reconcile: 外した曲があっても、新しく増えた曲は順列へ入る');

  // 外した曲がライブラリから消えたら、忘れる
  const gone = sh.reconcile({ order: ['a', 'b'], cursor: 0, skipped: ['c'] }, ['a', 'b']);
  assert.strictEqual(gone.state.skipped, undefined);
  ok('reconcile: 外した曲がライブラリから消えたら、skipped からも消える');

  // skipped が無い従来の状態は、そのまま（キー自体を持たない）
  const plain = sh.reconcile({ order: ['a', 'b'], cursor: 1 }, ['a', 'b']);
  assert.strictEqual('skipped' in plain.state, false);
  ok('reconcile: 外した曲が無いときは skipped のキーを持たない');

  // ---- 保存と読み込み -------------------------------------------------------
  await sh.saveShuffle('artist:x', { order: ['a', 'b'], cursor: 1, skipped: ['c'] });
  assert.deepStrictEqual(await sh.loadShuffle('artist:x'), { order: ['a', 'b'], cursor: 1, skipped: ['c'] });
  ok('saveShuffle / loadShuffle: skipped が往復する');

  await sh.saveShuffle('artist:x', { order: ['a', 'b', 'c'], cursor: 0 });
  assert.strictEqual(store.has(StorageKeys.shuffleSkipped('artist:x')), false);
  assert.deepStrictEqual(await sh.loadShuffle('artist:x'), { order: ['a', 'b', 'c'], cursor: 0 });
  ok('saveShuffle: skipped が無い状態を保存すると、保存してあった skipped も消える（次の巡へ持ち越さない）');

  // 外した状態を保存 → 次の巡を作ると skipped が消える
  await sh.saveShuffle('album:y', { order: ['a', 'b'], cursor: 0, skipped: ['c'] });
  const next = await sh.startNextCycle('album:y', ['a', 'b', 'c'], 'b');
  assert.strictEqual(next.skipped, undefined);
  assert.deepStrictEqual(next.order.slice().sort(), ['a', 'b', 'c']);
  assert.strictEqual(store.has(StorageKeys.shuffleSkipped('album:y')), false);
  ok('startNextCycle: 次の巡では、外した曲が戻る');

  // prepareShuffle: 再開で外した曲は戻らず、skipped を引き継ぐ
  await sh.saveShuffle('artist:z', { order: ['a', 'b'], cursor: 0, skipped: ['c'] });
  const prepared = await sh.prepareShuffle('artist:z', ['a', 'b', 'c']);
  assert.strictEqual(prepared.resumed, true);
  assert.deepStrictEqual(prepared.state.order, ['a', 'b']);
  assert.deepStrictEqual(prepared.state.skipped, ['c']);
  assert.deepStrictEqual(await sh.loadShuffle('artist:z'), { order: ['a', 'b'], cursor: 0, skipped: ['c'] });
  ok('prepareShuffle: 外した曲を入れ直さず、skipped も保存し直す');

  // 壊れた skipped は捨てる
  store.set(StorageKeys.shuffleSkipped('artist:z'), JSON.stringify([1, 'c', null]));
  assert.deepStrictEqual((await sh.loadShuffle('artist:z'))?.skipped, ['c']);
  store.set(StorageKeys.shuffleSkipped('artist:z'), 'not json');
  assert.strictEqual((await sh.loadShuffle('artist:z'))?.skipped, undefined);
  ok('loadShuffle: 壊れた skipped は、文字列だけ残す（読めなければ無し）');

  // キューを消すと skipped も消える
  await sh.saveShuffle('artist:w', { order: ['a', 'b'], cursor: 0, skipped: ['c'] });
  await qs.removeQueue('artist:w');
  assert.strictEqual(store.has(StorageKeys.shuffleSkipped('artist:w')), false);
  ok('removeQueue: skipped も一緒に消える');

  console.log(`\nall ${n} passed`);
}

main().catch((e) => {
  console.error('FAILED:', e);
  process.exit(1);
});
