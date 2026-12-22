/** キューに積む1曲。JS 側で並べ替え済みの順序で渡すこと。 */
export type TrackInput = {
  id: string;
  uri: string;
  title: string;
  artist: string;
  album?: string | null;
  /** 曲の長さ（ミリ秒）。区間解決に使うので、判っているなら必ず渡す。 */
  durationMs: number;
  /** ジャケットの URI。通知とロック画面に表示される。 */
  artworkUri?: string | null;
};

/** RUSH の区間設定。null を渡すと RUSH OFF（フル再生）。 */
export type SegmentInput = {
  startMs: number;
  lengthMs: number;
  /** フェードアウトの長さ */
  fadeMs: number;
  /** フェードインの長さ */
  fadeInMs: number;
};

/**
 * getTrackFolders() の戻り値。3つのうち2つ（nonMusicTrackIds・folderNames）は
 * 曲数ぶんではなく、非音楽の曲数・フォルダ数ぶんで済む形にしてある
 * （→ RetracksPlayerModule.kt のコメント）。folderIdByTrackId だけは曲数ぶんの
 * サイズになる。toTrack() で曲1件ごとに直接引く必要があり（→ src/library.ts）、
 * 逆向き（フォルダ→曲ID一覧）が要る場面（設定画面のフォルダ一覧など）は
 * scanLibrary() 後の Track.folderId で rawTracks 側を groupBy すればよく、
 * ここでも圧縮した形を持つ必要は無いと判断した。
 */
export type TrackFolders = {
  /** IS_MUSIC が明示的に0の曲ID。NULL（値が無い）は音楽として扱うため含まない。 */
  nonMusicTrackIds: string[];
  /** 曲ID→フォルダID。曲数ぶんのサイズになる（上のコメント参照）。 */
  folderIdByTrackId: Record<string, string>;
  /** フォルダID→表示名。 */
  folderNames: Record<string, string>;
};

export type PlayerStatus = {
  connected: boolean;
  /** 実際にいま音が進んでいるか。曲の切り替え等のバッファリング中は一瞬 false になる。 */
  isPlaying: boolean;
  /**
   * 再生/一時停止アイコンの表示・toggle() の判定に使うこと。isPlaying と違い、
   * バッファリング中もユーザーの再生意図を維持したまま true のまま（Media3 の
   * Util.shouldShowPlayButton() と同じ考え方）。false のときに一時停止アイコンを出す。
   */
  shouldShowPlayButton: boolean;
  index: number;
  positionMs: number;
  durationMs: number;
  queueSize: number;
  /** Player.REPEAT_MODE_* と同じ値。RepeatMode を参照。 */
  repeatMode: number;
  /**
   * リピートOFFで最後の曲まで鳴り終えて止まっているか（Android の STATE_ENDED）。iOS は常に省く。
   * JS が動いていない間に鳴り終えたとき、起動時の復元が onQueueEnd と同じ処理をするために使う。
   */
  ended?: boolean;
  /** いまの曲が「通しで再生」に切り替わっているか。 */
  fullPlayback: boolean;
};

/** Player.REPEAT_MODE_* と同じ値 */
export enum RepeatMode {
  Off = 0,
  One = 1,
  All = 2,
}

export type RetracksPlayerEvents = {
  onTrackChange: (event: { index: number; id: string }) => void;
  onPlaybackStateChange: (event: {
    isPlaying: boolean;
    shouldShowPlayButton: boolean;
  }) => void;
  /**
   * リピート設定が変わったときの通知。Android は controller 接続後のみ
   * （→ RetracksPlayerModule.kt の onRepeatModeChanged のコメント）。
   */
  onRepeatModeChange: (event: { repeatMode: number }) => void;
  /**
   * リピートOFFで、キューの最後の曲まで鳴り終えて止まったときの通知（曲が1つも無いキューでは送らない）。
   * リピートONの1巡の切れ目では送らない（その場合は onTrackChange で先頭へ戻る）。
   * JS は、保存している続きの位置を先頭へ戻す（→ src/playback.tsx）。
   */
  onQueueEnd: (event: { index: number; id: string }) => void;
  /**
   * 区間が切り替わったときの通知。
   * 切り出し自体は ExoPlayer が行うため、実経過時間と期待値の差で精度を測る。
   */
  onSegmentCut: (event: {
    expectedMs: number;
    elapsedMs: number;
    driftMs: number;
  }) => void;
};

/**
 * イコライザーの状態（Android のみ）。
 * steps: スライダー5本の段（60Hz・230Hz・910Hz・3.6kHz・14kHz の順。1段2dB、±3段）。
 * preset: その曲線と一致するプリセットのID。どれにも一致しなければ 'custom'。
 * custom: 最後にスライダーで作った曲線の段（プリセットやオフを選んでも残る。無ければ null）。
 */
export type EqualizerState = {
  steps: number[];
  preset: string;
  custom: number[] | null;
};
