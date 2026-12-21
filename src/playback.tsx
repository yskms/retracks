/**
 * 再生まわりの状態をアプリ全体で共有する。
 *
 * ライブラリの読み込み、シャッフルの1巡管理、区間設定、再生操作をここに集約し、
 * 画面側は表示と操作に専念できるようにする。
 */

import { AppState } from 'react-native';
import { Image } from 'expo-image';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  RetracksPlayer,
  RepeatMode,
  type PlayerStatus,
  type SegmentInput,
  type TrackInput,
} from '../modules/retracks-player/src';
import { DEFAULT_SEGMENT, type SegmentSetting } from './rush';
import { syncNowPlayingWidget } from './widgetSync';
import {
  checkPermission,
  deriveAlbums,
  deriveArtists,
  loadLibrary,
  refreshLibrary,
  requestPermission,
  tracksForSelection,
  type Album,
  type Artist,
  type Track,
} from './library';
import { useSettings } from './settings';
import { sortByField } from './sorting';
import {
  buildMeta,
  buildOrderedKey,
  buildOriginKey,
  buildQueueKey,
  isOrderedKey,
  kindOfKey,
  knownSourceIds,
  legacySrcIds,
  type QueueMeta,
  type QueueMode,
} from './queueKeys';
import {
  loadOrdered,
  loadQueueMeta,
  loadQueueSnapshots,
  purgeLegacyPlaybackSettings,
  purgeLegacySelectionPositions,
  removeQueue as removeStoredQueue,
  saveOrdered,
  saveOrderedCursor,
  saveQueueMeta,
  type QueueSnapshot,
} from './queueStore';
import {
  loadShuffle,
  prepareShuffle,
  progressOf,
  saveCursor,
  saveShuffle,
  startNextCycle,
  type ShuffleState,
} from './shuffle';
import { canRemoveFromQueue, idsInPass, removeFromOrder, removeFromOrdered } from './queueRemoval';
import { decideQueueEndAction } from './queueEnd';
import { canKeepActiveShuffle, shouldSeekToSavedPosition } from './shuffleRestart';
import { clearAll, readJson, StorageKeys, writeJson } from './storage';

type PlaybackValue = {
  ready: boolean;
  /** 初回のライブラリ走査（0曲という結果を含む）が完了したか。 */
  libraryLoaded: boolean;
  /**
   * メディア権限が拒否された状態。null なら拒否されていない（許可済み、
   * またはまだ確認していない）。canAskAgain が false のときは OS のダイアログを
   * 二度と出せない（設定アプリから許可するしかない）状態を指す
   * （2026-09-11、権限拒否のまま「ライブラリを読み込んでいます」が無限に
   * 出続ける不具合を修正 → 要件定義書13章）。
   */
  permissionDenied: { canAskAgain: boolean } | null;
  /** 権限を取り直す。canAskAgain なら OS ダイアログを、そうでなければ何もしない
   * （呼び出し側で設定アプリを開く）。 */
  retryPermission: () => Promise<void>;
  tracks: Track[];
  /**
   * アーティスト/アルバム一覧。ライブラリ画面のタブと検索画面の両方から
   * 同じ配列を参照する（要件 10.4）。別々に読み込むと、画面ごとに複製が
   * 残ったり、再走査した内容が一方にしか反映されなかったりする。
   */
  artists: Artist[];
  albums: Album[];
  /**
   * フォルダ除外設定画面向け。曲が属するフォルダの一覧（名前・曲数）。
   * rawTracks から作るため、除外設定の影響を受けない（隠したフォルダも
   * 一覧には出続ける。でないと一度隠すと元に戻せなくなる）。
   */
  folders: { id: string; name: string; trackCount: number }[];
  queue: Track[];
  currentTrack: Track | null;
  progress: { played: number; total: number } | null;
  /**
   * 全曲キューの1巡の進捗。いま別のキューを再生していても、また何も再生していなくても
   * 「続きから N/M」を出せるように、再生中のキューとは別に保持する。
   */
  allProgress: { played: number; total: number } | null;
  setting: SegmentSetting;
  rushOn: boolean;
  log: string[];

  setSetting: (update: (prev: SegmentSetting) => SegmentSetting) => void;
  setRushOn: (on: boolean) => void;

  /**
   * 再生を始めたことのあるキュー（新しい順）。キュータブの元データ。表示用への
   * 組み立ては src/queueEntries.ts。保存・捨てる規則は src/queueStore.ts。
   */
  queueSnapshots: QueueSnapshot[] | null;
  /**
   * いま鳴っているキューのキー。保存の対象外のキュー（1曲だけの順番再生、
   * 旧版が作った識別子の無いキュー）や、保存内容と食い違っているときは null。
   */
  activeQueueKey: string | null;
  /** いま鳴っている曲のキュー内の位置。 */
  activeIndex: number;
  /**
   * 保存してあるキューを続きから再生する。曲が1つも見つからないなど、再生を
   * 始められなかったときは false。再生中のキュー自体は呼び出し側で弾くこと
   * （もう一度積み直すと、最大5秒前に保存した位置まで戻ってしまう）。
   */
  resumeQueue: (key: string) => Promise<boolean>;
  /**
   * 保存してあるキューを消す。全曲も消せる（1巡の進捗が消え、次に始めると新しい順列に
   * なる）。いま鳴っているキューは消せない（何もしない）。
   */
  removeQueue: (key: string) => Promise<void>;
  /**
   * 再生キューの index 番目の曲を、キューから外す（スワイプ。曲は端末から削除しない）。
   * trackId は、画面で選んだ曲のID。確認ダイアログを開いている間にキューが替わっても、
   * 別の曲を外さないよう、いまの index の曲と一致するときだけ外す。外せたら true。鳴っている曲・最後の1曲は外せない（false）。再生は途切れない。
   *
   * シャッフルでは、この巡のあいだだけ外れる（次の巡で戻る）。順番再生（seq:）は、保存した
   * 並びから外れる。どちらも、アプリを終了して続きから再開しても外れたまま。
   */
  removeFromQueue: (index: number, trackId: string) => Promise<boolean>;

  /**
   * 指定した曲でキューを作って再生する。順列は生成条件ごとに永続化される。
   * 同じキューのシャッフルがいま鳴っていて、曲の集合も変わっていないなら、何もしない
   * （積み直すと、最大5秒前に保存した位置まで戻る。→ src/shuffleRestart.ts）。
   */
  playTracks: (
    mode: QueueMode,
    ids: string[],
    source: Track[],
    options?: PlayTracksOptions
  ) => Promise<void>;
  /**
   * ライブラリ全曲を再生する（続きがあれば続きから）。
   * 全曲のFAB（「シャッフル再開」）は restorePosition を渡す（保存位置の曲の途中から鳴らす）。
   */
  playAll: (options?: ResumeOptions) => Promise<void>;
  /**
   * 一覧の並び順のまま、指定した位置から再生する（要件 10.4）。
   * 曲をタップしたときの挙動。シャッフルの1巡管理は使わない。
   *
   * 既定では、2曲以上なら並びと位置を seq: のキューとして保存する（→ src/queueStore.ts。
   * キュータブから続きを再生できる）。アーティスト／アルバム詳細で曲をタップして
   * 再生した、その途中までも残したいので、行のタップでも保存する。
   *
   * **保存しないのは remember: false を渡した、曲タブを複数選択なしでタップした
   * 再生と、検索結果のタップだけ**（利用者の指示）。どちらも一覧を見ながら（検索語を
   * 変えながら）その場で選んで聴く使い方で、そのたびに項目が増えるうえ、保存の10件枠から
   * アーティスト／アルバムの途中経過を押し出し、続きから再生する価値も無い。
   * 新しい呼び出し元を足すときは、この例外に当たるかを考えてから決めること。
   *
   * names は、キュータブの見出しに使う名前（複数のアーティスト／アルバムを選んだとき、
   * アーティスト詳細など）。省略すると、曲の並びから推測する（1枚のアルバム・1人の
   * アーティストなら、その名前）。
   *
   * origin は、アーティスト／アルバムの詳細（と1件だけ選んだ「順番に」）からの再生で渡す。
   * キーが並びのハッシュでなく出所のIDになり、並べ替えや曲の増減があっても、同じ出所は
   * 1つの項目のまま、並びと位置が上書きされる（→ buildOriginKey）。
   */
  playFrom: (
    source: Track[],
    index: number,
    options?: PlayFromOptions
  ) => Promise<void>;

  /**
   * リピートを OFF → 全曲 → 1曲 → OFF の順に切り替える。
   * いまのリピート設定自体は usePlaybackStatus() の repeatMode を見ること
   * （この value には含めない。→ 下のコメント参照）。
   */
  cycleRepeat: () => void;

  play: () => void;
  pause: () => void;
  /** 再生/一時停止の切り替え。ネイティブ側で原子的に判定する（→ RetracksPlayerModule.ts）。 */
  toggle: () => void;
  next: () => void;
  previous: () => void;
  skipTo: (index: number) => void;
  seekTo: (positionMs: number) => void;
  /** いまの曲を最初から通しで再生する。次の曲からは元に戻る。 */
  playCurrentFromStart: () => void;

  rescan: () => Promise<void>;
  clearStorage: () => Promise<void>;
};

/**
 * 裏での再走査を行う間隔。
 * アプリを開くたびに走らせると無駄なので、前回からこれだけ経っていたら行う。
 */
const RESCAN_AFTER_MS = 5 * 60 * 1000;

/**
 * 続きから再開する入口が渡す。
 *
 * **リピート・メドレーは、キューごとに控えず、再開でも戻さない**（どの入口から始めても、いま聴いている
 * 設定のまま。2026-12-10、利用者の判断。1.3.0・1.3.1 は、続きから再開でキューごとに戻していた）。
 */
