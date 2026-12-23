package app.photosorter.phoneai

import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class OpenAheadTest {
  private val threads = Executors.newFixedThreadPool(2)
  private val ahead = OpenAhead<String>(threads, atMost = 2)

  @Test
  fun `work that was started is not done twice`() {
    val times = AtomicInteger()
    val work = { "photo ${times.incrementAndGet()}" }
    ahead.start("a", work)
    ahead.start("a", work)
    assertEquals("photo 1", ahead.take("a", work))
    assertEquals(1, times.get())
  }

  @Test
  fun `each answer is given once, so it does not stay in the memory`() {
    ahead.start("a") { "early" }
    assertEquals("early", ahead.take("a") { "late" })
    assertEquals("late", ahead.take("a") { "late" })
  }

  @Test
  fun `work that was never started is done on the spot`() = assertEquals("now", ahead.take("x") { "now" })

  @Test
  fun `the oldest answer goes when nobody comes for it`() {
    for (name in listOf("a", "b", "c")) ahead.start(name) { "early" }
    assertEquals("late", ahead.take("a") { "late" })
    assertEquals("early", ahead.take("c") { "late" })
  }

  @Test
  fun `a photo that cannot be opened fails with the real reason`() {
    ahead.start("a") { throw IOException("damaged") }
    assertEquals("damaged", assertThrows(IOException::class.java) { ahead.take("a") { "x" } }.message)
  }
}
