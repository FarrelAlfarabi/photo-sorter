package app.photosorter.phoneai

import java.util.concurrent.Callable
import java.util.concurrent.ExecutionException
import java.util.concurrent.ExecutorService
import java.util.concurrent.Future

/** Work that was started before somebody asks for the answer. */
class OpenAhead<T>(private val threads: ExecutorService, private val atMost: Int = 4) {
  private val started = LinkedHashMap<String, Future<T>>()

  @Synchronized
  fun start(name: String, work: () -> T) {
    if (name in started) return
    // Answers nobody came for, such as after a failed sort, must not fill the memory.
    while (started.size >= atMost) started.remove(started.keys.first())?.cancel(false)
    started[name] = threads.submit(Callable { work() })
  }

  /** The answer, or the work itself when it was never started. Each answer is given once. */
  fun take(name: String, work: () -> T): T {
    val ready = synchronized(this) { started.remove(name) } ?: return work()
    return try {
      ready.get()
    } catch (e: ExecutionException) {
      throw e.cause ?: e
    }
  }
}
