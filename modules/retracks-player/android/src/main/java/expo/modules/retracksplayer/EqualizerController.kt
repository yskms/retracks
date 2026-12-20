package expo.modules.retracksplayer

import android.content.Context
import android.media.audiofx.AudioEffect
import android.media.audiofx.Equalizer
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import kotlin.math.ln
import kotlin.math.roundToInt

/**
 * イコライザーのプリセット。
 *
 * 音の形は、端末のバンド番号ではなく**周波数で決めた曲線**で持つ。端末の標準
 * Equalizer はバンド数も中心周波数も機種ごとに違う（5バンドが多いが、10バンドの機種もある）。
 * 番号で持つと、機種によって同じプリセットが別の音になる。曲線を周波数で持ち、端末の
 * バンドの中心周波数で読み出せば、バンド数が違っても音が近づく。
 *
 * 曲線の5点は、Android 標準の5バンドの中心周波数に合わせてある（60Hz・230Hz・910Hz・3.6kHz・14kHz）。
 * 5バンドの端末では補間が起きず、そのままの値が入る。
 *
 * 純粋な関数だけで、Android には触らない（`EqualizerPresetsTest`で検査する）。
 */
object EqualizerPresets {

  val ANCHOR_HZ = floatArrayOf(60f, 230f, 910f, 3600f, 14000f)

  class Preset(val id: String, val gainsDb: FloatArray) {
    init {
      require(gainsDb.size == ANCHOR_HZ.size)
    }
  }

  val FLAT = Preset("flat", floatArrayOf(0f, 0f, 0f, 0f, 0f))

  /**
   * 標準のEqualizerにはプリアンプが無く、ブーストは音割れの元になる。ゲインは控えめ
   * （最大 +4dB）にしてある。
   */
  val ALL: List<Preset> = listOf(
    FLAT,
    Preset("bass", floatArrayOf(4f, 2.5f, 0f, 0f, 0f)),
    Preset("treble", floatArrayOf(0f, 0f, 0f, 2.5f, 4f)),
    Preset("vocal", floatArrayOf(-2f, -1f, 2f, 3f, 0f)),
    Preset("loudness", floatArrayOf(4f, 1f, -1f, 1.5f, 4f)),
  )

  /** 知らないIDは、無効（フラット）にする。 */
  fun find(id: String?): Preset = ALL.firstOrNull { it.id == id } ?: FLAT

  /**
   * 中心周波数 [hz] での曲線のゲイン（dB）。点と点の間は周波数の対数で直線補間し、
   * 端の外側は端の値のままにする。
   */
  fun gainDbAt(preset: Preset, hz: Float): Float {
    val anchors = ANCHOR_HZ
    val gains = preset.gainsDb
    if (hz <= anchors.first()) return gains.first()
    if (hz >= anchors.last()) return gains.last()
    for (i in 0 until anchors.size - 1) {
      if (hz <= anchors[i + 1]) {
        val t = (ln(hz) - ln(anchors[i])) / (ln(anchors[i + 1]) - ln(anchors[i]))
        return gains[i] + (gains[i + 1] - gains[i]) * t
      }
    }
    return gains.last()
  }

  /** 端末のバンドに入れる値（ミリベル）。端末が受け付ける範囲に丸める。 */
  fun bandLevelMillibels(preset: Preset, centerHz: Float, minMb: Int, maxMb: Int): Int =
    (gainDbAt(preset, centerHz) * 100f).roundToInt().coerceIn(minMb, maxMb)
}

/**
 * 選んだプリセットの保存場所。**設定の正本はネイティブ側にある**。
 *
 * ウィジェットなどで JS（アプリのプロセス）なしにサービスだけが起きることがある。
 * JS から毎回渡す形にすると、その場合はイコライザーが効かないまま再生が始まる
 * （リピートを `QueueStore` に持つのと同じ理由）。
 */
object EqualizerStore {
  private const val PREFS = "retracks-equalizer"
  private const val KEY_PRESET = "preset"

  fun load(context: Context): EqualizerPresets.Preset =
    EqualizerPresets.find(
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_PRESET, null)
    )

  fun save(context: Context, preset: EqualizerPresets.Preset) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_PRESET, preset.id)
      .apply()
  }
}

/**
 * 再生中のプレイヤーに、端末の標準 [Equalizer] を付ける。
 *
 * - **フラットのときは、Equalizer を作らない**（付けて0dBにするのでなく、付けない）。
 *   選ばない利用者の音の経路は、これまでと同じままにする。
 * - 付ける先は ExoPlayer の audioSessionId。**0（出力全体）には付けない**。端末のほかのアプリの
 *   音まで変えてしまう。
 * - フェードは `player.volume`（`SegmentController`）で、Equalizer より前の段にあり、
 *   Equalizer は線形なので干渉しない見込み。
 * - 端末によっては Equalizer が使えない、または作成に失敗する。そのときは何もせず、
 *   再生はそのまま続ける（例外を外へ出さない）。
 *
 * メインスレッドから使う。
 */
@OptIn(UnstableApi::class)
class EqualizerController(private val player: ExoPlayer) {

  companion object {
    private const val TAG = "RetracksEqualizer"

    /** この端末に標準のEqualizerがあるか。無いなら、設定の行ごと出さない。 */
    fun isAvailable(): Boolean = runCatching {
      AudioEffect.queryEffects()?.any { it.type == AudioEffect.EFFECT_TYPE_EQUALIZER } == true
    }.getOrDefault(false)
  }

  private var equalizer: Equalizer? = null

  /** [equalizer] を付けているセッション。変わったら付け直す。 */
  private var attachedSessionId = C.AUDIO_SESSION_ID_UNSET

  private var preset: EqualizerPresets.Preset = EqualizerPresets.FLAT

  private val listener = object : Player.Listener {
    override fun onAudioSessionIdChanged(audioSessionId: Int) {
      refresh()
    }
  }

  fun attach() {
    player.addListener(listener)
  }

  fun detach() {
    player.removeListener(listener)
    release()
  }

  fun apply(next: EqualizerPresets.Preset) {
    preset = next
    refresh()
  }

  private fun refresh() {
    if (preset === EqualizerPresets.FLAT) {
      release()
      return
    }

    val session = player.audioSessionId
    // 0 は出力全体（ほかのアプリの音まで変わる）。UNSET は、まだ決まっていない。
    if (session == C.AUDIO_SESSION_ID_UNSET || session == 0) {
      release()
      return
    }

    runCatching {
      var eq = equalizer
      if (eq == null || attachedSessionId != session) {
        release()
        eq = Equalizer(0, session)
        equalizer = eq
        attachedSessionId = session
      }

      val range = eq.bandLevelRange
      val levels = StringBuilder()
      for (band in 0 until eq.numberOfBands) {
        val centerHz = eq.getCenterFreq(band.toShort()) / 1000f
        val mb = EqualizerPresets.bandLevelMillibels(
          preset, centerHz, range[0].toInt(), range[1].toInt()
        )
        eq.setBandLevel(band.toShort(), mb.toShort())
        levels.append(" ${centerHz.roundToInt()}Hz=${mb}mB")
      }
      eq.enabled = true
      Log.i(TAG, "preset=${preset.id} session=$session$levels")
    }.onFailure {
      // 作れない端末・途中で効果が奪われた場合。再生は止めない。
      Log.w(TAG, "イコライザーを適用できません: $it")
      release()
    }
  }

  private fun release() {
    runCatching { equalizer?.release() }
    equalizer = null
    attachedSessionId = C.AUDIO_SESSION_ID_UNSET
  }
}
