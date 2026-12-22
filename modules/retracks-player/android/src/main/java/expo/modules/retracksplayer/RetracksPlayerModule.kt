package expo.modules.retracksplayer

import android.Manifest
import android.app.Activity
import android.app.RecoverableSecurityException
import android.content.ComponentName
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import java.io.File
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.MoreExecutors
import expo.modules.interfaces.permissions.Permissions.askForPermissionsWithPermissionsManager
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class TrackInput : Record {
  @Field var id: String = ""
  @Field var uri: String = ""
  @Field var title: String = ""
  @Field var artist: String = ""
  @Field var album: String? = null
  @Field var durationMs: Double = 0.0
  /** 音楽ファイルに埋め込まれたジャケットの URI。通知とロック画面に出す。 */
  @Field var artworkUri: String? = null
}

class SegmentInput : Record {
  @Field var startMs: Double = 0.0
  @Field var lengthMs: Double = 0.0
  /** フェードアウトの長さ */
  @Field var fadeMs: Double = 0.0
  /** フェードインの長さ */
  @Field var fadeInMs: Double = 0.0
}

/**
 * MediaController はそれを生成したスレッド（メインスレッド）からしか操作できない。
 * Expo の Function / AsyncFunction は JS スレッドで動くため、コントローラに触る処理は
 * すべて mainHandler 経由でメインスレッドへ回している。
 *
 * getStatus は JS 側から高頻度で呼ばれるので、毎回スレッドを跨がずに済むよう
 * メインスレッドで更新したスナップショットを返す。
 */
/** 終了理由の数値を読める文字列にする。 */
private fun describeExitReason(reason: Int): String = when (reason) {
  android.app.ApplicationExitInfo.REASON_ANR -> "応答なし(ANR)"
  android.app.ApplicationExitInfo.REASON_CRASH -> "クラッシュ"
  android.app.ApplicationExitInfo.REASON_CRASH_NATIVE -> "ネイティブのクラッシュ"
  android.app.ApplicationExitInfo.REASON_DEPENDENCY_DIED -> "依存プロセスの終了"
  android.app.ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE -> "資源の使いすぎ"
  android.app.ApplicationExitInfo.REASON_EXIT_SELF -> "自分で終了"
  android.app.ApplicationExitInfo.REASON_FREEZER -> "凍結(freezer)"
  android.app.ApplicationExitInfo.REASON_LOW_MEMORY -> "メモリ不足"
  android.app.ApplicationExitInfo.REASON_OTHER -> "その他(システム判断)"
  android.app.ApplicationExitInfo.REASON_PACKAGE_STATE_CHANGE -> "アプリの状態変更"
  android.app.ApplicationExitInfo.REASON_PACKAGE_UPDATED -> "アプリの更新"
  android.app.ApplicationExitInfo.REASON_PERMISSION_CHANGE -> "権限の変更"
  android.app.ApplicationExitInfo.REASON_SIGNALED -> "シグナルで終了"
  android.app.ApplicationExitInfo.REASON_USER_REQUESTED -> "ユーザー操作"
  android.app.ApplicationExitInfo.REASON_USER_STOPPED -> "ユーザーが停止"
  else -> "不明($reason)"
}

@OptIn(UnstableApi::class)
class RetracksPlayerModule : Module() {