export type ResumeOptions = {
  /**
   * 再開した曲を、保存してある位置（曲の途中）から鳴らす。全曲のFAB（「シャッフル再開 N/M」）だけが渡す。
   * 渡さない開始は、別のキューから切り替えるとき曲の頭から鳴らす（キュータブの行も）。
   * → shouldSeekToSavedPosition()
   */
  restorePosition?: boolean;
};

/** StorageKeys.settings に保存する形。rushOn は、これを足す前の保存には無い。 */
type StoredSegmentSettings = SegmentSetting & { rushOn?: boolean };

/**
 * ネイティブへ渡す区間。メドレーOFFは null。
 * 区間設定の effect と、続きから再開の復元の両方がこれで作る（同じ値でないと、
 * 復元のあとに effect が送る値で、ネイティブがキューを組み直してしまう）。
 */
function toSegmentInput(on: boolean, setting: SegmentSetting): SegmentInput | null {
  if (!on) return null;
  return {
    startMs: Math.round(setting.startSec * 1000),
    lengthMs: Math.round(setting.lengthSec * 1000),
    fadeMs: Math.round(setting.fadeSec * 1000),
    fadeInMs: Math.round(setting.fadeInSec * 1000),
  };
}

export type PlayTracksOptions = ResumeOptions & {
  /**
   * キュータブの見出しに使う名前。曲を選んだシャッフル（'songs'）だけが使う。省略すると、
   * 選んだ曲名を連ねる。「最近追加」で選んだグループのように、利用者が選んだものが曲でなく
   * アーティストのときに渡す（曲名の羅列では、何を選んだキューか分からない）。
   *
   * 'songs' のキーは曲IDの集まりのハッシュなので、曲タブで同じ曲の集まりを選んでシャッフルした
   * キューと同じキューになる（進み具合も共有する。意図した共有）。見出しは、あとから始めた側の
   * names（または曲名）で上書きされる。
   */
  names?: string[];
};

export type PlayFromOptions = {
  /** false なら、続きから再生するキューとして保存しない（既定は保存する）。 */
  remember?: boolean;
  /** キュータブの見出しに使う名前。 */
  names?: string[];
  /** アーティスト／アルバムの詳細からの再生。キューを「出所のID」で識別する。 */
  origin?: { kind: 'artist' | 'album'; id: string };
};

/**
 * 順番再生（playFrom）を、キュータブから続きを再生できるように保存する最小の曲数。
 * 1曲だけのキューは続きに価値が無く、一覧を埋めるだけになる。
 */
const MIN_PERSISTED_ORDERED_TRACKS = 2;

const PlaybackContext = createContext<PlaybackValue | null>(null);

export function usePlayback(): PlaybackValue {
  const value = useContext(PlaybackContext);
  if (!value) throw new Error('usePlayback must be used within PlaybackProvider');
  return value;
}

/**
 * 再生位置など高頻度（250ms間隔）で更新される部分だけを別コンテキストに
 * 分けている。usePlayback() の value に含めると、position が動くたびに
 * それを使うすべての画面・コンポーネントが再レンダーされてしまう
 * （2026-09-11、実機で再生中にネイティブヒープが数分でGB単位まで増え続け
 * OSに強制終了される不具合として発覚。usePlayback() の value オブジェクトを
 * 毎レンダー作り直していたため、Context の仕組み上 status の変化のたびに
 * 全画面が再レンダーされていた）。位置を必要とする少数のコンポーネント
 * （MiniPlayer・プレイヤー画面など）だけがこちらを読む。
 */
const PlaybackStatusContext = createContext<PlayerStatus | null>(null);

export function usePlaybackStatus(): PlayerStatus | null {
  return useContext(PlaybackStatusContext);
}

