package expo.modules.retracksplayer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.ServiceInfo
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionResult

/**
 * 再生を担うフォアグラウンドサービス。
 *
 * MediaSessionService を継承することで、通知・ロック画面・イヤホンのメディアキー・
 * Android Auto からの操作を Media3 が面倒を見てくれる。
 *
 * expo-audio を使わない理由がここにある。expo-audio は MediaSession 接続時に
 * COMMAND_SEEK_TO_NEXT_MEDIA_ITEM を明示的に remove しているため、通知のボタンも
 * イヤホンの2タップも「次の曲」が効かない（docs/requirements.md 13.2）。
 * ここでは既定のコマンドをそのまま使うので、キューさえ入っていれば両方とも効く。
 */
@OptIn(UnstableApi::class)
class PlaybackService : MediaSessionService() {

  companion object {
    private const val TAG = "RetracksPlayback"

    /** ウィジェットから起こされたときに、復元後すぐ再生するかどうか。 */
    const val EXTRA_PLAY_ON_START = "expo.modules.retracksplayer.PLAY_ON_START"

    /** Media3 の既定の通知ID。仮の通知もこれに合わせ、後から差し替わるようにする。 */
    private const val MEDIA_NOTIFICATION_ID = 1001

    private const val CHANNEL_ID = "retracks_playback"

    /** モジュール側から SegmentController を触るための参照。同一プロセス内でのみ使う。 */
    @Volatile
    var instance: PlaybackService? = null
      private set
  }

  private var mediaSession: MediaSession? = null

  /** ウィジェットに出す最低限の情報。 */
  data class Snapshot(
    val title: String,
    val artist: String,
    val artworkUri: String?,
    val isPlaying: Boolean
  )

  /** ウィジェットの表示を追従させ、あわせて再生位置を控える。 */
  private val widgetListener = object : Player.Listener {
    override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
      restoreClippedItem()
      RetracksWidgetProvider.updateAll(this@PlaybackService)
      saveState()
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      RetracksWidgetProvider.updateAll(this@PlaybackService)
      if (!isPlaying) saveState()
    }

    override fun onRepeatModeChanged(repeatMode: Int) {
      RetracksWidgetProvider.updateAll(this@PlaybackService)
      saveState()
    }