  companion object {
    private const val SNAPSHOT_INTERVAL_MS = 200L
    private const val DELETE_REQUEST_CODE = 48291
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private var controller: MediaController? = null
  private var polling = false

  /**
   * MediaStore 削除のシステム確認ダイアログ（createDeleteRequest / Q の
   * RecoverableSecurityException）の結果を受け取るコールバック。
   * 一度に1件しか同時に実行しない前提（JS 側は削除中はボタンを無効化する）。
   */
  private var pendingDeleteResolution: ((Boolean) -> Unit)? = null

  /** 区間設定を変えたときに MediaItem を組み直せるよう、投入した曲を保持しておく。 */
  private var tracks: List<TrackInput> = emptyList()
  private var currentSegment: Segment? = null


  @Volatile
  private var snapshot: Map<String, Any?> = emptySnapshot()

  private fun emptySnapshot(): Map<String, Any?> = mapOf(
    "connected" to false,
    "isPlaying" to false,
    "shouldShowPlayButton" to true,
    "index" to -1,
    "positionMs" to 0.0,
    "durationMs" to 0.0,
    "queueSize" to 0,
    "repeatMode" to 2,
    "ended" to false,
    "fullPlayback" to false
  )

  /**
   * 区間の切り出しは ClippingConfiguration で ExoPlayer 自身に行わせる。
   * ポーリングで終了を検出するより精度が高く、開始位置へのシークも不要になる。
   */
  private fun buildItems(list: List<TrackInput>, seg: Segment?): List<MediaItem> =
    list.map { t ->
      val builder = MediaItem.Builder()
        .setMediaId(t.id)
        .setUri(t.uri)
        .setMediaMetadata(
          MediaMetadata.Builder()
            .setTitle(t.title)
            .setArtist(t.artist)
            .setAlbumTitle(t.album)
            // 通知・ロック画面・ウィジェットのジャケットはこれを見る。
            // 入れ忘れると、JS がキューを積み直した時点で絵が消える
            .apply { t.artworkUri?.let { setArtworkUri(Uri.parse(it)) } }
            .build()
        )
      val durationMs = t.durationMs.toLong()
      if (seg != null && durationMs > 0) {
        val r = SegmentController.resolve(durationMs, seg)
        if (r.length > 0) {
          builder.setClippingConfiguration(
            MediaItem.ClippingConfiguration.Builder()
              .setStartPositionMs(r.start)
              .setEndPositionMs(r.end)
              .build()
          )
        }
      }
      builder.build()
    }

  /**
   * 区間設定の変更を「次の曲から」反映する。
   *
   * 区間は MediaItem に焼き込まれているため作り直しが必要だが、再生中の曲を
   * 差し替えるとその曲が区間の先頭から鳴り直してしまう。設定を1つ変えるたびに
   * 曲が鳴り直すのは体験として悪いので、現在の曲は触らず以降だけ差し替える。
   */
  /**
   * 区間を組み直すための曲一覧。
   *
   * setQueue が呼ばれていなくても、サービスが控えからキューを復元していることが
   * ある（ウィジェットから再生を始めた場合や、アプリだけ落ちて再生が続いた場合）。
   * そのとき JS 側の一覧は空なので、控えから読み直す。これを怠ると、RUSH を
   * 切っても MediaItem に焼き込まれた区間が残り、次の曲も短いまま鳴る。
   */
  private fun tracksForSegment(): List<TrackInput> {
    if (tracks.isNotEmpty()) return tracks
    val context = appContext.reactContext ?: return emptyList()
    tracks = QueueStore.loadTracks(context).map { stored ->
      TrackInput().apply {
        id = stored.id
        uri = stored.uri
        title = stored.title
        artist = stored.artist
        album = stored.album
        durationMs = stored.durationMs.toDouble()
        artworkUri = stored.artworkUri
      }
    }
    return tracks
  }

  /**
   * 区間の設定をキュー全体へ反映する。いま鳴っている曲だけは触らない
   * （組み直すと頭から鳴り直すため。要件どおり「次の曲から」）。
   *
   * 後ろ側を先に処理する。前側を先に消すと現在位置がずれて、後ろ側の添字が
   * 合わなくなる。
   *
   * replaceMediaItems は使えない。曲が同じなら Media3 はメディアソースを
   * 作り直さず MediaItem の参照だけ差し替える。区間なしのソースは差分判定で
   * 区間設定を見ないため、区間を「付ける」変更が黙って捨てられる
   * （docs/requirements.md 7.4.1）。入れ替えてソースごと作り直させる。
   */
  private fun applySegmentToQueue() {
    val c = controller ?: return
    val list = tracksForSegment()
    if (list.isEmpty()) return

    val count = minOf(list.size, c.mediaItemCount)
    val current = c.currentMediaItemIndex
    if (current < 0 || current >= count) return

    if (current + 1 < count) {
      c.removeMediaItems(current + 1, count)
      c.addMediaItems(current + 1, buildItems(list.subList(current + 1, count), currentSegment))
    }
    if (current > 0) {
      c.removeMediaItems(0, current)
      c.addMediaItems(0, buildItems(list.subList(0, current), currentSegment))
    }

    PlaybackService.instance?.let { service ->
      service.dropFullPlaybackUnlessCurrent()
      // 「通しで再生」中の曲は組み直さない（鳴っている曲）が、離れたときに戻す控えは、
      // 新しい設定で作り直す。古い区間のままだと、OFF にしたのに区間で切れる曲が戻ってくる
      service.fullPlaybackIndexOrNull()?.let { index ->
        if (index < count) {
          service.replaceFullPlaybackStash(buildItems(listOf(list[index]), currentSegment)[0])
        }
      }
    }
  }

  /** メインスレッドで実行する。既にメインスレッドならそのまま走らせる。 */
  private fun onMain(block: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) block() else mainHandler.post(block)
  }

  /** JS へ返すイコライザーの状態（steps・preset・custom）。custom は、最後に作った自分の曲線（無ければ null）。 */
  private fun equalizerState(preset: EqualizerPresets.Preset): Map<String, Any?> = mapOf(
    "steps" to EqualizerPresets.steps(preset),
    "preset" to preset.id,
    "custom" to appContext.reactContext?.let { EqualizerStore.loadCustom(it) }
  )

  /** 曲線を保存し、サービスが動いていれば今すぐ効かせて、保存した状態を返す。 */
  private fun saveAndApplyEqualizer(preset: EqualizerPresets.Preset): Map<String, Any?> {
    appContext.reactContext?.let { EqualizerStore.save(it, preset) }
    onMain { PlaybackService.instance?.equalizer?.apply(preset) }
    return equalizerState(preset)
  }

  /**
   * MediaStore の行ID（Track.id）から content:// URI を組み立てる。
   *
   * JS から URI 文字列は受け取らず、ID だけを渡す契約にして、URI の形式を
   * ネイティブ側に閉じ込めている。Track.uri をそのまま渡す設計にしなかったのは、
   * expo-music-library が Android 9 (API 28) 以前で file:// URI を返す
   * （AssetUtils.kt、DATA 列から Uri.fromFile() で組み立て）ためで、それを
   * ContentResolver.delete() に渡すと失敗するから。削除自体は API 29 以降のみ
   * 対応（→ deleteTracksAsync）なので現状その差は表に出ないが、この契約を
   * 変えて URI を渡す形に戻さないこと。
   */
  private fun contentUriFor(id: String): Uri =
    android.content.ContentUris.withAppendedId(
      android.provider.MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
      id.toLong()
    )

  /**
   * MediaStore 削除の確認ダイアログ（IntentSender）を起動し、結果を
   * OnActivityResult（definition() 内）経由で onResult へ渡す。
   *
   * startIntentSenderForResult 自体が例外を投げることがある（ダイアログを
   * 表示できない等）。ここで必ず拾って reject することで、呼び出し元（特に
   * deleteOneByOneWithConsent の catch 節の中）から例外が漏れて
   * メインスレッドで未捕捉のままアプリごと落ちるのを防ぐ。
   */
  private fun launchDeleteConfirmation(
    intentSender: android.content.IntentSender,
    promise: Promise,
    onResult: (Boolean) -> Unit
  ) {
    val activity = appContext.currentActivity
    if (activity == null) {
      promise.reject(CodedException("Activity is not available"))
      return
    }
    try {
      pendingDeleteResolution = onResult
      activity.startIntentSenderForResult(intentSender, DELETE_REQUEST_CODE, null, 0, 0, 0)
    } catch (e: Exception) {
      pendingDeleteResolution = null
      promise.reject(CodedException("Failed to show delete confirmation", e))
    }
  }

