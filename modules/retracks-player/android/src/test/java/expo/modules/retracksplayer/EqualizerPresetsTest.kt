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
}
