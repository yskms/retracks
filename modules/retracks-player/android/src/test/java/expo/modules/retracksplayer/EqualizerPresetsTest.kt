package expo.modules.retracksplayer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.sqrt

/**
 * プリセットの曲線を、端末のバンドへ割り当てる計算の検査。
 * 実機は5バンドの機種しか手元に無いので、ほかのバンド数の機種で効くかは、ここで確かめる。
 *
 * 実行: `./gradlew :retracks-player:testDebugUnitTest`（`android/` で）
 */
class EqualizerPresetsTest {

  private val eps = 1e-4f

  @Test
  fun anchorsReturnExactGains() {
    for (preset in EqualizerPresets.ALL) {
      EqualizerPresets.ANCHOR_HZ.forEachIndexed { i, hz ->
        assertEquals(preset.id, preset.gainsDb[i], EqualizerPresets.gainDbAt(preset, hz), 0f)
      }
    }
  }

  @Test
  fun midpointOnLogAxisIsAverageOfNeighbours() {
    val bass = EqualizerPresets.find("bass")
    // 230Hz と 910Hz の、対数での真ん中
    val mid = sqrt(230f * 910f)
    val expected = (bass.gainsDb[1] + bass.gainsDb[2]) / 2f
    assertEquals(expected, EqualizerPresets.gainDbAt(bass, mid), eps)
  }

  @Test
  fun outsideTheRangeKeepsTheEndValues() {
    for (preset in EqualizerPresets.ALL) {
      assertEquals(preset.gainsDb.first(), EqualizerPresets.gainDbAt(preset, 20f), 0f)
      assertEquals(preset.gainsDb.last(), EqualizerPresets.gainDbAt(preset, 20000f), 0f)
    }
  }

  @Test
  fun tenBandDeviceGetsASmoothCurve() {
    // 10バンドの機種の例（31・62・125・250・500・1k・2k・4k・8k・16kHz）。
    // 低音を強めるプリセットは、低い側から高い側へ単調に下がり、5バンドのときの両端を超えない。
    val bass = EqualizerPresets.find("bass")
    val centers = listOf(31f, 62f, 125f, 250f, 500f, 1000f, 2000f, 4000f, 8000f, 16000f)
    val gains = centers.map { EqualizerPresets.gainDbAt(bass, it) }
    for (i in 0 until gains.size - 1) {
      assertTrue("$gains", gains[i] >= gains[i + 1] - eps)
    }
    assertTrue(gains.all { it <= bass.gainsDb.max() + eps && it >= bass.gainsDb.min() - eps })
  }

  @Test
  fun flatIsZeroEverywhere() {
    val flat = EqualizerPresets.FLAT
    for (hz in listOf(20f, 60f, 100f, 910f, 5000f, 14000f, 22000f)) {
      assertEquals(0f, EqualizerPresets.gainDbAt(flat, hz), 0f)
    }
  }

  @Test
  fun millibelsAreClampedToTheDeviceRange() {
    val bass = EqualizerPresets.find("bass")
    // 60Hz で +4dB = 400mB
    assertEquals(400, EqualizerPresets.bandLevelMillibels(bass, 60f, -1500, 1500))
    // 端末が受け付ける幅が狭いときは、その範囲に収める
    assertEquals(100, EqualizerPresets.bandLevelMillibels(bass, 60f, -100, 100))
    val vocal = EqualizerPresets.find("vocal")
    assertEquals(-100, EqualizerPresets.bandLevelMillibels(vocal, 60f, -100, 100))
  }