  /**
   * Android 10 (Q) 専用。delete() を1件ずつ試す。RecoverableSecurityException が
   * 出たらその確認ダイアログを起こし、承認後に同じ URI へ delete() をリトライする
   * （Q の承認は「次の delete() を1回だけ許可する」という事前許可であり、承認＝
   * 削除完了ではない点が Android 11+ の createDeleteRequest と異なる）。
   *
   * ユーザーが確認ダイアログを1件でも拒否したら、そこで打ち切る（残りの確認
   * ダイアログは出さない）。「この1件はやめる」ではなく「この操作全体をやめる」
   * という意思表示として扱う。これを継続扱いにすると、拒否するたびに次の曲の
   * ダイアログが出てしまい、50曲のアルバムなら最大50回拒否しないと終われない
   * （2026-10、レビュー指摘）。
   *
   * 拒否ではない genuine な失敗（delete() 自体の例外）は1件ごとに諦めて残りを
   * 続ける。ただし全件がこの失敗だった場合（deletedCount が 0 かつ1件以上の
   * 失敗があった場合）は reject する。0 を黙って返すと、ユーザーが拒否した
   * ときと見分けがつかず、ボタンを押しても何も起きないように見える
   * （2026-10、レビュー指摘）。
   *
   * deletedCount は実際に削除できた件数。全曲拒否なら 0 を resolve する
   * （エラーではない）。呼び出し元はこれを見て、1件でも消えていれば選択解除・
   * 再走査する。
   */
  private fun deleteOneByOneWithConsent(
    context: Context,
    uris: List<Uri>,
    index: Int,
    deletedCount: Int,
    hadError: Boolean,
    promise: Promise
  ) {
    if (index >= uris.size) {
      if (deletedCount == 0 && hadError) {
        promise.reject(CodedException("Failed to delete any track"))
      } else {
        promise.resolve(deletedCount)
      }
      return
    }
    try {
      context.contentResolver.delete(uris[index], null, null)
      deleteOneByOneWithConsent(context, uris, index + 1, deletedCount + 1, hadError, promise)
    } catch (e: RecoverableSecurityException) {
      launchDeleteConfirmation(e.userAction.actionIntent.intentSender, promise) { approved ->
        if (!approved) {
          promise.resolve(deletedCount)
          return@launchDeleteConfirmation
        }
        onMain {
          try {
            context.contentResolver.delete(uris[index], null, null)
            deleteOneByOneWithConsent(context, uris, index + 1, deletedCount + 1, hadError, promise)
          } catch (e: Exception) {
            deleteOneByOneWithConsent(context, uris, index + 1, deletedCount, true, promise)
          }
        }
      }
    } catch (e: Exception) {
      deleteOneByOneWithConsent(context, uris, index + 1, deletedCount, true, promise)
    }
  }

  private fun isControllerConnected(): Boolean {
    val c = controller
    return c != null && c.isConnected
  }

  /**
   * 接続が終わるまで controller は既定値を返す（リピートは OFF 扱いになり、
   * 起動直後の数秒だけ設定が消えたように見える）。サービスは同じプロセスに
   * いるので、その間はプレイヤーを直接読み書きする。どちらも Player なので
   * 扱いは同じ（→ setRepeatMode() でも同じ判定を使う。読み出しと書き込みの
   * 対象がずれると、見えている値と実際に再生へ反映される値が食い違う）。
   */
  private fun activePlayer(): Player? =
    if (isControllerConnected()) controller else PlaybackService.instance?.playerOrNull()

  /**
   * isPlaying は「実際にいま音が進んでいるか」で、曲の切り替わり等で一瞬
   * STATE_BUFFERING を経由する間は再生継続中でも false になる（2026-10）。
   * 再生/一時停止アイコンや toggle() の判定にそのまま使うと、バッファリング
   * のたびに一瞬「一時停止中」に見えてしまう。UI 表示用にはこちらを使うこと
   * （Media3 公式の Util.shouldShowPlayButton() と同じ考え方）。
   */
  private fun shouldShowPlayButton(p: Player): Boolean {
    val suppressed = p.playbackSuppressionReason != Player.PLAYBACK_SUPPRESSION_REASON_NONE
    return p.playbackState == Player.STATE_IDLE ||
      p.playbackState == Player.STATE_ENDED ||
      !p.playWhenReady ||
      suppressed
  }

  /**
   * snapshot を現在値で更新する。メインスレッドから呼ぶこと。
   *
   * getStatus() はこの snapshot をそのまま返すだけで、呼ばれた時点で
   * プレイヤーを読みに行かない。ポーリング（SNAPSHOT_INTERVAL_MS＝200ms
   * 間隔）だけに更新を任せると、onMediaItemTransition 等のイベント直後に
   * getStatus() を呼んでも最大200ms古い値（前の曲の index など）を
   * 返すことがある（2026-09-11）。値が実際に変わった直後は、ポーリングを
   * 待たずここを直接呼んで snapshot を最新化すること。
   */
  private fun refreshSnapshot() {
    val p = activePlayer()

    snapshot = if (p == null) {
      emptySnapshot()
    } else {
      mapOf(
        "connected" to true,
        "isPlaying" to p.isPlaying,
        "shouldShowPlayButton" to shouldShowPlayButton(p),
        "index" to p.currentMediaItemIndex,
        "positionMs" to p.currentPosition.toDouble(),
        "durationMs" to (p.duration.takeIf { it > 0 }?.toDouble() ?: 0.0),
        "queueSize" to p.mediaItemCount,
        "repeatMode" to p.repeatMode,
        // リピートOFFで最後の曲まで鳴り終えている（STATE_ENDED）。JS が動いていない間に鳴り終えたとき、
        // 起動時の復元がこれを見て、onQueueEnd と同じ巻き戻しをする（→ src/playback.tsx）
        "ended" to (p.playbackState == Player.STATE_ENDED && p.mediaItemCount > 0),
        // これはコントローラではなくサービスしか知らない
        "fullPlayback" to (PlaybackService.instance?.isFullPlayback() ?: false)
      )
    }
  }