    /**
     * 再生が始まる意図（playWhenReady が true になった）の出所を残す。バックグラウンドで聴き終えた後、
     * 開き直すと勝手に再生が始まったことが1回あり、原因が分からなかった（docs/requirements.md v2.166）。
     * 次に起きたとき、reason（Player.PLAY_WHEN_READY_CHANGE_REASON_*）と、下の
     * [sessionCallback] が出す要求元のパッケージで絞る。`adb logcat -s RetracksPlayback`
     * debug ビルドだけに出す（[isDebuggable]）。
     */
    override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
      if (!playWhenReady || !isDebuggable) return
      val player = mediaSession?.player ?: return
      Log.i(
        TAG,
        "playWhenReady=true reason=$reason state=${player.playbackState} " +
          "index=${player.currentMediaItemIndex}/${player.mediaItemCount} pos=${player.currentPosition}"
      )
    }
  }

  /**
   * debug ビルド（android:debuggable）のときだけ true。原因調査のログ（[widgetListener] の
   * onPlayWhenReadyChanged と [sessionCallback]）は、これが true のときだけ出す。
   * release でも出すと、再生・一時停止のたびに、命令を出したアプリのパッケージ名と uid が
   * logcat に残る（R8 は Log.i を消さない）。release で調べる必要が出たら、この判定を一時的に外す。
   */
  private val isDebuggable: Boolean
    get() = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0

  /** 再生・一時停止の要求元（コントローラのパッケージ名）を残す。理由は [widgetListener] の onPlayWhenReadyChanged。 */
  private val sessionCallback = object : MediaSession.Callback {
    override fun onPlayerCommandRequest(
      session: MediaSession,
      controller: MediaSession.ControllerInfo,
      playerCommand: Int
    ): Int {
      if (isDebuggable && playerCommand == Player.COMMAND_PLAY_PAUSE) {
        Log.i(
          TAG,
          "play/pause requested by ${controller.packageName} uid=${controller.uid} " +
            "playWhenReady=${session.player.playWhenReady} state=${session.player.playbackState}"
        )
      }
      return SessionResult.RESULT_SUCCESS
    }
  }

  /**
   * 読めない曲に当たった回数。1曲でも鳴らせたら数え直す。
   * 全部読めない場合に送り続けないための歯止めに使う。
   */
  private var consecutiveErrors = 0

  /**
   * 読めなくなった曲は飛ばして再生を続ける。
   *
   * 別のアプリでファイルを消しても、こちらのキューにはその曲が残っている。
   * ExoPlayer はその項目に来ると読み込みに失敗して停止するが、聴いている側からは
   * 理由もなく再生が止まったようにしか見えない。黙って次の曲へ送る。
   *
   * エラーの後プレイヤーは待機状態に戻るので、送ったうえで prepare をやり直し、
   * 元の再生状態に復帰させる必要がある。
   */
  private val skipUnplayableListener = object : Player.Listener {
    override fun onPlayerError(error: PlaybackException) {
      val player = mediaSession?.player ?: return

      // リピートが有効だと次の項目は必ず存在するため、
      // キューを一周しても鳴らせなければそこで諦める
      consecutiveErrors++
      if (consecutiveErrors > player.mediaItemCount || !player.hasNextMediaItem()) {
        consecutiveErrors = 0
        player.playWhenReady = false
        return
      }

      val wasPlaying = player.playWhenReady
      player.seekToNextMediaItem()
      player.prepare()
      player.playWhenReady = wasPlaying
    }

    override fun onPlaybackStateChanged(playbackState: Int) {
      if (playbackState == Player.STATE_READY) consecutiveErrors = 0
    }
  }

  /**
   * 次回サービス単体で復元できるよう、いまの位置を控える。
   *
   * [currentIndex] を渡すと、鳴っている曲の添字をプレイヤーから読まず、その値を控える。
   * コントローラ（RetracksPlayerModule）経由でキューを変えた直後は、コントローラ側の値が先に更新され、
   * ここで読むサービス側のプレイヤーには、少し遅れて届く（実測：鳴っている曲より前の1曲を外した直後、
   * コントローラは 2、サービス側は 3 のまま）。直後に読むと、新しい並びに古い添字を控えてしまう。
   */
  fun saveState(currentIndex: Int? = null) {
    val player = mediaSession?.player ?: return
    QueueStore.saveState(
      this,
      currentIndex ?: player.currentMediaItemIndex,
      player.currentPosition,
      segmentController?.segment,
      player.repeatMode
    )
  }

  /**
   * 保存しておいたキューを復元する。
   *
   * ウィジェットから起こされた場合は JS が動いていないため、ここで組み立てないと
   * 何も再生できない。JS が後から接続してキューを入れ直せば単に上書きされる。
   */
  private fun restoreSavedQueue(player: Player) {
    val tracks = QueueStore.loadTracks(this)
    if (tracks.isEmpty()) return

    val state = QueueStore.loadState(this)
    val segment = state?.segment
    segmentController?.segment = segment

    val items = tracks.map { track ->
      val builder = MediaItem.Builder()
        .setMediaId(track.id)
        .setUri(track.uri)
        .setMediaMetadata(
          MediaMetadata.Builder()
            .setTitle(track.title)
            .setArtist(track.artist)
            .setAlbumTitle(track.album)
            .apply {
              track.artworkUri?.let { setArtworkUri(android.net.Uri.parse(it)) }
            }
            .build()
        )

      if (segment != null && track.durationMs > 0) {
        val resolved = SegmentController.resolve(track.durationMs, segment)
        if (resolved.length > 0) {
          builder.setClippingConfiguration(
            MediaItem.ClippingConfiguration.Builder()
              .setStartPositionMs(resolved.start)
              .setEndPositionMs(resolved.end)
              .build()
          )
        }
      }
      builder.build()
    }

    val index = (state?.index ?: 0).coerceIn(0, items.size - 1)
    player.setMediaItems(items, index, state?.positionMs ?: 0L)
    player.prepare()
  }

  fun playerOrNull(): Player? = mediaSession?.player

  /** 「この曲を最初から」で区間を外した曲の位置と、戻すための元の項目。 */
  private var fullPlaybackIndex: Int? = null
  private var clippedItemBeforeFullPlayback: MediaItem? = null

  fun isFullPlayback(): Boolean {
    val player = mediaSession?.player ?: return false
    return fullPlaybackIndex != null && fullPlaybackIndex == player.currentMediaItemIndex &&
      clippedItemBeforeFullPlayback?.mediaId == player.currentMediaItem?.mediaId
  }

  /**
   * 「通しで再生」の状態（控えと位置）を捨てる。キューを差し替えるときに呼ぶ。
   *
   * 差し替えても自動では消えない。残すと、(1) 新しいキューを別の位置から始めたとき、曲が替わる
   * 拍で [restoreClippedItem] が、新しいキューの同じ添字の項目を消して前のキューの曲を差し込み、
   * 画面のキューと実際に鳴る曲がずれる、(2) 同じ位置から始めたとき、区間付きの新しい曲が
   * 「通しで再生中」と見えて、ボタンが押せなくなる（実測）。
   */
  fun clearFullPlayback() {
    fullPlaybackIndex = null
    clippedItemBeforeFullPlayback = null
  }

  /**
   * いま鳴っている曲を、区間を外して最初から通常再生する。メドレーの ON / OFF どちらでも押せる
   * （OFF は次の曲から効くので、OFF にした直後の曲には区間が残っていることがある。要件 4.3）。
   *
   * 区間は MediaItem に焼き込まれているので、その項目から区間指定だけを外した
   * ものへ差し替える。元の項目は控えておき、次の曲へ移ったら戻す。
   *
   * ウィジェットからも呼べるよう、曲の一覧を必要としない作りにしてある
   * （いまの MediaItem を組み替えるだけで済ませる）。
   */
  fun playCurrentFromStart() {
    val player = mediaSession?.player ?: return
    val item = player.currentMediaItem ?: return
    val index = player.currentMediaItemIndex
    if (index < 0) return

    // 通しで再生している曲をもう一度押したときは、控えを替えない（いまの項目は区間なしで、
    // 控えを替えると、元の区間付きの項目を失う）。頭へ戻すだけ。同じ曲かは mediaId でも確かめる
    // （古い控えが残っていても、別の曲を「通しで再生中」と扱わない）
    if (!(fullPlaybackIndex == index && clippedItemBeforeFullPlayback?.mediaId == item.mediaId)) {
      val unclipped = item.buildUpon()
        .setClippingConfiguration(MediaItem.ClippingConfiguration.UNSET)
        .build()
      // 離れたあとに戻す項目。OFF のときは区間なしにする（OFF なのに ON のときの区間が戻ると、
      // その曲へ戻ったとき、フェードなしで途中で切れる）
      clippedItemBeforeFullPlayback = if (segmentController?.segment == null) unclipped else item
      fullPlaybackIndex = index
      player.replaceMediaItem(index, unclipped)
    }
    player.seekTo(index, 0L)
    // 区間を外したので、OFF 後に残っていたフェード（区間付きの曲のためのもの）も外す
    segmentController?.followSetting()
    player.play()
    RetracksWidgetProvider.updateAll(this)
  }

  /** 区間を外した曲から離れたら元に戻す。 */
  private fun restoreClippedItem() {
    val index = fullPlaybackIndex ?: return
    val player = mediaSession?.player ?: return
    if (player.currentMediaItemIndex == index) return

    val original = clippedItemBeforeFullPlayback
    fullPlaybackIndex = null
    clippedItemBeforeFullPlayback = null

    // 同じ曲のときだけ戻す。違う曲なら、キューが替わっている（戻すと、前のキューの曲を差し込む）
    if (original != null && index < player.mediaItemCount &&
      player.getMediaItemAt(index).mediaId == original.mediaId
    ) {
      // replaceMediaItem では区間が戻らない。Media3 は曲が同じならメディアソースを
      // 作り直さず、区間を付ける変更を捨てるため（docs/requirements.md 7.4.1）。
      player.removeMediaItems(index, index + 1)
      player.addMediaItems(index, listOf(original))
    }
  }

  /**
   * 区間を組み直したあと、別の曲に残していた「通しで再生」の控えを捨てる。
   *
   * 組み直しでその曲は新しい設定の項目に置き換わっているので、古い控えを
   * 書き戻すと設定と 食い違う。いま鳴っている曲は組み直さないので対象外
   * （その控えは [replaceFullPlaybackStash] で新しい設定に直す）。
   */
  fun dropFullPlaybackUnlessCurrent() {
    val player = mediaSession?.player ?: return
    val index = fullPlaybackIndex ?: return
    if (index == player.currentMediaItemIndex) return
    fullPlaybackIndex = null
    clippedItemBeforeFullPlayback = null
  }

  /**
   * 再生キューから [index] の曲が外されたとき、添字に頼っている状態をそろえる。
   *
   * 「通しで再生」の曲は鳴っている曲なので、外されるのはそれより前か後ろ。前なら添字を詰める
   * （詰めないと、離れるときの [restoreClippedItem] が別の項目を消して、控えの曲を差し込む）。
   * 外した添字がちょうど控えの添字なら、その曲はもう無いので控えを捨てる。
   * 次回サービス単体で復元できるよう、位置も控え直す（添字が変わっているため）。
   * [newCurrentIndex] は、外したあとの鳴っている曲の添字（コントローラが返す値）。サービス側の
   * プレイヤーは、この時点ではまだ外す前の添字を返すので、読まずに渡してもらう（[saveState]）。
   */
  fun onQueueItemRemoved(index: Int, newCurrentIndex: Int) {
    val fullIndex = fullPlaybackIndex
    if (fullIndex != null) {
      when {
        index < fullIndex -> fullPlaybackIndex = fullIndex - 1
        index == fullIndex -> {
          fullPlaybackIndex = null
          clippedItemBeforeFullPlayback = null
        }
      }
    }
    saveState(newCurrentIndex)
  }

  /** 「通しで再生」している曲の添字。していなければ null。 */
  fun fullPlaybackIndexOrNull(): Int? = fullPlaybackIndex

  /**
   * 「通しで再生」の最中に区間の設定が変わったとき、離れたあとに戻す項目を、新しい設定で
   * 作ったものに替える。替えないと、メドレーを OFF にしたのに、その曲へ戻ったとき ON のときの区間が
   * 戻り、フェードなしで途中で切れる（OFF の向きは修正前に実測）。
   * OFF のときは区間なしの項目が渡され、戻すときに区間なしの項目へ入れ替わるだけになる。
   */
  fun replaceFullPlaybackStash(item: MediaItem) {
    if (fullPlaybackIndex == null) return
    // 同じ曲のときだけ。曲の一覧とキューの並びがずれていると、別の曲を書き戻してしまう
    if (clippedItemBeforeFullPlayback?.mediaId != item.mediaId) return
    clippedItemBeforeFullPlayback = item
  }

  fun currentPlayerSnapshot(): Snapshot? {
    val player = mediaSession?.player ?: return null
    val metadata = player.currentMediaItem?.mediaMetadata ?: return null
    return Snapshot(
      title = metadata.title?.toString() ?: "",
      artist = metadata.artist?.toString() ?: "",
      artworkUri = metadata.artworkUri?.toString(),
      isPlaying = player.isPlaying
    )
  }
  var segmentController: SegmentController? = null
    private set

  /** イコライザー。選んだプリセットはここで自分で読む（JS が起きていなくても効かせる）。 */
  var equalizer: EqualizerController? = null
    private set

  override fun onCreate() {
    super.onCreate()

    val player = ExoPlayer.Builder(this)
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(C.USAGE_MEDIA)
          .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
          .build(),
        /* handleAudioFocus = */ true
      )
      // イヤホンが抜かれたら一時停止する（一般的なプレイヤーの挙動）
      .setHandleAudioBecomingNoisy(true)
      .build()

    segmentController = SegmentController(player).apply { attach() }
    // 曲を鳴らし始める前に決める（復元の再生より後だと、最初の曲だけ効かない）
    equalizer = EqualizerController(player).apply {
      attach()
      apply(EqualizerStore.load(this@PlaybackService))
    }
    player.addListener(widgetListener)

    // リピートは前回の設定を引き継ぐ。保存が無ければ全曲リピート。
    // キューが復元できなくても効くよう、ここで先に決めておく。
    player.repeatMode = QueueStore.loadState(this)?.repeatMode ?: Player.REPEAT_MODE_ALL
    player.addListener(skipUnplayableListener)

    // 通知やロック画面をタップしたときにアプリを開くための遷移先。
    // これを渡さないとタップしても何も起きない。
    val sessionActivity = packageManager
      .getLaunchIntentForPackage(packageName)
      ?.apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
      ?.let { intent ->
        PendingIntent.getActivity(
          this,
          0,
          intent,
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
      }

    mediaSession = MediaSession.Builder(this, player)
      .setCallback(sessionCallback)
      .apply { sessionActivity?.let { setSessionActivity(it) } }
      .build()

    // MediaSession.Builder.build() はセッションを作るだけで、サービスの通知管理には
    // 一切登録しない（バイトコードで確認済み）。普段登録が効いているように見えるのは、
    // JS 側の MediaController がつないだときに onGetSession 経由で暗黙に登録される
    // ため。ウィジェットからの起こしがけはコントローラが一切つながらないので、
    // 明示的に addSession しないと Media3 の通知管理が対象セッションを認識せず、
    // 本物の通知を一生出さない（2026-09-09 に実機で発覚。仮の通知のまま固定され、
    // 再生はできるのに通知にもロック画面にも何も出なかった）。
    addSession(mediaSession!!)

    // 既定は「曲が止まっている／未再生のときは通知を出さない」。
    // ウィジェットからの起こしがけは仮の通知で前面に入った直後まさにその状態を
    // 経由するため、既定のままだと Media3 が本物の通知をずっと出し渋る。
    setShowNotificationForIdlePlayer(SHOW_NOTIFICATION_FOR_IDLE_PLAYER_ALWAYS)

    instance = this
    restoreSavedQueue(player)
    RetracksWidgetProvider.updateAll(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.getBooleanExtra(EXTRA_PLAY_ON_START, false) == true) {
      // startForegroundService で起こされた場合、数秒以内に startForeground を
      // 呼ばないとシステムがアプリを落とす。Media3 が通知を出すのを待っていると
      // 間に合わず、復元する曲が無い場合は必ず落ちていた。
      // まず仮の通知で前面に入り、Media3 の通知が出たら差し替わる。
      startForegroundPlaceholder()

      val player = mediaSession?.player
      if (player != null && player.mediaItemCount > 0) {
        player.play()
        // 仮の通知は Media3 が自発的に差し替えてくれるとは限らない
        // （上記の理由と合わせて実機で確認）。明示的に本物の通知を要求する。
        triggerNotificationUpdate()
      } else {
        // 復元できるものが無いので前面から降りて終わる
        stopSelf()
      }
    }
    return super.onStartCommand(intent, flags, startId)
  }

  /** 期限内に前面へ入るための最小限の通知。 */
  private fun startForegroundPlaceholder() {
    val manager = getSystemService(NotificationManager::class.java) ?: return

    if (manager.getNotificationChannel(CHANNEL_ID) == null) {
      manager.createNotificationChannel(
        NotificationChannel(
          CHANNEL_ID,
          getString(R.string.retracks_widget_label),
          NotificationManager.IMPORTANCE_LOW
        )
      )
    }

    val notification = Notification.Builder(this, CHANNEL_ID)
      .setContentTitle(getString(R.string.retracks_widget_label))
      .setSmallIcon(R.drawable.retracks_ic_play)
      .setOngoing(true)
      .build()

    startForeground(
      MEDIA_NOTIFICATION_ID,
      notification,
      ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
    )
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession

  override fun onTaskRemoved(rootIntent: Intent?) {
    // タスク一覧からスワイプで消されたとき、再生していなければサービスを畳む
    val player = mediaSession?.player
    if (player == null || !player.playWhenReady || player.mediaItemCount == 0) {
      stopSelf()
    }
  }

  override fun onDestroy() {
    saveState()
    instance = null
    mediaSession?.player?.removeListener(widgetListener)
    mediaSession?.player?.removeListener(skipUnplayableListener)
    segmentController?.detach()
    segmentController = null
    equalizer?.detach()
    equalizer = null
    mediaSession?.run {
      player.release()
      release()
    }
    mediaSession = null
    RetracksWidgetProvider.updateAll(this)
    super.onDestroy()
  }
}