async function waitForConnection(timeoutMs = 1500) {
  const started = Date.now();
  for (;;) {
    const status = RetracksPlayer.getStatus();
    if (status?.connected) return status;
    if (Date.now() - started > timeoutMs) return status;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/**
 * キューを積んだ直後に、保存してあった再生位置へ seekTo する。
 *
 * setQueue() は prepare() を呼ぶだけで、曲の読み込みを待たずに返る。読み込み前
 * （status の durationMs が 0）に送った seekTo は無視され、頭から再生されて
 * しまう。1247曲のキューで確認した（4曲のキューは読み込みが速く、間に合って
 * いた）。そのため、積んだキューの長さと位置が status に反映され、曲の長さが
 * 判るまで待ってから送る。古いキューの status が残っているだけのときに早く
 * 抜けないよう、キューの長さと位置も見る。
 *
 * 時間切れでも、曲がまだ読み込み中なら送るだけは送る。ただし、待つ間に再開位置の
 * 曲が読めずに飛ばされ（要件 7.4）、プレイヤーが別の曲に移っていたら送らない
 * （別の曲を、前の曲の位置から鳴らしてしまう）。
 */
async function seekWhenLoaded(
  positionMs: number,
  queueSize: number,
  index: number,
  timeoutMs = 3000
) {
  const started = Date.now();
  for (;;) {
    const status = RetracksPlayer.getStatus();
    if (
      status?.connected &&
      status.queueSize === queueSize &&
      status.index === index &&
      status.durationMs > 0
    ) {
      break;
    }
    if (Date.now() - started > timeoutMs) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const status = RetracksPlayer.getStatus();
  if (status?.queueSize === queueSize && status.index !== index && status.durationMs > 0) return;
  await RetracksPlayer.seekTo(positionMs);
}

/**
 * RetracksPlayer.getStatus() は中身が同じでも呼ぶたびに新しいオブジェクトを
 * 返す。ポーリングのたびに素直に setStatus すると、一時停止中で値が1つも
 * 変わっていなくても PlaybackStatusContext の購読者（MiniPlayer・プレイヤー
 * 画面・デバッグ画面）が毎秒再レンダーされ続けてしまう（2026-09-11）。
 * フィールドを浅く比較し、同じなら setStatus 側で prev をそのまま返させて
 * Reactに再レンダーを止めさせる。
 */
function statusEquals(a: PlayerStatus | null, b: PlayerStatus | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.connected === b.connected &&
    a.isPlaying === b.isPlaying &&
    a.shouldShowPlayButton === b.shouldShowPlayButton &&
    a.index === b.index &&
    a.positionMs === b.positionMs &&
    a.durationMs === b.durationMs &&
    a.queueSize === b.queueSize &&
    a.repeatMode === b.repeatMode &&
    a.fullPlayback === b.fullPlayback
  );
}

export function PlaybackProvider({ children }: { children: ReactNode }) {
  const {
    excludeShortTracks,
    shortTrackThresholdSec,
    excludeNonMusic,
    excludedFolderIds,
    articleOptions,
    ready: appSettingsReady,
  } = useSettings();

  const [ready, setReady] = useState(false);
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState<{ canAskAgain: boolean } | null>(
    null
  );
  // 走査そのままの生データ。公開する tracks は、この下で設定（音楽以外・
  // 短い曲・フォルダの除外）を適用した派生値にする。artists/albums は
  // さらにその tracks から導出する（MediaStore への別クエリを使わない。
  // → deriveArtists()/deriveAlbums() のコメント）。
  const [rawTracks, setRawTracks] = useState<Track[]>([]);
  // アルバムのリリース年。expo-music-library が公開していないため
  // 別途取得する（→ RetracksPlayer.getAlbumYears()）。albumId→year。
  const [albumYears, setAlbumYears] = useState<Record<string, number>>({});
  const [queue, setQueue] = useState<Track[]>([]);
  const [status, setStatus] = useState<PlayerStatus | null>(null);
  const [shuffle, setShuffle] = useState<ShuffleState | null>(null);
  const [setting, setSettingState] = useState<SegmentSetting>(DEFAULT_SEGMENT);
  const [rushOn, setRushOnState] = useState(true);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  // 起動時の復元で、鳴り終えた状態のネイティブへ接続したときの、巻き戻しの予約。復元の関数の中では実行せず、
  // コミット後の effect（tracksRef の同期の直後）で行う。理由はその effect のコメント。
  const [endedRewindRequest, setEndedRewindRequest] = useState<{
    index: number;
    epoch: number;
  } | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [allProgress, setAllProgress] = useState<{
    played: number;
    total: number;
  } | null>(null);
  // null は「まだ読み込んでいない」（空配列と区別して、起動直後に空表示を出さない）
  const [queueSnapshots, setQueueSnapshots] = useState<QueueSnapshot[] | null>(null);
  const [activeQueueKey, setActiveQueueKey] = useState<string | null>(null);

  const ALL_KEY = buildQueueKey('all');

  const queueKeyRef = useRef<string>(buildQueueKey('all'));
  const queueRef = useRef<Track[]>([]);
  /**
   * キューの世代。applyQueue() のたびに増える。1巡完了の処理が、await の間に別のキューが始まったかを
   * これで見分ける。再生キューから1曲外す操作（removeFromQueue）は、同じキューの中身が減るだけなので、
   * 世代を進めない（進めると、外した直後の1巡完了が黙って止まる）。
   */
  const queueEpochRef = useRef(0);
  /** リピートOFFで鳴り終えたあとの巻き戻し（rewindAfterQueueEnd）の最中か。二重に走らせない。 */
  const rewindingRef = useRef(false);
  /**
   * この巡の途中で、再生キューから外した曲（順列には無い）。1巡完了で次の巡を作るとき、キューの
   * 曲に足して戻す（外すのは、その巡のあいだだけ）。applyQueue() で空に戻る。
   */
  const skippedTracksRef = useRef<Track[]>([]);
  /** 走査そのままの生データ。再走査時の追加/削除の差分計算に使う。 */
  const rawTracksRef = useRef<Track[]>([]);
  /** 設定適用後（短い曲の除外・並べ替え）。再生系の処理はこちらを見る。 */
  const tracksRef = useRef<Track[]>([]);
  const shuffleRef = useRef<ShuffleState | null>(null);
  /**
   * いま鳴っているのが、保存している順番再生のキュー（seq:）か。
   * シャッフルのキューは shuffleRef が null でないことで判る。曲が変わったときの
   * カーソルと再生位置の保存先は、この2つのどちらかが立っているときだけ書く
   * （どちらも立っていないキューのキーは 'all' のままなので、書くと全曲の
   * 再生位置を別のキューの位置で上書きしてしまう。→ docs/requirements.md v2.48）。
   */
  const orderedLiveRef = useRef(false);
  const lastIndexRef = useRef(-1);
  const snapshotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * バックグラウンドの間、位置ポーリング（1秒間隔）を止めるためのフラグ。
   * 画面が見えていない間は誰も status を見ていないので、毎秒ネイティブを
   * 呼び続けるのは電池の無駄（2026-09-11、メモリリーク修正の副次的な
   * 改善候補として記録していたもの）。stateにせず ref にしているのは、
   * この値が変わってもコンポーネントを再レンダーする必要が無いため
   * （setInterval のコールバック内で毎回読むだけで足りる）。
   */
  const isBackgroundRef = useRef(AppState.currentState !== 'active');

  /**
   * state と ref を同時に更新する。
   *
   * レンダリング時に ref へ代入する方式だと、再生中の曲が変わるイベントが
   * 再レンダリングより先に届いたときに古い値を参照してしまう。実際、全曲シャッフル中に
   * 別のキューを再生すると、進捗の分母が前のキューのまま（例: 2/1025）になっていた。
   */
  const applyShuffle = useCallback((next: ShuffleState | null) => {
    shuffleRef.current = next;
    setShuffle(next);
  }, []);

  // キューを替えるとき（始める・復元する・空にする）にだけ呼ぶこと。onTrackChange の
  // 1巡完了の処理が、await の間に別のキューが始まったかを queueEpochRef（この関数が増やす世代）で
  // 見分けている。同じキューの中身を差し替える目的（再走査後のメタデータの更新など）で
  // 呼ぶと、正常な1巡完了が黙って止まる（docs/requirements.md 13.9）。
  // 再生キューから1曲外すときは、これを呼ばず、queueRef と state だけ更新する（removeFromQueue）。
  const applyQueue = useCallback((next: Track[]) => {
    queueRef.current = next;
    queueEpochRef.current += 1;
    skippedTracksRef.current = [];
    setQueue(next);
  }, []);

  const applyTracks = useCallback((next: Track[]) => {
    rawTracksRef.current = next;
    setRawTracks(next);
  }, []);

  // メドレーのON/OFFは、全体で1つ。キューごとに控えず、続きから再開でも戻さない
  // （2026-12-10、利用者の判断。→ docs/requirements.md 10.4）。
  const setRushOn = setRushOnState;

  const addLog = useCallback((line: string) => {
    const stamp = new Date().toISOString().slice(14, 23);
    setLog((prev) => [`${stamp}  ${line}`, ...prev].slice(0, 80));
  }, []);

  /**
   * キュータブの元データを読み直す。曲タップのたびに呼ばれうる（順番再生を
   * 保存するため）うえ、全キューの並びを読むので、少し待ってまとめて1回にする。
   */
  const refreshQueueSnapshots = useCallback(() => {
    if (snapshotTimerRef.current) clearTimeout(snapshotTimerRef.current);
    snapshotTimerRef.current = setTimeout(() => {
      snapshotTimerRef.current = null;
      void loadQueueSnapshots()
        .then(setQueueSnapshots)
        .catch(() => {
          // 一覧が出ないだけで再生には影響しない
        });
    }, 400);
  }, []);

  useEffect(
    () => () => {
      if (snapshotTimerRef.current) clearTimeout(snapshotTimerRef.current);
    },
    []
  );

  // 1巡し終えたシャッフルを、次の巡の先頭へ組み直す（要件 6.2）。
  // リピートONの1巡の切れ目は、そのまま鳴らし続ける（autoplay）。リピートOFFで最後まで鳴り終えたときは、
  // 同じ組み直しを、止めたまま行う（onQueueEnd）。保存しているカーソルと位置が最後の曲のままだと、
  // 次に同じキューを始めたとき、最後の1曲だけ鳴って止まる。
  const startNextCycleQueue = useCallback(
    async (lastPlayed: string | null, autoplay: boolean) => {
      const queueKey = queueKeyRef.current;
      const epochAtStart = queueEpochRef.current;
      // 全曲キューの2巡目は、その時点のライブラリを元に作り直す。
      // 1巡の途中で増えた曲も次の巡から出てくるようにするため。
      // アーティストやアルバムのキューは対象が決まっているのでそのまま使う。ただし、この巡の
      // 途中で再生キューから外した曲は、次の巡では戻す（外すのは、その巡のあいだだけ）。
      const source =
        queueKey === ALL_KEY
          ? tracksRef.current
          : [...queueRef.current, ...skippedTracksRef.current];
      // 作り直す元の曲が空なら、何もしない。空の順列を保存して setQueue([]) すると、利用者のキューと
      // 保存した続きが消える（tracksRef がまだ同期されていない、など。起こらない前提にしない）。
      if (source.length === 0) {
        addLog('組み直す曲が空のため、組み直しを見送った');
        return;
      }
      const ids = source.map((t) => t.id);
      const nextState = await startNextCycle(queueKey, ids, lastPlayed);
      // この await（保存の読み書き）の間に別のキューが始まっていたら、何もしない。
      // 続けると、古いキューの並びを新しいキーで applyShuffle・setQueue し直し、
      // 新しいキューを上書きする（順番再生の seq: なら、保存も食い違う）。
      // applyShuffle の前で戻ること。setQueue() の直前で止めるだけでは、
      // applyShuffle で戻した古い状態が残る（docs/requirements.md 13.9）。
      // キーだけでは足りない：保存しない再生（playFrom）は全曲のキーのまま
      // 同期的にキューを入れ替えるので、キューの世代でも見る
      // （applyQueue は、キューを始める・復元する・空にするときにしか呼ばれず、そのたびに
      // 世代が進む。再生キューから1曲外す操作は進めない）。
      // startNextCycle が古いキーに書いた次の巡は、そのキューの正しい続きなので残す。
      if (queueKeyRef.current !== queueKey || queueEpochRef.current !== epochAtStart) {
        // 古いキューの保存を、startNextCycle が保存した次の巡（cursor 0）にそろえる。
        // 通常は続きの setQueue() が出す onTrackChange(0) が、位置を 0 に戻し、全曲なら
        // FAB の進捗も更新する。戻る場合はそれが走らないので、ここで行う。でないと、
        // あとで「続きから」を押したとき、新しい巡の1曲目が前の巡の最後の曲の保存位置まで
        // シークされ、FAB は前の巡の N/N のままになる（docs/requirements.md 13.9）。
        void writeJson(StorageKeys.playbackPosition(queueKey), 0);
        // 同じ全曲のシャッフルが新しく始まっているなら、その側が進捗の持ち主なので触らない
        if (queueKey === ALL_KEY && !(queueKeyRef.current === ALL_KEY && shuffleRef.current)) {
          setAllProgress(progressOf(nextState));
        }
        return;
      }
      applyShuffle(nextState);
      // ここも -1（未再生）にする。0 のままだと、1曲だけのキューでは
      // この直後の setQueue() が出す onTrackChange（index 0）を
      // 「previous(0) === order.length-1(0)」でまた1巡完了と誤検知し、
      // 再構成→setQueue→誤検知……のループに入ってしまう（起点を
      // -1 にした今回の修正は、この再構成パス自身には効いていなかった）。
      lastIndexRef.current = -1;

      const byId = new Map(source.map((t) => [t.id, t]));
      const ordered = nextState.order
        .map((id) => byId.get(id))
        .filter((t): t is Track => t != null);
      applyQueue(ordered);

      // 止めたまま組み直すときは、先に止める。リピートOFFで鳴り終えた Android のプレイヤーは再生の意図
      // （playWhenReady）が立ったままで、止めずにキューを替えると、先頭の曲が鳴り出す
      if (!autoplay) RetracksPlayer.pause();
      await RetracksPlayer.setQueue(ordered, 0, queueKey);
      if (autoplay) RetracksPlayer.play();
      addLog(
        autoplay
          ? '1巡完了。順列を作り直して2巡目へ'
          : '最後まで再生。順列を作り直して先頭へ戻した（停止）'
      );
    },
    [addLog, applyShuffle, applyQueue]
  );

  // リピートOFFで最後の曲まで鳴り終えたときの巻き戻し。ネイティブの onQueueEnd と、起動時の復元
  // （JS が動いていない間に鳴り終えていた）の両方から呼ぶ。何をするかの判定は src/queueEnd.ts。
  //   - シャッフル：順列を作り直して、止めたままカーソル0・位置0（startNextCycleQueue）
  //   - 順番再生（seq:）：同じ並びのまま、カーソル0・位置0で積み直す
  // 止めてから積み直す理由は startNextCycleQueue のコメント。
  const rewindAfterQueueEnd = useCallback(
    (index: number, id: string | null) => {
      // 巻き戻しの最中に、もう1回呼ばれたら弾く（JS の起動中にちょうど鳴り終えると、onQueueEnd と
      // 起動時の復元の両方から呼ばれうる）。2回目が保存の順列だけを別の並びに書き換え、
      // プレイヤーの順列と食い違ってしまう
      if (rewindingRef.current) return;
      const queue = queueRef.current;
      const action = decideQueueEndAction({
        queueIds: queue.map((t) => t.id),
        index,
        id,
        hasShuffle: shuffleRef.current != null,
        orderedLive: orderedLiveRef.current,
      });
      if (action === 'ignore') return;

      const state = shuffleRef.current;
      rewindingRef.current = true;
      const done = () => {
        rewindingRef.current = false;
      };
      if (action === 'next-cycle' && state) {
        void startNextCycleQueue(state.order[state.order.length - 1] ?? null, false)
          .then(refreshQueueSnapshots)
          .catch((e) => addLog(`終了後の巻き戻し ERROR: ${String(e)}`))
          .finally(done);
        return;
      }

      const key = queueKeyRef.current;
      // 例外でも done が呼ばれるように、1つの try にまとめる（最初の await までは同期で走る）
      void (async () => {
        try {
          // -1 にしておく理由は startNextCycleQueue と同じ（先頭へ戻る最初の onTrackChange を1巡完了と誤検知しない）
          lastIndexRef.current = -1;
          void saveOrderedCursor(key, 0);
          void writeJson(StorageKeys.playbackPosition(key), 0);
          // キューの中身は変わらないので applyQueue は呼ばない
          RetracksPlayer.pause();
          await RetracksPlayer.setQueue(queue, 0, key);
          addLog('最後まで再生。順番再生を先頭へ戻した（停止）');
          refreshQueueSnapshots();
        } catch (e) {
          addLog(`終了後の巻き戻し ERROR: ${String(e)}`);
        } finally {
          done();
        }
      })();
    },
    [addLog, startNextCycleQueue, refreshQueueSnapshots]
  );

  /**
   * ライブラリの読み込みと、生きているネイティブセッションへの接続。
   * 起動時と、権限拒否からの再試行（retryPermission/AppState 復帰）の
   * 両方から呼べるよう、起動 effect から切り出した。呼び出し時点で
   * 権限が許可されている前提（呼び出し側で確認する）。
   */
  const loadLibraryAndSession = useCallback(async () => {
    // アルバムの年は曲一覧の走査結果を待つ必要が無いので、loadLibrary() と
    // 並行に投げる。artists/albums 自体は tracks から導出されるので
    // 別途フェッチする必要がない（→ deriveArtists()/deriveAlbums()）。
    void RetracksPlayer.getAlbumYears()
      .then((years) => setAlbumYears(years))
      .catch(() => {
        // 年が引けなくてもアルバム一覧自体は組み立てられる（year: null に倒れる）
      });

    const result = await loadLibrary();
    applyTracks(result.tracks);
    setLibraryLoaded(true);

    // 再生していなくても FAB に「続きから」を出せるよう、保存済みの1巡を読む
    const savedAll = await loadShuffle(ALL_KEY);
    if (savedAll) setAllProgress(progressOf(savedAll));

    // 走査は待たせず裏で行い、差分があったときだけ静かに反映する。
    // 起動のたびに2〜4秒待たされるのを避けつつ、曲の増減には追従する。
    // artists/albums は tracks から導出されるので、applyTracks() だけで
    // 両方とも一緒に最新化される（曲一覧とズレる、という形のバグが
    // 構造的に起きなくなった）。
    if (Date.now() - result.scannedAt > RESCAN_AFTER_MS) {
      void (async () => {
        try {
          const refreshed = await refreshLibrary(result.tracks);
          if (refreshed.added.length === 0 && refreshed.removed.length === 0) return;
          applyTracks(refreshed.tracks);
          addLog(`裏で再走査（追加${refreshed.added.length} 削除${refreshed.removed.length}）`);
        } catch {
          // 走査に失敗してもキャッシュで動くので黙って諦める
        }
      })();
    }
    addLog(
      `ライブラリ ${result.tracks.length}曲 / ${result.elapsedMs}ms` +
        `（${result.source === 'cache' ? 'キャッシュ' : '走査'}）`
    );

    // サービスが生きていればそのセッションを引き継ぐ。ここで組み直すと
    // 再生中の曲が区間の先頭へ戻ってしまう。
    const current = await waitForConnection();
    if (current && current.queueSize > 0) {
      // 何を鳴らしているかを知っているのはネイティブ側だけ。JS の保存を
      // 当てにすると、別のキュー（例：全曲シャッフル）の順列に番号だけを
      // 当てはめてしまい、画面と音が食い違う。キューはネイティブから貰う。
      const saved = await RetracksPlayer.getSavedQueue();
      // QueueStore.kt が保存するのは id/uri/title/artist/album/durationMs/
      // artworkUri の7つだけ（→ QueueStore.kt の saveTracks）。artistId/
      // albumId/trackNumber/discNumber/isMusic/folderId/folderName は
      // 持っていない。まず走査済みの library（result.tracks、直前の
      // applyTracks() と同じ内容）を id で引き、そこにある曲は完全な
      // Track で差し替える。走査後に削除・除外された曲（library 側から
      // 消えている）だけ、安全側の値を埋めた不完全な Track にフォールバック
      // する。
      //
      // getSavedQueue() は正直に TrackInput（7フィールドだけ）を返す。
      // 以前はここを as Track[] でキャストしていたが、それは型が
      // 「isMusic は boolean」「artistId は string | null」と主張する
      // フィールドの実体を、埋めないまま undefined にできてしまうという
      // ことでもあった。isMusic 等はそれで気づかれにくい形の不具合に
      // なるだけで済んだが、artistId は影響が直接的だった。ウィジェットから
      // 起動してすぐプレイヤー画面へ来た直後（＝この経路で currentTrack が
      // 作られた直後）にアーティスト名を押すと、undefined の artistId から
      // 名前へフォールバックした id で絞り込むことになり、実際は artistId
      // を持つそのアーティストの曲とは一致せず、アーティスト詳細が空に
      // なっていた（2026-09-11、実機で発覚）。
      //
      // fallback() を Track を返す関数として書くことで、Track に
      // フィールドを足したとき（今後もありうる：追加日、アルバムアーティスト
      // 等）ここが型エラーで止まるようにする。「復元経路も直さなきゃ」を
      // 人間が思い出す前提にしない。
      const fallback = (t: TrackInput): Track => ({
        id: t.id,
        uri: t.uri,
        title: t.title,
        artist: t.artist,
        album: t.album ?? null,
        durationMs: t.durationMs,
        artworkUri: t.artworkUri ?? null,
        isMusic: true,
        folderId: null,
        folderName: null,
        albumId: null,
        artistId: null,
        trackNumber: null,
        discNumber: null,
        addedAt: 0,
      });
      const tracksById = new Map(result.tracks.map((t) => [t.id, t]));
      const nativeQueue: Track[] = saved.tracks.map((t) => tracksById.get(t.id) ?? fallback(t));

      if (nativeQueue.length === current.queueSize) {
        applyQueue(nativeQueue);
        if (saved.key) queueKeyRef.current = saved.key;

        const nativeIds = nativeQueue.map((t) => t.id);
        const key = saved.key || ALL_KEY;

        if (isOrderedKey(key)) {
          // 順番再生（seq:）。シャッフルの順列は持たないので shuffle は null のまま。
          // 保存してある並びが鳴っているキューと完全に同じときだけ、カーソルと
          // 再生位置を書き続けてよい（シャッフルの matches と同じ考え方）。
          const stored = await loadOrdered(key);
          const live =
            stored != null &&
            stored.ids.length === nativeIds.length &&
            stored.ids.every((id, i) => id === nativeIds[i]);
          applyShuffle(null);
          lastIndexRef.current = -1;
          orderedLiveRef.current = live;
          setActiveQueueKey(live ? key : null);
        } else {
          // 1巡の進捗は、保存してある順列がいま鳴っているキューと
          // 完全に同じ並びのときだけ引き継ぐ。長さだけを見ると、曲数が
          // たまたま同じ別の順列を掴んでしまう。
          // 識別子が無い場合（一覧からの再生、または識別子を保存する前の
          // 古いデータ）は全曲の順列を当ててみて、一致すれば拾う。
          const restored = await loadShuffle(key);
          const matches =
            restored != null &&
            restored.order.length === nativeIds.length &&
            restored.order.every((id, i) => id === nativeIds[i]);

          applyShuffle(matches ? { ...restored!, cursor: Math.max(0, current.index) } : null);
          // この巡で外した曲（保存してある）も、次の巡で戻せるよう持っておく
          skippedTracksRef.current = matches
            ? (restored!.skipped ?? [])
                .map((id) => tracksById.get(id))
                .filter((t): t is Track => t != null)
            : [];
          lastIndexRef.current = matches ? Math.max(0, current.index) : -1;
          orderedLiveRef.current = false;
          if (matches && !saved.key) queueKeyRef.current = ALL_KEY;
          setActiveQueueKey(matches ? key : null);
        }
      }
      addLog(`再生中のセッションに接続（${current.index + 1}/${current.queueSize}）`);
      void syncNowPlayingWidget(nativeQueue[current.index] ?? null);
      // JS が動いていない間（ウィジェットだけで鳴らしていた、など）にリピートOFFで鳴り終えていたら、
      // onQueueEnd が届かなかったので、ここで同じ巻き戻しをする。鳴り終えた状態のまま引き継ぐと、
      // カーソルが最後の曲のままで、次に同じキューを始めたとき、最後の1曲だけ鳴って止まる。
      // 曲IDは渡さない（いま引き継いだネイティブのキューそのものなので、食い違いようが無い）。
      // ここでは実行せず予約する：全曲のシャッフルの作り直しは tracksRef（設定を適用した曲一覧）を元にするが、
      // その同期はコミット後の effect で行われ、applyTracks() の直後のこの関数の中では、まだ古い（初回は空の）
      // ままのことがある（予約を処理する effect のコメント参照）。
      if (current.ended === true && nativeQueue.length === current.queueSize) {
        addLog('鳴り終えた状態で接続。先頭へ戻す');
        setEndedRewindRequest({ index: current.index, epoch: queueEpochRef.current });
      }
    } else {
      void syncNowPlayingWidget(null);
    }

    // 鳴っているキューの判定（上）が済んでから一覧を読む
    refreshQueueSnapshots();
  }, [addLog, applyShuffle, applyQueue, applyTracks, refreshQueueSnapshots]);

  /**
   * 権限を取り直す。許可されれば permissionDenied を解除してライブラリを
   * 読み込む。canAskAgain が false（「今後表示しない」を選んだ後）だと
   * OS はダイアログを出さず即座に拒否を返すので、呼び出し側（設定画面への
   * 誘導UI）は canAskAgain を見て「許可する」ではなく「設定を開く」を
   * 出し分けること。
   */
  const retryPermission = useCallback(async () => {
    const permission = await requestPermission();
    if (permission.granted) {
      setPermissionDenied(null);
      await loadLibraryAndSession();
    } else {
      setPermissionDenied({ canAskAgain: permission.canAskAgain });
    }
  }, [loadLibraryAndSession]);

  // ---- 起動 ------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        // 旧版が溜めた、保存しないキューの再生位置を掃除する（失敗しても支障なし）
        void purgeLegacySelectionPositions().catch(() => {});
        // 1.3.0・1.3.1が書いた、キューごとのリピート・メドレーの控え（いまは使わない）も掃除する
        void purgeLegacyPlaybackSettings().catch(() => {});

        // 区間設定は接続前に読む。既定値のまま送ると native 側が「設定が変わった」と
        // 判定し、再生中のキューを組み直してしまう。
        // メドレーのON/OFFも同じ理由で、区間設定の effect が動く前に読む。ネイティブは
        // 区間を控えて引き継ぐので、ONで始めると、OFFだったキューを起動の350ms後に
        // ONで組み直してしまう（setSettingsLoaded と同じ tick で反映する）。
        const savedSetting = await readJson<StoredSegmentSettings>(StorageKeys.settings);
        if (savedSetting && !cancelled) {
          const { rushOn: savedRushOn, ...savedSegment } = savedSetting;
          setSettingState({ ...DEFAULT_SEGMENT, ...savedSegment });
          if (typeof savedRushOn === 'boolean') setRushOnState(savedRushOn);
        }
        if (!cancelled) setSettingsLoaded(true);

        await RetracksPlayer.prepareAsync();
        if (cancelled) return;
        setReady(true);

        // 通知が無いと、ウィジェットから起こしたときに再生中でも通知にも
        // ロック画面にも何も出ない（フォアグラウンドサービス自体は動く）。
        // ライブラリ読み込みを止める理由ではないので、結果は問わず進める。
        try {
          const notif = await RetracksPlayer.requestNotificationPermissionAsync();
          if (!notif.granted) addLog('通知の権限が許可されていません');
        } catch {
          // 権限まわりで失敗しても再生自体は続けられる
        }

        const permission = await requestPermission();
        if (cancelled) return;
        if (!permission.granted) {
          addLog('メディアの権限が許可されていません');
          setPermissionDenied({ canAskAgain: permission.canAskAgain });
          return;
        }
        setPermissionDenied(null);
        await loadLibraryAndSession();
      } catch (e) {
        addLog(`起動 ERROR: ${String(e)}`);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [addLog, loadLibraryAndSession]);

  // ---- 再生イベント ----------------------------------------------------
  useEffect(() => {
    const onTrack = RetracksPlayer.addListener('onTrackChange', (event) => {
      // ポーリング（1秒間隔）だけに任せると、曲送り操作をしてからジャケット・
      // 曲名・ヘッダーのキュー位置が変わるまで最大1秒の遅延に感じられる
      // （2026-09-11）。イベントを受け取った時点で即座に反映させる。
      // shuffle state の有無（playFrom か playTracks か）に関わらず、
      // どの曲送りでも遅延なく反映したいので、下のガードより前で呼ぶ。
      const latestStatus = RetracksPlayer.getStatus();
      setStatus((prev) => (statusEquals(prev, latestStatus) ? prev : latestStatus));

      void syncNowPlayingWidget(
        event.index >= 0 ? (queueRef.current[event.index] ?? null) : null
      );

      // 保存している順番再生（seq:）。シャッフルの順列は無いので、1巡の管理
      // （下）には入らず、カーソルと再生位置の保存だけを行う。
      if (!shuffleRef.current && orderedLiveRef.current) {
        if (event.index >= 0) {
          void saveOrderedCursor(queueKeyRef.current, event.index);
          void writeJson(StorageKeys.playbackPosition(queueKeyRef.current), 0);
        }
        return;
      }

      const state = shuffleRef.current;
      if (!state || event.index < 0) return;

      const previous = lastIndexRef.current;
      lastIndexRef.current = event.index;

      // 1巡し終えて先頭へ戻った（要件 6.2）
      if (previous === state.order.length - 1 && event.index === 0) {
        void startNextCycleQueue(state.order[previous] ?? null, true);
        return;
      }

      const updated = { ...state, cursor: event.index };
      applyShuffle(updated);
      if (queueKeyRef.current === ALL_KEY) setAllProgress(progressOf(updated));
      void saveCursor(queueKeyRef.current, event.index);
      void writeJson(StorageKeys.playbackPosition(queueKeyRef.current), 0);
    });

    // リピートOFFで、キューの最後の曲まで鳴り終えて止まった。続きの保存を先頭へ戻し、プレイヤーも
    // 先頭の曲で止めておく。最後の曲の位置のまま残すと、次に同じキューを始めたとき（アーティストの
    // シャッフル、キュータブの行など）、保存してある最後の1曲だけ鳴って、また止まる。
    const onQueueEnd = RetracksPlayer.addListener('onQueueEnd', (event) => {
      rewindAfterQueueEnd(event.index, event.id);
    });

    // リピート設定の変更通知。cycleRepeat() 側では以前、変更直後に
    // getStatus() を読み直して即時反映しようとしていたが、ネイティブの
    // setRepeatMode() がメインスレッドへの非同期 post を挟むため、その
    // 読み直しは post が終わる前の古い値を返していた（2026-10）。
    // onTrackChange と同じ、ネイティブ側で値を確定させた後に送られる
    // イベントで反映する。画面側（player.tsx）は usePlayback() の value
    // ではなく usePlaybackStatus() の repeatMode を読む。value に含めると
    // repeatMode が変わるたびに index 画面など usePlayback() の購読者
    // 全員が再レンダーされてしまう（2026-10、repeatMode を使うのは
    // player.tsx だけなので value から外した）。
    const onRepeatModeChange = RetracksPlayer.addListener(
      'onRepeatModeChange',
      (event) => {
        setStatus((prev) => {
          if (!prev || prev.repeatMode === event.repeatMode) return prev;
          return { ...prev, repeatMode: event.repeatMode };
        });
      }
    );

    // 再生/一時停止の切り替え通知。ネイティブは以前から onPlaybackStateChange
    // を送っていたが、JS 側がリッスンしておらず、toggle() 直後のアイコン
    // 反映が1秒ポーリング任せになっていた（2026-10、repeatMode と同根）。
    const onPlaybackStateChange = RetracksPlayer.addListener(
      'onPlaybackStateChange',
      (event) => {
        setStatus((prev) => {
          if (
            !prev ||
            (prev.isPlaying === event.isPlaying &&
              prev.shouldShowPlayButton === event.shouldShowPlayButton)
          ) {
            return prev;
          }
          return {
            ...prev,
            isPlaying: event.isPlaying,
            shouldShowPlayButton: event.shouldShowPlayButton,
          };
        });
      }
    );

    const timer = setInterval(() => {
      // status を見ているのは画面（MiniPlayer・プレイヤー画面・デバッグ画面）
      // だけで、バックグラウンドでは誰も見ていない。再生自体はサービス側で
      // 続くので、ここを止めても音は途切れない。→ isBackgroundRef のコメント。
      if (isBackgroundRef.current) return;
      const next = RetracksPlayer.getStatus();
      setStatus((prev) => (statusEquals(prev, next) ? prev : next));
    }, 1000);

    // 再生位置を定期保存。サービスごと終了した場合に途中から再開できる。
    const saver = setInterval(() => {
      // シャッフル状態も保存中の順番再生も無いキュー（1曲だけの順番再生、
      // 識別子を持たない旧版のキュー）は、queueKeyRef が 'all' のままになっている。
      // そのまま書くと、全曲シャッフルの再生位置（position:all）を別のキューの
      // 位置で上書きし、次に FAB の「続きから」を押したとき、全曲側の現在曲が
      // その位置まで seek されてしまう（→ docs/requirements.md v2.48）。
      if (!shuffleRef.current && !orderedLiveRef.current) return;
      const current = RetracksPlayer.getStatus();
      if (current?.isPlaying && current.positionMs > 0) {
        void writeJson(
          StorageKeys.playbackPosition(queueKeyRef.current),
          Math.round(current.positionMs)
        );
      }
    }, 5000);

    return () => {
      onTrack.remove();
      onQueueEnd.remove();
      onRepeatModeChange.remove();
      onPlaybackStateChange.remove();
      clearInterval(timer);
      clearInterval(saver);
    };
  }, [addLog, applyShuffle, applyQueue, startNextCycleQueue, rewindAfterQueueEnd]);

  // ---- バックグラウンドでの振る舞い -------------------------------------
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      // 一覧の画像がメモリの大半を占める。背景では誰も見ていないので手放す。
      // 実測でビットマップが 790枚/79MB から 633枚/59MB へ減った。
      // 再生はサービス側で続くので、捨てても音は途切れない。
      if (state === 'background') Image.clearMemoryCache();
      // 位置ポーリング（下の再生イベント effect）を止める・再開するため
      // のフラグ更新。→ isBackgroundRef の宣言コメント参照。
      isBackgroundRef.current = state !== 'active';
      // 前面に戻った瞬間に一度だけ即時反映する。ポーリングは止めていた間
      // 動いていないので、次の1秒待ちにすると戻った直後だけ古い位置・
      // 再生状態が一瞬見えてしまう。
      if (state === 'active') {
        const latest = RetracksPlayer.getStatus();
        setStatus((prev) => (statusEquals(prev, latest) ? prev : latest));

        // 権限拒否の状態で設定アプリを開いて許可し、戻ってきたときに
        // ユーザーが手動でアプリを再起動しなくても拾えるようにする。
        // ダイアログを出さない確認（checkPermission）だけなので、
        // 単にタブを切り替えて戻ってきただけのときも安全に呼べる。
        if (permissionDenied) {
          void checkPermission().then((permission) => {
            if (permission.granted) {
              setPermissionDenied(null);
              void loadLibraryAndSession();
            }
          });
        }
      }
    });
    return () => subscription.remove();
  }, [permissionDenied, loadLibraryAndSession]);

  // ---- 区間設定 --------------------------------------------------------
  useEffect(() => {
    if (!ready || !settingsLoaded) return;

    // 連打のたびに 1000件超のキューを差し替えないよう、操作が落ち着いてから送る。
    // rushOn の保存は、ネイティブへ送る値と同じここで行う。トグル操作の時点だけで書くと、
    // 続きから再開で戻した値（トグル操作を通らない）が保存されず、次の起動で
    // ネイティブの区間とずれる。
    const timer = setTimeout(() => {
      const stored: StoredSegmentSettings = { ...setting, rushOn };
      void writeJson(StorageKeys.settings, stored);
      RetracksPlayer.setSegment(toSegmentInput(rushOn, setting));
    }, 350);

    return () => clearTimeout(timer);
  }, [ready, settingsLoaded, rushOn, setting]);

  // ---- 操作 ------------------------------------------------------------
  /**
   * シャッフルのキューを始める（新規でも、保存済みの続きでも）。
   * key は呼び出し側が決める。続きから再生するとき、いまの曲集合から作り直した
   * キーでは、保存したときのキーと食い違うことがある（曲が増減した、等）ため。
   *
   * meta が null なら、保存済みのメタデータには触れない（全曲、または続きから）。
   */
  const startShuffleQueue = useCallback(
    async (
      key: string,
      source: Track[],
      meta: QueueMeta | null,
      options?: ResumeOptions
    ) => {
      // 切り替える前に鳴っていたキュー。下で queueKeyRef を書き換える前に控える
      // （保存位置から鳴らすかの判定に使う。→ shouldSeekToSavedPosition）
      const activeKeyBefore = queueKeyRef.current;
      // 保存してある再生位置は、キューを切り替える前に読む。setQueue() が出す
      // onTrackChange のハンドラが「曲が変わった」として位置を 0 に書き戻すため、
      // setQueue() のあとに読むと 0 になり、保存した位置まで戻れなかった
      // （2026-10-15、Pixel 11 で再生を一時停止して保存位置を固定し、別のキュー
      // を挟んで戻る手順で確認。61404ms を保存 → 再開は頭から、ログは
      // onTrackChange の1ms後の読み出しが 0）。切り替え前に読めば、旧キューの
      // 遅れて届くイベントが新しいキューの位置を書き潰すこともない。
      const savedPosition = await readJson<number>(StorageKeys.playbackPosition(key));

      queueKeyRef.current = key;
      orderedLiveRef.current = false;
      setActiveQueueKey(key);

      const { state, resumed } = await prepareShuffle(
        key,
        source.map((t) => t.id)
      );
      // prepareShuffle() が一覧への登録（と古いキューの掃除）を済ませたあとで書く
      if (meta) await saveQueueMeta(key, meta);
      applyShuffle(state);
      // -1（未再生）にしておく。state.cursor を入れると、1曲だけの
      // キューでは cursor が「先頭かつ末尾」になり、再生開始直後の
      // 最初の onTrackChange（previous=cursor=0, event.index=0）を
      // 「1巡完了して先頭へ戻った」と誤検知し、キュー再構成が無限に
      // 繰り返される不具合があった（1曲だけのアルバムをシャッフル
      // 再生すると再生が始まらない）。
      lastIndexRef.current = -1;

      const byId = new Map(source.map((t) => [t.id, t]));
      const ordered = state.order
        .map((id) => byId.get(id))
        .filter((t): t is Track => t != null);
      applyQueue(ordered);
      // 前回、この巡で外した曲（保存してある）。次の巡で戻せるよう持っておく
      skippedTracksRef.current = (state.skipped ?? [])
        .map((id) => byId.get(id))
        .filter((t): t is Track => t != null);

      await RetracksPlayer.setQueue(ordered, state.cursor, key);

      // 全曲のFABと、同じキューの始め直しだけ、曲の途中から鳴らす。キュータブの行・シャッフル
      // ボタンなどで別のキューから切り替えたときは、曲（カーソル）だけ戻して頭から鳴らす。位置は、
      // この setQueue() が出す onTrackChange が 0 に書き戻すので、保存し直す必要は無い
      if (
        shouldSeekToSavedPosition({
          resumed,
          restorePosition: options?.restorePosition === true,
          activeKey: activeKeyBefore,
          key,
        })
      ) {
        if (typeof savedPosition === 'number' && savedPosition > 1000) {
          await seekWhenLoaded(savedPosition, ordered.length, state.cursor);
        }
      }

      RetracksPlayer.play();
      const { played, total } = progressOf(state);
      if (key === ALL_KEY) setAllProgress({ played, total });
      addLog(resumed ? `続きから再開 ${played}/${total}` : `新しい順列 ${total}曲`);
      refreshQueueSnapshots();
    },
    [addLog, applyShuffle, applyQueue, refreshQueueSnapshots]
  );

  const playTracks = useCallback(
    async (mode: QueueMode, ids: string[], source: Track[], options?: PlayTracksOptions) => {
      if (!ready) return addLog('プレイヤーの準備ができていません');
      if (source.length === 0) return addLog('対象の曲がありません');

      const key = buildQueueKey(mode, mode === 'all' ? [] : ids);
      // 鳴っているシャッフルと同じキューを、もう一度始める操作（全曲のFAB、アーティスト／アルバム
      // 詳細の「シャッフル」など）は、積み直さない。理由と条件は canKeepActiveShuffle() のコメント。
      // どの入口も、このあと自分でプレイヤー画面へ移るので、何もしなくても画面の動きは変わらない。
      // 保存しない再生（曲タブのタップ）はキーが全曲のまま shuffleRef が null なので、素通りする。
      if (
        canKeepActiveShuffle({
          activeKey: queueKeyRef.current,
          key,
          activeOrder: shuffleRef.current ? idsInPass(shuffleRef.current) : null,
          sourceIds: source.map((t) => t.id),
          isPlaying: RetracksPlayer.getStatus().isPlaying,
        })
      ) {
        return;
      }
      const meta =
        mode === 'all'
          ? null
          : mode === 'songs' && options?.names?.length
            ? { srcIds: [], names: options.names }
            : buildMeta(mode, ids, source);
      await startShuffleQueue(key, source, meta, options);
    },
    [ready, addLog, startShuffleQueue]
  );

  const playAll = useCallback(
    async (options?: ResumeOptions) => {
      await playTracks('all', [], tracksRef.current, options);
    },
    [playTracks]
  );

  const playFrom = useCallback(
    async (
      source: Track[],
      index: number,
      options?: PlayFromOptions
    ) => {
      if (!ready || source.length === 0) return;

      // 一覧をそのままキューにする。順列の1巡管理からは外れるので、
      // シャッフル状態は持たない（曲の切り替わりでカーソルも保存しない）。
      applyShuffle(null);
      lastIndexRef.current = -1;
      applyQueue(source);

      const start = Math.max(0, index);

      if (options?.remember !== false && source.length >= MIN_PERSISTED_ORDERED_TRACKS) {
        // 並びと位置を seq: のキューとして保存する（キュータブから続きを再生できる）。
        // 保存は再生の開始を待たせない。
        const ids = source.map((t) => t.id);
        const key = options?.origin
          ? buildOriginKey(options.origin.kind, options.origin.id)
          : buildOrderedKey(ids);
        queueKeyRef.current = key;
        orderedLiveRef.current = true;
        setActiveQueueKey(key);

        const persisted = saveOrdered(
          key,
          ids,
          start,
          options?.names?.length ? { srcIds: [], names: options.names } : buildMeta('seq', [], source)
        )
          .then(() => writeJson(StorageKeys.playbackPosition(key), 0))
          .catch(() => {
            // 保存に失敗しても再生は続けられる（キュータブに載らないだけ）
          });
        await RetracksPlayer.setQueue(source, start, key);
        RetracksPlayer.play();
        // 呼び出し側（画面遷移）を保存の完了まで待たせない。一覧は保存が済んでから読み直す
        void persisted.then(refreshQueueSnapshots);
      } else {
        // 保存しない再生（曲タブの複数選択なしのタップ = remember: false、または
        // 1曲だけのキュー。続きから再生する価値が無く、一覧を埋めるだけ）。
        // 順列も保存しないので識別子は空にする。これを残すと、次回の起動で
        // 別のキューの順列を拾ってしまう。
        orderedLiveRef.current = false;
        setActiveQueueKey(null);
        queueKeyRef.current = buildQueueKey('all');
        await RetracksPlayer.setQueue(source, start, '');
        RetracksPlayer.play();
      }
      addLog(`一覧から再生 ${index + 1}/${source.length}`);
    },
    [ready, addLog, applyShuffle, applyQueue, refreshQueueSnapshots]
  );

  /**
   * 保存してある順番再生（seq:）を続きから再生する。
   *
   * 並びは保存時点のスナップショットで、曲は足さない。ライブラリから消えた曲は
   * 詰める。詰めたあとの並びと位置は保存し直す（でないと、次の起動時に鳴っている
   * キューと保存内容が食い違い、続きの保存が止まる。→ 起動時の復元）。
   */
  const resumeOrdered = useCallback(
    async (key: string): Promise<boolean> => {
      // 切り替える前に鳴っていたキュー（保存位置から鳴らすかの判定に使う）
      const activeKeyBefore = queueKeyRef.current;
      const stored = await loadOrdered(key);
      if (!stored) return false;
      // 切り替え前に読む理由は startShuffleQueue() と同じ
      const savedPosition = await readJson<number>(StorageKeys.playbackPosition(key));

      const byId = new Map(tracksRef.current.map((t) => [t.id, t]));
      const list: Track[] = [];
      let before = 0;
      stored.ids.forEach((id, i) => {
        const track = byId.get(id);
        if (!track) return;
        if (i < stored.cursor) before += 1;
        list.push(track);
      });
      if (list.length === 0) return false;

      // 途中だった曲が消えていたら、その次の曲を頭から
      const currentGone = !byId.has(stored.ids[stored.cursor]);
      const index = Math.min(before, list.length - 1);

      applyShuffle(null);
      lastIndexRef.current = -1;
      applyQueue(list);
      queueKeyRef.current = key;
      orderedLiveRef.current = true;
      setActiveQueueKey(key);

      await saveOrdered(
        key,
        list.map((t) => t.id),
        index
      );
      if (currentGone) await writeJson(StorageKeys.playbackPosition(key), 0);
      await RetracksPlayer.setQueue(list, index, key);

      // 別のキューから切り替えるなら、途中だった曲を頭から鳴らす（startShuffleQueue() と同じ。
      // 位置は、setQueue() が出す onTrackChange が 0 に書き戻す）
      if (
        !currentGone &&
        shouldSeekToSavedPosition({
          resumed: true,
          restorePosition: false,
          activeKey: activeKeyBefore,
          key,
        })
      ) {
        if (typeof savedPosition === 'number' && savedPosition > 1000) {
          await seekWhenLoaded(savedPosition, list.length, index);
        }
      }

      RetracksPlayer.play();
      addLog(`順番再生を続きから ${index + 1}/${list.length}`);
      refreshQueueSnapshots();
      return true;
    },
    [addLog, applyShuffle, applyQueue, refreshQueueSnapshots]
  );

  const resumeQueue = useCallback(
    async (key: string): Promise<boolean> => {
      if (!ready) return false;
      const kind = kindOfKey(key);
      const library = tracksRef.current;

      if (kind === 'all') {
        if (library.length === 0) return false;
        await playAll();
        return true;
      }
      if (kind === 'seq') return resumeOrdered(key);
      if (kind === 'unknown') return false;

      let source: Track[];
      let meta: QueueMeta | null = null;
      if (kind === 'songs') {
        // 曲を選んだキューは、保存してある順列そのものが「選んだ曲の集まり」
        const saved = await loadShuffle(key);
        if (!saved) return false;
        const wanted = new Set(saved.order);
        source = library.filter((t) => wanted.has(t.id));
      } else {
        const stored = await loadQueueMeta(key);
        // メタデータの無い旧データは、実在するIDから組み立て直せたときだけ拾う
        const srcIds = stored?.srcIds.length
          ? stored.srcIds
          : legacySrcIds(key, knownSourceIds(kind, library));
        if (!srcIds) return false;
        source = tracksForSelection(library, kind === 'artist' ? 'artists' : 'albums', srcIds);
        if (!stored) meta = buildMeta(kind, srcIds, source);
      }
      if (source.length === 0) return false;

      await startShuffleQueue(key, source, meta);
      return true;
    },
    [ready, playAll, resumeOrdered, startShuffleQueue]
  );

  const removeQueue = useCallback(
    async (key: string) => {
      // 鳴っているキューを消すと、曲が変わるたびにカーソルと位置が書かれ、
      // 一覧に載らない保存内容が残ってしまう
      if (key === queueKeyRef.current && (shuffleRef.current != null || orderedLiveRef.current)) {
        return;
      }
      await removeStoredQueue(key);
      // 全曲を消したら、画面下のボタン（「全曲シャッフル再開 N/M」）の進み具合も戻す
      if (key === ALL_KEY) setAllProgress(null);
      refreshQueueSnapshots();
    },
    [ALL_KEY, refreshQueueSnapshots]
  );

  // 外す処理は、同時に2つ走らせない（removeFromQueue）。1つ目が await しているあいだに2つ目が
  // 始まると、2つ目が await の前に読んだ古い並び（queueRef）から書き戻して、1つ目で外した曲が
  // 画面に戻る（ネイティブとは食い違ったままになる）。ダイアログを挟むので人の操作では起きにくいが、
  // 起きると、キューを始め直すまで直らない。
  const removingRef = useRef(false);

  const removeFromQueueOnce = useCallback(
    async (index: number, trackId: string): Promise<boolean> => {
      const list = queueRef.current;
      const track = list[index];
      const before = RetracksPlayer.getStatus();
      if (!track || track.id !== trackId) return false;
      if (!canRemoveFromQueue(list.length, before.index, index)) return false;

      // 順列があるのに、その添字の曲が画面の曲と違うときは外さない。外すと、順列には曲が残った
      // ままキューだけ1曲減り、以後ずっと順列の添字とキューの添字が合わなくなる（1巡完了の
      // 判定も外れる）。いまのコードでは起きないはずだが、起きたときに黙って壊れ続けないようにする
      const shuffleBefore = shuffleRef.current;
      if (shuffleBefore && shuffleBefore.order[index] !== track.id) {
        addLog(`順列と並びが合わないので、外さない ${index + 1}/${list.length}`);
        return false;
      }

      const epoch = queueEpochRef.current;
      const key = queueKeyRef.current;
      // 外せるかの最終判定はネイティブ。曲IDも渡して、画面とずれたまま別の曲を外さないようにする。
      // 戻り値は、外したあとの「鳴っている曲」の添字（外さなかったときは -1）
      const newCurrent = await RetracksPlayer.removeFromQueue(index, track.id);
      if (newCurrent < 0) return false;
      // await の間に別のキューが始まっていたら、画面の状態には触れない（新しいキューが自分の状態を持つ）
      if (queueEpochRef.current !== epoch) return true;

      // 同じキューの中身が減るだけなので、applyQueue() は呼ばない（世代を進めない。→ queueEpochRef）。
      // 添字が詰まる分の status も、同じ描画でそろえる（次のポーリングまで、強調の行がずれる）
      const next = list.filter((_, i) => i !== index);
      queueRef.current = next;
      setQueue(next);
      const latest = RetracksPlayer.getStatus();
      setStatus((prev) => (statusEquals(prev, latest) ? prev : latest));
      // 1巡完了の判定（previous === 最後の添字）が、外した分だけずれないように
      if (lastIndexRef.current > index) lastIndexRef.current -= 1;

      const shuffleState = shuffleRef.current;
      if (shuffleState && shuffleState.order[index] === track.id) {
        const updated = removeFromOrder(shuffleState, index, newCurrent);
        applyShuffle(updated);
        // 外した曲は、次の巡で戻す。いまの巡の保存（skipped）は再開で入れ直されないためのもの
        skippedTracksRef.current = [...skippedTracksRef.current, track];
        if (key === ALL_KEY) setAllProgress(progressOf(updated));
        void saveShuffle(key, updated)
          .then(refreshQueueSnapshots)
          .catch(() => {});
      } else if (!shuffleState && orderedLiveRef.current) {
        const ids = removeFromOrdered(
          list.map((t) => t.id),
          index
        );
        void saveOrdered(key, ids, newCurrent)
          .then(refreshQueueSnapshots)
          .catch(() => {});
      }
      // どちらでもない再生（保存しない再生）は、ネイティブと画面の状態だけ。保存するものが無い
      addLog(`再生キューから外した ${index + 1}/${list.length}`);
      return true;
    },
    [ALL_KEY, addLog, applyShuffle, refreshQueueSnapshots]
  );

  const removeFromQueue = useCallback(
    async (index: number, trackId: string): Promise<boolean> => {
      if (removingRef.current) return false;
      removingRef.current = true;
      try {
        return await removeFromQueueOnce(index, trackId);
      } finally {
        removingRef.current = false;
      }
    },
    [removeFromQueueOnce]
  );

  /**
   * リピートの切り替え。OFF → 全曲 → 1曲 → OFF の順に巡る。
   *
   * 設定そのものはネイティブ側のプレイヤーが持っていて、次回の起動でも
   * 復元される。ここでは巡回の順番だけを決める。
   */
  const cycleRepeat = useCallback(() => {
    // ここで読む current は連打対策（200ms以内の2回目が同じ値に戻らない
    // ようにする、→ RetracksPlayerModule.kt の setRepeatMode のコメント）
    // のためのもので、画面への反映は onRepeatModeChange イベント経由。
    const current = RetracksPlayer.getStatus().repeatMode ?? RepeatMode.All;
    const next =
      current === RepeatMode.Off
        ? RepeatMode.All
        : current === RepeatMode.All
          ? RepeatMode.One
          : RepeatMode.Off;
    RetracksPlayer.setRepeatMode(next);
  }, []);

  const rescan = useCallback(async () => {
    // 2本まとめて Promise.all にすると、アルバムの年の取得だけが失敗した
    // ときに曲一覧の再走査結果まで丸ごと捨てられてしまう。allSettled に
    // して、成功した分だけを反映する。artists/albums は tracks から
    // 導出されるので、ここで別途取得する必要はない。
    const [libraryResult, yearsResult] = await Promise.allSettled([
      refreshLibrary(rawTracksRef.current),
      RetracksPlayer.getAlbumYears(),
    ]);

    if (yearsResult.status === 'fulfilled') setAlbumYears(yearsResult.value);

    if (libraryResult.status === 'fulfilled') {
      const result = libraryResult.value;
      applyTracks(result.tracks);
      addLog(
        `再走査 ${result.tracks.length}曲 / ${result.elapsedMs}ms ` +
          `(追加${result.added.length} 削除${result.removed.length})`
      );
    } else {
      addLog(`再走査 ERROR: ${String(libraryResult.reason)}`);
    }
  }, [addLog, applyTracks]);

  const clearStorage = useCallback(async () => {
    await clearAll();
    applyShuffle(null);
    applyQueue([]);
    setAllProgress(null);
    setQueueSnapshots([]);
    setActiveQueueKey(null);
    orderedLiveRef.current = false;
    lastIndexRef.current = -1;
    addLog('保存内容を消去しました');
  }, [addLog, applyShuffle, applyQueue]);

  // status が変わるたび（毎秒）再計算されるが、返すのは queue の要素そのもの
  // （コピーではない）なので、index が変わらない限り参照は同じになる。
  // これにより value の useMemo が毎秒作り直されずに済んでいる——ここで
  // 新しいオブジェクト/配列を返す実装に変えると、この下の value が毎秒
  // 新しい参照になり、usePlayback() 全消費者の再レンダー止めが丸ごと
  // 効かなくなる（2026-09-11 のネイティブメモリリーク修正の前提）。
  const currentTrack = useMemo(() => {
    if (!status || status.index < 0) return null;
    return queue[status.index] ?? null;
  }, [queue, status]);

  const progress = useMemo(() => (shuffle ? progressOf(shuffle) : null), [shuffle]);

  // プリミティブなので、曲が変わらない限り value の useMemo を作り直さない
  // （status の参照は毎秒変わる。→ currentTrack のコメント）。
  const activeIndex = status ? status.index : -1;

  // 設定（音楽以外の除外・短い曲の除外・除外フォルダ・並べ替え）を適用した
  // 公開用の一覧。走査結果そのものは rawTracks 側に残し、設定が変わっても
  // ネイティブへ問い合わせ直さずに即座に反映できるようにする。
  const excludedFolderSet = useMemo(() => new Set(excludedFolderIds), [excludedFolderIds]);

  const tracks = useMemo(() => {
    let filtered = rawTracks;
    if (excludeNonMusic) filtered = filtered.filter((t) => t.isMusic);
    if (excludeShortTracks) {
      filtered = filtered.filter((t) => t.durationMs >= shortTrackThresholdSec * 1000);
    }
    if (excludedFolderSet.size > 0) {
      // folderId が無い曲（scanLibrary() 以外の由来、または走査と
      // getTrackFolders() の間に増えた曲）は除外しない側に倒す。
      filtered = filtered.filter((t) => !t.folderId || !excludedFolderSet.has(t.folderId));
    }
    return sortByField(filtered, (t) => t.title, articleOptions);
  }, [
    rawTracks,
    excludeNonMusic,
    excludeShortTracks,
    shortTrackThresholdSec,
    excludedFolderSet,
    articleOptions,
  ]);

  // 除外フォルダ設定画面向け。非表示のフォルダも含めて全件出す必要があるため
  // rawTracks（設定適用前）から作る。folderId が無い曲は集計しない。
  const folders = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; trackCount: number }>();
    for (const t of rawTracks) {
      if (!t.folderId) continue;
      const existing = byId.get(t.folderId);
      if (existing) {
        existing.trackCount += 1;
        continue;
      }
      byId.set(t.folderId, { id: t.folderId, name: t.folderName || t.folderId, trackCount: 1 });
    }
    // 他の一覧（tracks/artists/albums）と同じ並べ替え規則に揃える
    // （Collatorを都度作らず使い回す。→ src/sorting.ts）。
    return sortByField([...byId.values()], (f) => f.name, articleOptions);
  }, [rawTracks, articleOptions]);

  // tracks（設定適用後）から導出する。これにより「音楽以外を除外」等の
  // 設定が、曲一覧だけでなくアーティスト/アルバムタブにも一様に効くように
  // なった。以前は getArtists()/getAlbums() で MediaStore に別問い合わせを
  // していたため、この2つのタブだけ設定が効かない、という但し書きが
  // 複数の設定項目に重なっていた（→ docs/requirements.md 10.6）。
  const artists = useMemo(
    () => sortByField(deriveArtists(tracks), (a) => a.name, articleOptions),
    [tracks, articleOptions]
  );

  const albums = useMemo(
    () => sortByField(deriveAlbums(tracks, albumYears), (a) => a.title, articleOptions),
    [tracks, albumYears, articleOptions]
  );

  // playAll・シャッフルの2巡目再構成など、再生系の処理は tracksRef を直接読む。
  // 除外された短い曲が紛れ込まないよう、公開用（設定適用後）の一覧と同期させる。
  //
  // 注意: この同期はコミット後の effect で行われるため、applyTracks() を
  // 呼んだ直後の“同じ関数の中で”tracksRef.current を読んでも、まだ古い値の
  // ままになる。現状それをやっている箇所は無い（playAll と1巡完了時の
  // 再構成は、どちらもユーザー操作／ネイティブの再生イベントが起点で、
  // 必ずこの effect が一度走った後に実行される）。新しく
  // 「applyTracks() の直後に tracksRef を読む」コードを足すときは、
  // この非同期性を踏まえること。
  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);

  // 起動時の復元で予約した、鳴り終えた状態の巻き戻し（loadLibraryAndSession）を実行する。
  // **上の tracksRef の同期の effect より後に置く**（同じコミットでは、宣言の順に走る）。全曲（all）の
  // シャッフルは、作り直すときに tracksRef を読む。復元の関数の中から直接呼ぶと、tracksRef がまだ空の
  // ことがあり、そのとき空の順列を保存して、キューを空にしてしまう。設定（短い曲・音楽以外・フォルダの
  // 除外）の読み込み前も、除外したはずの曲が次の巡に入るので、読み込みを待つ。
  // 予約してから実行までの間に別のキューが始まっていたら（キューの世代が進んでいたら）捨てる。
  // 同じキューのまま、通知やウィジェットの再生ボタンで鳴り直していた（ENDED を抜けていた）ときも捨てる
  // （世代は進まないので、世代だけでは見分けられない。通すと、鳴っている曲を止めて先頭へ積み直す）。
  useEffect(() => {
    if (!endedRewindRequest || !appSettingsReady) return;
    setEndedRewindRequest(null);
    if (queueEpochRef.current !== endedRewindRequest.epoch) return;
    if (RetracksPlayer.getStatus().ended !== true) {
      addLog('予約した巻き戻しを見送った（鳴り終えた状態ではなくなっていた）');
      return;
    }
    rewindAfterQueueEnd(endedRewindRequest.index, null);
  }, [endedRewindRequest, appSettingsReady, rewindAfterQueueEnd, addLog]);

  // status は含めない（250msごとに新しいオブジェクトになるため。
  // → usePlaybackStatus()）。toggle はネイティブ側で現在の Player 状態を
  // 見て判定するので、この value が古いタイミングで作られていても問題ない。
  const value: PlaybackValue = useMemo(
    () => ({
      ready,
      libraryLoaded,
      permissionDenied,
      retryPermission,
      tracks,
      artists,
      albums,
      folders,
      queue,
      currentTrack,
      progress,
      allProgress,
      queueSnapshots,
      activeQueueKey,
      activeIndex,
      resumeQueue,
      removeQueue,
      removeFromQueue,
      setting,
      rushOn,
      log,
      setSetting: (update: (prev: SegmentSetting) => SegmentSetting) =>
        setSettingState((prev) => update(prev)),
      setRushOn,
      playTracks,
      playAll,
      playFrom,
      play: () => RetracksPlayer.play(),
      pause: () => RetracksPlayer.pause(),
      toggle: () => RetracksPlayer.toggle(),
      next: () => RetracksPlayer.next(),
      previous: () => RetracksPlayer.previous(),
      skipTo: (index: number) => RetracksPlayer.skipTo(index),
      seekTo: (positionMs: number) => void RetracksPlayer.seekTo(positionMs),
      playCurrentFromStart: () => RetracksPlayer.playCurrentFromStart(),
      cycleRepeat,
      rescan,
      clearStorage,
    }),
    [
      ready,
      libraryLoaded,
      permissionDenied,
      retryPermission,
      tracks,
      artists,
      albums,
      folders,
      queue,
      currentTrack,
      progress,
      allProgress,
      queueSnapshots,
      activeQueueKey,
      activeIndex,
      resumeQueue,
      removeQueue,
      removeFromQueue,
      setting,
      rushOn,
      log,
      setRushOn,
      playTracks,
      playAll,
      playFrom,
      cycleRepeat,
      rescan,
      clearStorage,
    ]
  );

  return (
    <PlaybackStatusContext.Provider value={status}>
      <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>
    </PlaybackStatusContext.Provider>
  );
}