  private val snapshotRunnable = object : Runnable {
    override fun run() {
      refreshSnapshot()
      if (polling) mainHandler.postDelayed(this, SNAPSHOT_INTERVAL_MS)
    }
  }

  private val playerListener = object : Player.Listener {
    override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
      // イベントを送る前に snapshot を最新化する（refreshSnapshot() の
      // コメント参照）。これが無いと、JS 側が onTrackChange を受けて
      // getStatus() を呼んでも前の曲の index を拾うことがある。
      refreshSnapshot()
      sendEvent(
        "onTrackChange",
        mapOf(
          "index" to (controller?.currentMediaItemIndex ?: -1),
          "id" to (mediaItem?.mediaId ?: "")
        )
      )
    }

    override fun onEvents(player: Player, events: Player.Events) {
      // isPlaying・playbackState・playWhenReady・playbackSuppressionReason の
      // 4つはどれか1つでも変わると shouldShowPlayButton が変わり得る
      // （例：バッファリング中に一時停止すると playWhenReady だけが変わり、
      // isPlaying も playbackState も変化しない）。onIsPlayingChanged /
      // onPlaybackStateChanged の2つだけでは拾いきれないので、まとめて
      // 1回で判定できる onEvents を使う（2026-10、クロスレビューで指摘）。
      // 他のリスナーと同様、イベントを送る前に snapshot を最新化する
      // （refreshSnapshot() のコメント参照）。
      if (
        events.containsAny(
          Player.EVENT_IS_PLAYING_CHANGED,
          Player.EVENT_PLAYBACK_STATE_CHANGED,
          Player.EVENT_PLAY_WHEN_READY_CHANGED,
          Player.EVENT_PLAYBACK_SUPPRESSION_REASON_CHANGED
        )
      ) {
        refreshSnapshot()
        sendEvent(
          "onPlaybackStateChange",
          mapOf(
            "isPlaying" to player.isPlaying,
            "shouldShowPlayButton" to snapshot["shouldShowPlayButton"]
          )
        )
      }

      // リピートOFFでキューの最後の曲まで鳴り終えた（STATE_ENDED）。JS はこれを受けて、保存している
      // 続きの位置を先頭へ戻す（→ src/playback.tsx の onQueueEnd）。曲が1つも無いキューも
      // ENDED になるので、空でないときだけ送る。リピートONの1巡の切れ目は ENDED にならない
      if (
        events.contains(Player.EVENT_PLAYBACK_STATE_CHANGED) &&
        player.playbackState == Player.STATE_ENDED &&
        player.mediaItemCount > 0
      ) {
        sendEvent(
          "onQueueEnd",
          mapOf(
            "index" to player.currentMediaItemIndex,
            // 最後の曲のID。JS は、いま持っているキューの最後の曲と合うときだけ処理する
            // （イベントが届く前にキューが入れ替わっていたら、新しいキューを止めない）
            "id" to (player.currentMediaItem?.mediaId ?: "")
          )
        )
      }
    }

    override fun onRepeatModeChanged(repeatMode: Int) {
      // controller（接続後）が監視しているのは MediaSession 側のプレイヤー
      // そのものなので、ウィジェット側の直接書き込み（RetracksWidgetProvider）
      // のような、controller のコマンド経由ではない変更も自動で転送されてくる
      // （曲の自然な終端での自動送りが onMediaItemTransition を拾えるのと
      // 同じ仕組み）。拾えないのは controller 接続前（起動直後の数秒）だけで、
      // そちらは setRepeatMode() 側で直接 sendEvent している。
      refreshSnapshot()
      sendEvent("onRepeatModeChange", mapOf("repeatMode" to repeatMode))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("RetracksPlayer")

    Events("onTrackChange", "onPlaybackStateChange", "onSegmentCut", "onRepeatModeChange", "onQueueEnd")

    /**
     * 通知の権限をリクエストする（Android 13 以降のみ実在する権限）。
     *
     * これが無いとフォアグラウンドサービス自体は動いても通知だけが黙って
     * 握りつぶされ、再生中でも通知にもロック画面にも何も出ない
     * （2026-09-09 に実機で発覚）。13 未満では権限自体が存在しないので
     * 常に許可扱いにする。
     */
    AsyncFunction("requestNotificationPermissionAsync") { promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        promise.resolve(mapOf("status" to "granted", "granted" to true))
        return@AsyncFunction
      }
      askForPermissionsWithPermissionsManager(
        appContext.permissions,
        promise,
        Manifest.permission.POST_NOTIFICATIONS
      )
    }