  @Test
  fun unknownIdsFallBackToFlat() {
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.find(null))
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.find(""))
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.find("no-such-preset"))
  }

  @Test
  fun idsAreUniqueAndRoundTrip() {
    val ids = EqualizerPresets.ALL.map { it.id }
    assertEquals(ids.size, ids.toSet().size)
    for (preset in EqualizerPresets.ALL) {
      assertSame(preset, EqualizerPresets.find(preset.id))
    }
  }

  @Test
  fun boostsStayModest() {
    // 標準のEqualizerにはプリアンプが無いので、ブーストは +4dB まで
    for (preset in EqualizerPresets.ALL) {
      assertTrue(preset.id, preset.gainsDb.all { it <= 4f })
    }
  }

  @Test
  fun presetsSitOnTheSliderGrid() {
    // スライダーが、選んだプリセットの値をそのまま指せるように、プリセットは段に載る値だけ
    for (preset in EqualizerPresets.ALL) {
      for (gain in preset.gainsDb) {
        assertEquals(preset.id, 0f, gain % EqualizerPresets.STEP_DB, 0f)
        assertTrue(preset.id, Math.abs(gain) <= EqualizerPresets.MAX_STEP * EqualizerPresets.STEP_DB)
      }
    }
  }

  @Test
  fun stepsOfPresetsRoundTrip() {
    for (preset in EqualizerPresets.ALL) {
      val steps = EqualizerPresets.steps(preset)
      assertEquals(5, steps.size)
      // 段から作り直すと、同じプリセット（IDも同じ）に戻る
      assertSame(preset, EqualizerPresets.fromSteps(steps))
    }
    assertEquals(listOf(2, 1, 0, 0, 0), EqualizerPresets.steps(EqualizerPresets.find("bass")))
  }

  @Test
  fun presetsAreDistinctCurves() {
    // 段が同じ曲線が2つあると、スライダーから戻したときに、どちらのIDになるか決まらない
    val curves = EqualizerPresets.ALL.map { EqualizerPresets.steps(it) }
    assertEquals(curves.size, curves.toSet().size)
  }

  @Test
  fun anyOtherCurveIsCustom() {
    val custom = EqualizerPresets.fromSteps(listOf(1, 0, 0, 0, 0))
    assertEquals(EqualizerPresets.CUSTOM_ID, custom.id)
    assertEquals(2f, custom.gainsDb[0], 0f)
    assertTrue(!custom.isFlat)
    // 全部0はフラット（Equalizer を作らない）
    val flat = EqualizerPresets.fromSteps(listOf(0, 0, 0, 0, 0))
    assertSame(EqualizerPresets.FLAT, flat)
    assertTrue(flat.isFlat)
  }

  @Test
  fun stepsAreClampedAndWrongLengthIsFlat() {
    val clamped = EqualizerPresets.fromSteps(listOf(9, -9, 3, -3, 0))
    assertEquals(listOf(3, -3, 3, -3, 0), EqualizerPresets.steps(clamped))
    assertEquals(6f, clamped.gainsDb[0], 0f)
    assertEquals(-6f, clamped.gainsDb[1], 0f)
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.fromSteps(listOf(1, 1, 1)))
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.fromSteps(emptyList()))
  }

  @Test
  fun storedStringRoundTrips() {
    val custom = EqualizerPresets.fromSteps(listOf(3, -2, 0, 1, -3))
    val text = EqualizerPresets.stepsToString(custom)
    assertEquals("3,-2,0,1,-3", text)
    assertEquals(listOf(3, -2, 0, 1, -3), EqualizerPresets.stepsFromString(text))
  }

  @Test
  fun brokenStoredStringIsRejected() {
    assertEquals(null, EqualizerPresets.stepsFromString(null))
    assertEquals(null, EqualizerPresets.stepsFromString(""))
    assertEquals(null, EqualizerPresets.stepsFromString("1,2,3"))
    assertEquals(null, EqualizerPresets.stepsFromString("1,2,x,4,5"))
    assertEquals(null, EqualizerPresets.stepsFromString("1,2,3,4,5,6"))
  }

  @Test
  fun customCurveMapsToTheDeviceBands() {
    // スライダーの曲線も、プリセットと同じ読み出しで端末のバンドへ入る（60Hzの+6dB = 600mB）
    val custom = EqualizerPresets.fromSteps(listOf(3, 0, 0, 0, -3))
    assertEquals(600, EqualizerPresets.bandLevelMillibels(custom, 60f, -1500, 1500))
    assertEquals(-600, EqualizerPresets.bandLevelMillibels(custom, 14000f, -1500, 1500))
    assertEquals(0, EqualizerPresets.bandLevelMillibels(custom, 910f, -1500, 1500))
  }

  @Test
  fun version150SavedPresetIdIsReadAsTheCurrentPreset() {
    // 1.5.0までは `preset` にIDだけを保存していた（`gains` は無い）。いまのプリセットの値で読む
    for (preset in EqualizerPresets.ALL) {
      assertSame(preset, EqualizerPresets.fromStored(null, preset.id))
    }
    assertEquals(
      listOf(2, 1, 0, 0, 0),
      EqualizerPresets.steps(EqualizerPresets.fromStored(null, "bass"))
    )
  }

  @Test
  fun nothingStoredOrUnknownLegacyIdIsFlat() {
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.fromStored(null, null))
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.fromStored(null, "no-such-preset"))
    // `custom` は旧版には無かった。来ても、フラット
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.fromStored(null, "custom"))
  }

  @Test
  fun storedGainsWinOverTheLegacyId() {
    // 新しい形で保存し直したあとは `preset` が消える（残っていても、`gains` を読む）
    val custom = EqualizerPresets.fromStored("1,0,0,0,0", "bass")
    assertEquals(EqualizerPresets.CUSTOM_ID, custom.id)
    assertEquals(listOf(1, 0, 0, 0, 0), EqualizerPresets.steps(custom))
    // プリセットと同じ曲線なら、そのプリセット
    assertSame(EqualizerPresets.find("treble"), EqualizerPresets.fromStored("0,0,0,1,2", null))
  }

  @Test
  fun brokenGainsAreFlatAndDoNotFallBackToTheLegacyId() {
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.fromStored("garbage", "bass"))
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.fromStored("", "bass"))
    assertSame(EqualizerPresets.FLAT, EqualizerPresets.fromStored("1,2,3", "bass"))
  }
}
