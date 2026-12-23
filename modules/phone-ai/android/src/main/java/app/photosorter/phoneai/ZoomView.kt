package app.photosorter.phoneai

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.PointF
import android.net.Uri
import android.view.ViewGroup.LayoutParams
import com.davemorrissey.labs.subscaleview.ImageSource
import com.davemorrissey.labs.subscaleview.SubsamplingScaleImageView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/** How much bigger a double tap makes the photo, and how far a pinch can go, compared to the whole photo on screen. */
private const val DOUBLE_TAP = 3f
private const val CLOSEST = 10f

/** One photo to pinch, drag and double tap. It loads only the part on screen, in full detail, so huge photos are fine too. */
@SuppressLint("ViewConstructor")
class ZoomView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onPress by EventDispatcher<Unit>()
  private var shown = ""

  private val photo = SubsamplingScaleImageView(context).apply {
    orientation = SubsamplingScaleImageView.ORIENTATION_USE_EXIF
    setOnImageEventListener(object : SubsamplingScaleImageView.DefaultOnImageEventListener() {
      override fun onReady() {
        maxScale = minScale * CLOSEST
        setDoubleTapZoomScale(minScale * DOUBLE_TAP)
      }
    })
    setOnClickListener { this@ZoomView.onPress(Unit) }
    setOnStateChangedListener(object : SubsamplingScaleImageView.OnStateChangedListener {
      override fun onScaleChanged(newScale: Float, origin: Int) = tell()
      override fun onCenterChanged(newCenter: PointF?, origin: Int) = Unit
    })
  }

  init {
    addView(photo, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    tell()
  }

  fun show(uri: String) {
    if (uri == shown) return
    shown = uri
    photo.setImage(ImageSource.uri(Uri.parse(uri)))
  }

  /** For screen readers. */
  private fun tell() {
    val times = if (photo.isReady) photo.scale / photo.minScale else 1f
    photo.contentDescription = if (times > 1.05f) "Photo, zoomed in %.1f times".format(times) else "Photo. Double tap or pinch to zoom."
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    photo.recycle()
    shown = ""
  }
}