    /** サービスに接続する。他の API を呼ぶ前に一度だけ実行すること。 */
    AsyncFunction("prepareAsync") { promise: Promise ->
      if (controller != null) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val context = appContext.reactContext
        ?: throw CodedException("React context is not available")

      onMain {
        try {
          val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
          val future = MediaController.Builder(context, token).buildAsync()
          future.addListener({
            try {
              val c = future.get()
              c.addListener(playerListener)
              controller = c

              // アプリのプロセスだけ作り直された場合、サービスは生きたままで
              // 区間設定を保持している。それを引き継がないと「設定が変わった」と
              // 誤判定してキューを組み直し、再生中の曲が先頭に戻ってしまう。
              currentSegment = PlaybackService.instance?.segmentController?.segment

              // 区間の切り出しを JS 側へ通知する（計測用）
              PlaybackService.instance?.segmentController?.onCut = { expectedMs, elapsedMs ->
                sendEvent(
                  "onSegmentCut",
                  mapOf(
                    "expectedMs" to expectedMs.toDouble(),
                    "elapsedMs" to elapsedMs.toDouble(),
                    "driftMs" to (elapsedMs - expectedMs).toDouble()
                  )
                )
              }

              if (!polling) {
                polling = true
                mainHandler.post(snapshotRunnable)
              }
              promise.resolve(true)
            } catch (e: Exception) {
              promise.reject(CodedException("Failed to connect to PlaybackService", e))
            }
          }, MoreExecutors.directExecutor())
        } catch (e: Exception) {
          promise.reject(CodedException("Failed to build MediaController", e))
        }
      }
    }

    /** キューを差し替える。tracks は JS 側で並べ替え済み（シャッフル順列）であること。 */
    AsyncFunction("setQueue") { list: List<TrackInput>, startIndex: Int, queueKey: String, promise: Promise ->
      onMain {
        val c = controller
        if (c == null) {
          promise.reject(CodedException("Player is not prepared"))
          return@onMain
        }
        tracks = list
        // ウィジェットから復元できるよう、ネイティブ側にも控えておく
        appContext.reactContext?.let { QueueStore.saveTracks(it, list, queueKey) }
        val items = buildItems(list, currentSegment)
        // 「通しで再生」の控えは、キューを替えたら無効。残すと、前のキューの曲を新しいキューへ書き戻す
        PlaybackService.instance?.clearFullPlayback()
        c.setMediaItems(items, startIndex.coerceIn(0, maxOf(0, items.size - 1)), 0L)
        c.prepare()
        promise.resolve(items.size)
      }
    }

