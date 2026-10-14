package expo.modules.pettowidgets

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils

/**
 * The widgets' shape while the app fetches another account's day (the
 * "loading" state), drawn as one picture: RemoteViews can't draw gradients.
 * Widgets can't animate, so the app's shimmer is caught at its brightest: the
 * track colour with a sharp band of light across each block. The same shapes
 * as the iOS widget's (targets/petto-widget/WidgetViews.swift, SkeletonBlock).
 */
class WidgetSkeleton(
  private val palette: Palette,
  private val dark: Boolean,
  private val rtl: Boolean,
  private val density: Float,
  widthDp: Int,
  private val heightDp: Int,
) {
  private val padding = 14 * density
  val bitmap: Bitmap = Bitmap.createBitmap(
    maxOf(1, (widthDp * density).toInt()),
    maxOf(1, (heightDp * density).toInt()),
    Bitmap.Config.ARGB_8888,
  )
  private val canvas = Canvas(bitmap)
  private val inner = bitmap.width - 2 * padding
  /** The width inside the padding, in dp. */
  private val innerDp = inner / density
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = palette.track }
  private val sheen = Paint(Paint.ANTI_ALIAS_FLAG)
  private val light = Color.argb(if (dark) 23 else 178, 255, 255, 255)

  /** Daily care: the header, the progress bar when tall, and as many rows as fit (as WidgetRenderer counts them). */
  fun daily(petName: String?, avatar: Bitmap?, textColor: Int, large: Boolean, rows: Int) {
    header(avatar = 36, petName, avatar, textColor)
    block(innerDp - 30, 3f, 30f, 30f, circle = true)
    block(innerDp - 66, 3f, 30f, 30f, circle = true)
    var y = 36 + 10f
    if (large) {
      block(0f, y, innerDp, 4f)
      y += 14
    }
    val widths = floatArrayOf(104f, 78f, 92f, 66f, 98f)
    for (i in 0 until rows) {
      val mid = y + 17
      block(0f, mid - 11, 22f, 22f, circle = true)
      block(32f, mid - 12, 24f, 24f, circle = true)
      block(66f, mid - 5, widths[i % widths.size], 10f)
      block(innerDp - 38, mid - 4, 38f, 8f)
      y += 34
    }
  }

  /** Next care: the pet and its tick on top, what's next at the bottom. */
  fun next(avatar: Bitmap?) {
    if (avatar != null) picture(avatar, 0f, 0f, 34f) else block(0f, 0f, 34f, 34f, circle = true)
    block(innerDp - 26, 0f, 26f, 26f, circle = true)
    val bottom = heightDp - 28f
    block(0f, bottom - 8, 52f, 8f)
    block(0f, bottom - 26, 64f, 12f)
    block(0f, bottom - 44, 96f, 12f)
    block(0f, bottom - 58, 36f, 7f)
  }

  private fun header(avatar: Int, petName: String?, picture: Bitmap?, textColor: Int) {
    val size = avatar.toFloat()
    if (picture != null) picture(picture, 0f, 0f, size) else block(0f, 0f, size, size, circle = true)
    if (petName != null) {
      val text = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = textColor
        textSize = 15 * density
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      }
      val room = inner - (size + 10 + 76) * density
      val shown = TextUtils.ellipsize(petName, text, maxOf(0f, room), TextUtils.TruncateAt.END).toString()
      val width = text.measureText(shown)
      val start = padding + (size + 10) * density
      val x = if (rtl) bitmap.width - start - width else start
      canvas.drawText(shown, x, padding + 16 * density, text)
      block(size + 10, 23f, 64f, 8f)
    } else {
      block(size + 10, 6f, 82f, 11f)
      block(size + 10, 24f, 56f, 8f)
    }
  }

  /** One placeholder shape, `x`/`y`/`w`/`h` in dp inside the padding, from the reading start. */
  private fun block(x: Float, y: Float, w: Float, h: Float, circle: Boolean = false) {
    val rect = rect(x, y, w, h)
    val r = if (circle) rect.width() / 2 else rect.height() / 2
    canvas.drawRoundRect(rect, r, r, fill)
    sheen.shader = LinearGradient(
      rect.left, rect.top, rect.right, rect.bottom,
      intArrayOf(Color.TRANSPARENT, light, Color.TRANSPARENT),
      floatArrayOf(0.2f, 0.45f, 0.7f),
      Shader.TileMode.CLAMP,
    )
    canvas.drawRoundRect(rect, r, r, sheen)
  }

  /** The pet's round picture, already cut to a circle. */
  private fun picture(source: Bitmap, x: Float, y: Float, size: Float) {
    canvas.drawBitmap(source, null, rect(x, y, size, size), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
  }

  private fun rect(x: Float, y: Float, w: Float, h: Float): RectF {
    val left = padding + x * density
    val top = padding + y * density
    val width = w * density
    val start = if (rtl) bitmap.width - left - width else left
    return RectF(start, top, start + width, top + h * density)
  }
}