    /**
     * ネイティブ側に控えてあるキュー。
     *
     * サービスだけが生きている状態から JS が起動したときに、いま鳴っている
     * キューそのものを画面へ復元するために使う。曲の情報も一緒に返すので、
     * ライブラリの走査結果と突き合わせなくても表示できる。
     */
    AsyncFunction("getSavedQueue") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(mapOf("key" to "", "tracks" to emptyList<Any>()))
        return@AsyncFunction
      }
      promise.resolve(
        mapOf(
          "key" to QueueStore.loadKey(context),
          "tracks" to QueueStore.loadTracks(context).map {
            mapOf(
              "id" to it.id,
              "uri" to it.uri,
              "title" to it.title,
              "artist" to it.artist,
              "album" to it.album,
              "durationMs" to it.durationMs.toDouble(),
              "artworkUri" to it.artworkUri
            )
          }
        )
      )
    }

    /** RUSH の区間設定。null を渡すと RUSH OFF（フル再生）。 */
    Function("setSegment") { segment: SegmentInput? ->
      onMain {
        val next = segment?.let {
          Segment(
            startMs = it.startMs.toLong(),
            lengthMs = it.lengthMs.toLong(),
            fadeMs = it.fadeMs.toLong(),
            fadeInMs = it.fadeInMs.toLong()
          )
        }

        // 値が同じなら何もしない。組み直しは再生中の曲を先頭から鳴らし直すため、
        // 設定が実際に変わったときだけ行う。
        if (next == currentSegment) return@onMain

        currentSegment = next
        // フェードの長さは今の曲にも即座に効かせてよい（区間の境界は変わらない）
        PlaybackService.instance?.segmentController?.segment = next
        applySegmentToQueue()
        PlaybackService.instance?.saveState()
        // 「この曲を最初から」の見た目が RUSH の入切で変わるため
        appContext.reactContext?.let { RetracksWidgetProvider.updateAll(it) }
      }
    }

    /**
     * リピート。0=OFF, 1=1曲, 2=全曲（Player.REPEAT_MODE_* と同じ）。
     *
     * controller ではなく activePlayer() に書き込む（2026-10）。接続前
     * （起動直後の数秒）に controller へ書いても無言の no-op になり、設定が
     * そのまま失われていた。サービス側のプレイヤーに直接書けば、接続前でも
     * 設定自体は反映される。
     *
     * この書き込みが controller 接続後なら、playerListener の
     * onRepeatModeChanged が自動で呼ばれて onRepeatModeChange イベントを送る
     * （→ そちらのコメント参照）。接続前はそのリスナーがまだ登録されていない
     * ので、ここで直接 sendEvent する（接続後にこの分岐を通ることはないので
     * 二重送信にはならない）。
     *
     * refreshSnapshot() は cycleRepeat() 冒頭の getStatus() 読み取り
     * （連打対策）のために必要（2026-09-11）。ここで最新化しないと、200ms
     * 以内の連打で2回目が古い repeatMode から次の値を計算し、同じ値に
     * 戻ってしまう。
     */
    Function("setRepeatMode") { mode: Int ->
      onMain {
        val coerced = mode.coerceIn(0, 2)
        val wasConnected = isControllerConnected()
        activePlayer()?.repeatMode = coerced
        refreshSnapshot()
        if (!wasConnected) {
          sendEvent("onRepeatModeChange", mapOf("repeatMode" to coerced))
        }
        // ウィジェットから起こしたときに同じ設定で始まるよう控える
        PlaybackService.instance?.saveState()
      }
    }

    /**
     * イコライザーの設定（Android のみ）。
     *
     * **設定の正本はネイティブ側**（`EqualizerStore`）。サービスは起動時に自分で読むので、
     * JS が起きていない（ウィジェットから起こした）ときも効く。JS は選んだ値を渡すだけで、
     * 自分では保存しない。
     *
     * steps: スライダー5本の段（1段2dB、±3段。60Hz・230Hz・910Hz・3.6kHz・14kHzの順）。
     * preset: その曲線と一致するプリセットのID。どれにも一致しなければ `custom`。
     * custom: 最後にスライダーで作った曲線の段（プリセットやオフを選んでも残る。無ければ null）。
     * available: この端末に標準のEqualizerがあるか。
     */
    Function("getEqualizer") {
      val context = appContext.reactContext
      val preset = context?.let { EqualizerStore.load(it) } ?: EqualizerPresets.FLAT
      equalizerState(preset) + ("available" to EqualizerController.isAvailable())
    }

    /**
     * プリセットの曲線を保存し、サービスが動いていれば今すぐ効かせる（次の曲を待たない）。
     * 知らないIDはフラット（無効）になる。戻り値は、実際に保存した状態（steps・preset）。
     */
    Function("setEqualizerPreset") { id: String ->
      saveAndApplyEqualizer(EqualizerPresets.find(id))
    }

    /**
     * スライダー5本の段を保存し、今すぐ効かせる。範囲の外は±3段に丸め、本数が違えばフラットにする。
     * 戻り値は、実際に保存した状態（steps・preset）。
     */
    Function("setEqualizerSteps") { steps: List<Int> ->
      saveAndApplyEqualizer(EqualizerPresets.fromSteps(steps))
    }

    /**
     * アプリのプロセスが前回どう終わったかの履歴。
     *
     * 再生が勝手に止まる、ウィジェットの表示が消える、といった症状は
     * プロセスが落ちていることが多い。Android が理由を記録しているので、
     * 端末を繋がなくても確認できるようにしておく。
     */
    AsyncFunction("getExitReasons") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject(CodedException("React context is not available"))
        return@AsyncFunction
      }
      if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.R) {
        promise.resolve(emptyList<Map<String, Any?>>())
        return@AsyncFunction
      }
      try {
        val manager = context.getSystemService(android.app.ActivityManager::class.java)
        val records = manager.getHistoricalProcessExitReasons(context.packageName, 0, 10)
        promise.resolve(
          records.map { record ->
            mapOf(
              "timestamp" to record.timestamp.toDouble(),
              "reason" to describeExitReason(record.reason),
              "description" to (record.description ?: ""),
              "importance" to record.importance
            )
          }
        )
      } catch (e: Exception) {
        promise.reject(CodedException("Failed to read exit reasons", e))
      }
    }

    /**
     * 端末から曲を削除する。ids は Track.id（MediaStore の行ID）。複数可。
     * アルバム・アーティストを削除するときは、その収録曲全部のIDを一度に渡す。
     * URI は JS から受け取らず、ここで id から content:// を組み立てる
     * （→ contentUriFor() のコメント）。
     *
     * Android 11 (R / API 30) 以降は MediaStore.createDeleteRequest() で、
     * 複数曲まとめて1回のシステム確認ダイアログにできる（承認/拒否のみで
     * 部分承認は無い）。承認されると削除自体もシステムが行うため、ここで
     * delete() を呼び直す必要はない。
     *
     * Android 10 (Q / API 29) には createDeleteRequest が無く、自分が作成
     * していないファイルへの delete() は RecoverableSecurityException を
     * 投げる。この例外は1件ずつしか扱えない（OS側にまとめて確認する手段が
     * 無い）ため、複数曲を渡すと曲数分の確認ダイアログが出ることがある
     * （スコープドストレージの制約そのものであり、実装の簡略化ではない）。
     *
     * Android 9 (API 28) 以前は非対応で、呼ばれたら reject する（JS 側は
     * この範囲では削除ボタン自体を出さない。→ src/useDeleteTracks.ts の
     * CAN_DELETE_TRACKS）。この範囲の delete() には WRITE_EXTERNAL_STORAGE の
     * 実行時許可が要るが、expo-music-library が要求するのは
     * READ_EXTERNAL_STORAGE だけで、target 26 以上は同一グループの権限が
     * 暗黙には付与されない（Android 8.0 の変更）ため、許可が取れず常に
     * SecurityException になる可能性が高い。実機を持たず検証できない権限要求
     * コードを足すより、非対応と割り切った（2026-10）。
     *
     * 戻り値は実際に削除できた件数。
     * - ユーザーが確認ダイアログを拒否した場合は、その時点までに削除できた件数
     *   （0 を含む。エラーではない）。Android 11+ は承認/拒否の2択で全件か0件、
     *   Android 10 は1件拒否した時点で打ち切る
     * - 次の場合は reject する。削除フロー自体が成立しなかった（Activity が
     *   取得できない、確認ダイアログを表示できない、id が不正、API 28 以下）、
     *   または Android 10 で全件が delete() の例外で失敗した
     */
    AsyncFunction("deleteTracksAsync") { ids: List<String>, promise: Promise ->
      onMain {
        val context = appContext.reactContext
        if (context == null) {
          promise.reject(CodedException("React context is not available"))
          return@onMain
        }
        val uris = try {
          ids.map(::contentUriFor)
        } catch (e: Exception) {
          promise.reject(CodedException("Invalid track id", e))
          return@onMain
        }
        when {
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> {
            try {
              val pendingIntent = MediaStore.createDeleteRequest(context.contentResolver, uris)
              launchDeleteConfirmation(pendingIntent.intentSender, promise) { approved ->
                promise.resolve(if (approved) uris.size else 0)
              }
            } catch (e: Exception) {
              promise.reject(CodedException("Failed to create delete request", e))
            }
          }
          Build.VERSION.SDK_INT == Build.VERSION_CODES.Q ->
            deleteOneByOneWithConsent(context, uris, 0, 0, false, promise)
          else ->
            promise.reject(CodedException("Deleting tracks requires Android 10 or later"))
        }
      }
    }

    /**
     * アルバムごとのリリース年。
     *
     * expo-music-library は MediaStore の YEAR 系カラムを一切公開していないため、
     * ここで直接問い合わせる。音楽ファイルに埋め込まれた年をAndroidが取り込んだもの。
     */
    AsyncFunction("getAlbumYears") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject(CodedException("React context is not available"))
        return@AsyncFunction
      }
      try {
        val result = mutableMapOf<String, Int>()
        val projection = arrayOf(
          android.provider.MediaStore.Audio.Albums._ID,
          android.provider.MediaStore.Audio.Albums.FIRST_YEAR,
          android.provider.MediaStore.Audio.Albums.LAST_YEAR
        )
        context.contentResolver.query(
          android.provider.MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI,
          projection,
          null,
          null,
          null
        )?.use { cursor ->
          val idIndex = cursor.getColumnIndexOrThrow(android.provider.MediaStore.Audio.Albums._ID)
          val firstIndex = cursor.getColumnIndex(android.provider.MediaStore.Audio.Albums.FIRST_YEAR)
          val lastIndex = cursor.getColumnIndex(android.provider.MediaStore.Audio.Albums.LAST_YEAR)
          while (cursor.moveToNext()) {
            val id = cursor.getLong(idIndex).toString()
            val first = if (firstIndex >= 0) cursor.getInt(firstIndex) else 0
            val last = if (lastIndex >= 0) cursor.getInt(lastIndex) else 0
            // 収録年が幅を持つ場合は新しい方を採る
            val year = maxOf(first, last)
            if (year > 0) result[id] = year
          }
        }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject(CodedException("Failed to read album years", e))
      }
    }

    /**
     * 曲ごとの「音楽かどうか」とフォルダを、MediaStore への1回の問い合わせでまとめて返す。
     *
     * expo-music-library は IS_MUSIC を一切見ておらず（着信音・通知音・アラーム・
     * オーディオブックなどが曲一覧に混ざる）、フォルダも曲1件ごとには公開していない。
     * どちらも同じ MediaStore.Audio.Media を1行ずつなめれば取れる値なので、
     * getAlbumYears() と同様に自前で問い合わせる。
     *
     * 3つのうち nonMusicTrackIds と folderNames は「小さい方から辿れる」形にして
     * いる（曲数ぶんではなく、非音楽の曲数・フォルダ数ぶんで済む）。
     * folderIdByTrackId だけは曲1件ごとに直接引く必要がある（JS 側の toTrack()
     * で曲ごとにフォルダを当てはめるため）ので曲数ぶんのサイズになる。
     * - nonMusicTrackIds: IS_MUSIC が明示的に 0 の曲IDだけの配列。NULL（値が無い）は
     *   音楽として扱う＝ここに含めない。安全側に倒すため（除外リストに漏れなく
     *   入れるより、除外し過ぎない方を優先）。
     * - folderIdByTrackId: 曲ID→フォルダIDの対応表（曲数ぶん）。
     * - folderNames: フォルダID→表示名の対応表（フォルダ数ぶん）。
     *
     * フォルダIDは Android 10 (Q) 以降は BUCKET_ID、それより前は親ディレクトリの
     * 絶対パスをそのまま使う。expo-music-library 自身は後者をハッシュ化しているが、
     * ここで作るIDは完全にこのアプリの内部識別子（他所のIDと一致させる必要が無い）
     * なので、ハッシュ化はせず素のパスを使う方が衝突の心配も無く単純。
     */
    AsyncFunction("getTrackFolders") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject(CodedException("React context is not available"))
        return@AsyncFunction
      }
      try {
        val supportsBuckets = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
        val projection = buildList {
          add(android.provider.MediaStore.Audio.Media._ID)
          add(android.provider.MediaStore.Audio.Media.IS_MUSIC)
          if (supportsBuckets) {
            add(android.provider.MediaStore.Audio.Media.BUCKET_ID)
            add(android.provider.MediaStore.Audio.Media.BUCKET_DISPLAY_NAME)
          } else {
            add(android.provider.MediaStore.Audio.Media.DATA)
          }
        }.toTypedArray()

        val nonMusicTrackIds = mutableListOf<String>()
        val folderIdByTrackId = mutableMapOf<String, String>()
        val folderNames = mutableMapOf<String, String>()

        context.contentResolver.query(
          android.provider.MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
          projection,
          null,
          null,
          null
        )?.use { cursor ->
          val idIndex = cursor.getColumnIndexOrThrow(android.provider.MediaStore.Audio.Media._ID)
          val isMusicIndex = cursor.getColumnIndex(android.provider.MediaStore.Audio.Media.IS_MUSIC)
          val bucketIdIndex = if (supportsBuckets) {
            cursor.getColumnIndex(android.provider.MediaStore.Audio.Media.BUCKET_ID)
          } else {
            -1
          }
          val bucketNameIndex = if (supportsBuckets) {
            cursor.getColumnIndex(android.provider.MediaStore.Audio.Media.BUCKET_DISPLAY_NAME)
          } else {
            -1
          }
          val dataIndex = if (!supportsBuckets) {
            cursor.getColumnIndex(android.provider.MediaStore.Audio.Media.DATA)
          } else {
            -1
          }

          while (cursor.moveToNext()) {
            val trackId = cursor.getLong(idIndex).toString()

            // NULL は音楽として扱う（除外リストに入れない）。明示的に0の行だけ拾う。
            if (isMusicIndex >= 0 && !cursor.isNull(isMusicIndex) && cursor.getInt(isMusicIndex) == 0) {
              nonMusicTrackIds.add(trackId)
            }

            val folderId: String?
            val folderName: String?
            if (supportsBuckets) {
              folderId = if (bucketIdIndex >= 0 && !cursor.isNull(bucketIdIndex)) {
                cursor.getString(bucketIdIndex)
              } else {
                null
              }
              folderName = if (bucketNameIndex >= 0 && !cursor.isNull(bucketNameIndex)) {
                cursor.getString(bucketNameIndex)
              } else {
                folderId
              }
            } else {
              val data = if (dataIndex >= 0 && !cursor.isNull(dataIndex)) cursor.getString(dataIndex) else null
              val parent = data?.let(::File)?.parentFile?.absolutePath
              folderId = parent
              folderName = parent?.let { File(it).name.takeIf(String::isNotBlank) ?: it }
            }

            if (folderId != null) {
              folderIdByTrackId[trackId] = folderId
              if (folderName != null) folderNames[folderId] = folderName
            }
          }
        }

        promise.resolve(
          mapOf(
            "nonMusicTrackIds" to nonMusicTrackIds,
            "folderIdByTrackId" to folderIdByTrackId,
            "folderNames" to folderNames
          )
        )
      } catch (e: Exception) {
        promise.reject(CodedException("Failed to read track folders", e))
      }
    }

    /** いまの曲を最初から通しで再生する。実処理はサービス側にある。 */
    Function("playCurrentFromStart") {
      onMain { PlaybackService.instance?.playCurrentFromStart() }
    }

    Function("play") { onMain { controller?.play() } }
    Function("pause") { onMain { controller?.pause() } }
    /**
     * 再生/一時停止の切り替えをネイティブ側で判定する。JS 側で
     * status.isPlaying を見て play()/pause() を出し分けていたときは、
     * バッファリング中の一瞬だけ isPlaying が false になるのに引きずられて
     * 判定を誤ったり、JS に最新状態が届く前の連打で同じ命令が重複したり
     * する可能性があった（2026-10）。ここで現在の Player の状態を読んで
     * 原子的に決めることでその種の競合を避ける。
     *
     * controller（activePlayer() ではなく）を使っているのは play()/pause()
     * と揃えるため。接続前（起動直後の数秒）は play()/pause() と同じく
     * 何も起きない。setRepeatMode() は活動が消えないよう activePlayer() に
     * 書いているが、play/pause/toggle はそこまでする理由が無い（起動直後に
     * タップしても、曲自体がまだ用意できていないことが多い）ので揃えて
     * いない（2026-10、クロスレビューで指摘）。
     *
     * ENDED（リピート OFF でキューを再生し終わった状態）で shouldShowPlayButton
     * が true になったときも、ここでは単に play() を呼ぶだけで
     * seekToDefaultPosition() 等はしない。これは従来の play() 単体でも
     * 同じ挙動だったため、今回の変更による劣化ではない。
     */
    Function("toggle") {
      onMain {
        val p = controller ?: return@onMain
        if (shouldShowPlayButton(p)) p.play() else p.pause()
      }
    }
    Function("next") { onMain { controller?.seekToNextMediaItem() } }
    Function("previous") { onMain { controller?.seekToPreviousMediaItem() } }
    Function("skipTo") { index: Int -> onMain { controller?.seekTo(index, 0L) } }

    /**
     * 再生キューから1曲だけ外す。曲は端末から削除しない。
     *
     * 戻り値は、外したあとの「いま鳴っている曲」の添字。外さなかったときは -1。
     * 外さないのは、鳴っている曲（外すと音が切れる）、最後の1曲、添字が範囲外、添字の曲が
     * [trackId] と違う（JS の画面とずれている）、曲の一覧とキューの長さが合わないとき。
     *
     * 鳴っている曲以外を外すだけなので、再生は途切れない。鳴っている曲より前を外すと、
     * Media3 が現在位置の添字を詰める（曲の切り替えのイベントは出ない。JS 側で添字を詰める）。
     * 区間の組み直し（[applySegmentToQueue]）が曲の一覧と添字で対応を取るので、
     * [tracks] も同じ添字を外して揃える。
     */
    AsyncFunction("removeFromQueue") { index: Int, trackId: String, promise: Promise ->
      onMain {
        val c = controller
        if (c == null) {
          promise.resolve(-1)
          return@onMain
        }
        val count = c.mediaItemCount
        val current = c.currentMediaItemIndex
        if (count <= 1 || index < 0 || index >= count || index == current ||
          c.getMediaItemAt(index).mediaId != trackId
        ) {
          promise.resolve(-1)
          return@onMain
        }
        val list = tracksForSegment().toMutableList()
        if (list.size != count || list[index].id != trackId) {
          promise.resolve(-1)
          return@onMain
        }

        c.removeMediaItem(index)
        list.removeAt(index)
        tracks = list
        // ウィジェットから復元できるよう、ネイティブ側の控えも同じ並びにする
        appContext.reactContext?.let { QueueStore.saveTracks(it, list, QueueStore.loadKey(it)) }
        PlaybackService.instance?.onQueueItemRemoved(index, c.currentMediaItemIndex)
        refreshSnapshot()
        promise.resolve(c.currentMediaItemIndex)
      }
    }

    AsyncFunction("seekTo") { positionMs: Double, promise: Promise ->
      onMain {
        controller?.seekTo(positionMs.toLong())
        promise.resolve(null)
      }
    }

    /** メインスレッドで更新済みのスナップショットを返す（コントローラには触らない）。 */
    Function("getStatus") { snapshot }

    /**
     * startIntentSenderForResult() の結果はホストの Activity の
     * onActivityResult 経由でここに届く（→ deleteTracksAsync）。
     */
    OnActivityResult { _, payload ->
      if (payload.requestCode == DELETE_REQUEST_CODE) {
        val resolve = pendingDeleteResolution
        pendingDeleteResolution = null
        resolve?.invoke(payload.resultCode == Activity.RESULT_OK)
      }
    }

    OnDestroy {
      polling = false
      pendingDeleteResolution = null
      onMain {
        mainHandler.removeCallbacks(snapshotRunnable)
        controller?.removeListener(playerListener)
        controller?.release()
        controller = null
      }
    }
  }
}
