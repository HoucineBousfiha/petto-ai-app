package expo.modules.pettowidgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.io.File

/**
 * Draws both widgets from the snapshot. Colours are the app's (sent in the
 * snapshot): on Android 12+, with System appearance, both schemes are handed
 * to the launcher, which switches them with the phone's dark mode; before 12,
 * or with Light or Dark picked in the app, the one scheme is set.
 */
object WidgetRenderer {
  private const val AVATAR_PX = 120
  private const val TILE_PX = 84

  private val ROW = arrayOf(R.id.row0, R.id.row1, R.id.row2, R.id.row3, R.id.row4)
  private val ROW_CHECK = arrayOf(R.id.row0_check, R.id.row1_check, R.id.row2_check, R.id.row3_check, R.id.row4_check)
  private val ROW_CIRCLE =
    arrayOf(R.id.row0_check_circle, R.id.row1_check_circle, R.id.row2_check_circle, R.id.row3_check_circle, R.id.row4_check_circle)
  private val ROW_TICK =
    arrayOf(R.id.row0_check_tick, R.id.row1_check_tick, R.id.row2_check_tick, R.id.row3_check_tick, R.id.row4_check_tick)
  private val ROW_BODY = arrayOf(R.id.row0_body, R.id.row1_body, R.id.row2_body, R.id.row3_body, R.id.row4_body)
  private val ROW_TILE_BG = arrayOf(R.id.row0_tile_bg, R.id.row1_tile_bg, R.id.row2_tile_bg, R.id.row3_tile_bg, R.id.row4_tile_bg)
  private val ROW_TILE = arrayOf(R.id.row0_tile, R.id.row1_tile, R.id.row2_tile, R.id.row3_tile, R.id.row4_tile)
  private val ROW_TITLE = arrayOf(R.id.row0_title, R.id.row1_title, R.id.row2_title, R.id.row3_title, R.id.row4_title)
  private val ROW_TIME = arrayOf(R.id.row0_time, R.id.row1_time, R.id.row2_time, R.id.row3_time, R.id.row4_time)

  /** Redraws every PETTO widget on the home screen, and sets when they next change by themselves. */
  fun updateAll(context: Context) {
    val manager = AppWidgetManager.getInstance(context)
    val snapshot = WidgetStore.snapshot(context)
    val now = System.currentTimeMillis()
    val day = CareDay.at(snapshot, WidgetStore.tappedKeys(context, snapshot?.userId), now)
    for (id in manager.getAppWidgetIds(ComponentName(context, DailyCareWidgetProvider::class.java))) {
      manager.updateAppWidget(id, daily(context, day, manager.getAppWidgetOptions(id)))
    }
    for (id in manager.getAppWidgetIds(ComponentName(context, NextCareWidgetProvider::class.java))) {
      manager.updateAppWidget(id, next(context, day, manager.getAppWidgetOptions(id)))
    }
    scheduleNextChange(context, CareDay.nextChange(snapshot, now))
  }

  // MARK: Daily care

  private fun daily(context: Context, day: CareDay, options: Bundle): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.petto_widget_daily)
    val paint = Painter(context, views, snapshotOf(day))
    paint.frame()
    avatar(context, views, paint, snapshotOf(day))

    signedOut(day)?.let { s ->
      signIn(context, views, paint, s, options, split = true, defaultWidthDp = 250, defaultHeightDp = 110)
      return views
    }

    // The rows that fit the widget's height as the owner sized it.
    val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
      .takeIf { it > 0 } ?: options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT).takeIf { it > 0 } ?: 110
    val tall = heightDp >= 170

    if (day is CareDay.Loading) {
      val room = heightDp - 28 - 36 - 6 - (if (tall) 14 else 0)
      skeleton(context, views, paint, day, options, defaultWidthDp = 250, defaultHeightDp = 110) { s, avatar ->
        s.daily(day.snapshot.petName, avatar, paint.palette.textPrimary, tall, (room / 34).coerceIn(1, ROW.size))
      }
      return views
    }

    if (day !is CareDay.Ready) {
      views.setTextViewText(R.id.name, snapshotOf(day)?.petName ?: context.getString(R.string.petto_widget_daily_name))
      message(context, views, paint, day)
      for (id in listOf(R.id.subtitle, R.id.switch_pet, R.id.assistant, R.id.progress, R.id.rows)) {
        views.setViewVisibility(id, View.GONE)
      }
      return views
    }

    val s = day.snapshot
    views.setTextViewText(R.id.name, s.petName ?: "")
    paint.text(R.id.name) { it.textPrimary }
    views.setTextViewText(
      R.id.subtitle,
      when {
        day.anyPending -> s.string("waitingToSync")
        day.total > 0 && day.done == day.total -> s.string("allDone")
        else -> day.progress ?: s.string("todaysCare")
      },
    )
    paint.text(R.id.subtitle) { it.textSecondary }

    iconButton(context, views, paint, R.id.switch_pet, R.id.switch_pet_bg, R.id.switch_pet_icon, s.petsLink, s.string("switchPet"))
    iconButton(context, views, paint, R.id.assistant, R.id.assistant_bg, R.id.assistant_icon, s.assistantLink, s.string("openAssistant"))

    val showProgress = tall && day.total > 0
    val room = heightDp - 28 - 36 - 6 - (if (showProgress) 14 else 0)
    val maxRows = (room / 34).coerceIn(1, ROW.size)

    if (showProgress) {
      views.setViewVisibility(R.id.progress, View.VISIBLE)
      views.setProgressBar(R.id.progress, day.total, day.done, false)
      paint.tintList(R.id.progress, "setProgressTintList") { it.primary }
      paint.tintList(R.id.progress, "setProgressBackgroundTintList") { it.track }
    }

    val rows = day.rows.take(maxRows)
    if (rows.isEmpty()) {
      views.setViewVisibility(R.id.rows, View.GONE)
      views.setViewVisibility(R.id.empty, View.VISIBLE)
      views.setTextViewText(R.id.empty, s.string("nothingToday"))
      paint.text(R.id.empty) { it.textSecondary }
    }
    rows.forEachIndexed { i, row ->
      views.setViewVisibility(ROW[i], View.VISIBLE)
      check(context, views, paint, ROW_CHECK[i], ROW_CIRCLE[i], ROW_TICK[i], row)
      views.setTextViewText(ROW_TITLE[i], row.item.title)
      paint.text(ROW_TITLE[i]) { if (row.isOpen) it.textPrimary else it.textSecondary }
      views.setTextViewText(ROW_TIME[i], row.row.label)
      paint.text(ROW_TIME[i]) { if (row.isOverdue) it.danger else it.textSecondary }
      paint.pair(ROW_TILE_BG[i], "setColorFilter", row.item.washLight, row.item.washDark)
      bitmap(context, row.item.image, TILE_PX, circle = false)?.let { views.setImageViewBitmap(ROW_TILE[i], it) }
      views.setContentDescription(ROW_BODY[i], "${row.item.title}, ${row.dueLabel(s)}")
      views.setOnClickPendingIntent(ROW_BODY[i], link(context, s.taskLink(row.item)))
    }
    return views
  }

  // MARK: Next care

  private fun next(context: Context, day: CareDay, options: Bundle): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.petto_widget_next)
    val paint = Painter(context, views, snapshotOf(day))
    paint.frame()

    signedOut(day)?.let { s ->
      signIn(context, views, paint, s, options, split = false, defaultWidthDp = 110, defaultHeightDp = 110)
      return views
    }

    if (day is CareDay.Loading) {
      skeleton(context, views, paint, day, options, defaultWidthDp = 110, defaultHeightDp = 110) { s, avatar ->
        s.next(avatar)
      }
      return views
    }

    avatar(context, views, paint, snapshotOf(day))

    if (day !is CareDay.Ready) {
      views.setViewVisibility(R.id.next_body, View.GONE)
      message(context, views, paint, day)
      return views
    }

    val s = day.snapshot
    val next = day.next
    paint.text(R.id.next_label) { it.textSecondary }
    paint.text(R.id.next_title) { it.textPrimary }
    if (next == null) {
      views.setTextViewText(R.id.next_label, s.petName ?: "")
      views.setTextViewText(R.id.next_title, s.string(if (day.total > 0) "allDone" else "nothingToday"))
      views.setViewVisibility(R.id.next_time, View.GONE)
      return views
    }

    views.setTextViewText(R.id.next_label, s.string(if (day.anyPending) "waitingToSync" else "next"))
    views.setTextViewText(R.id.next_title, next.item.title)
    views.setTextViewText(R.id.next_time, next.dueLabel(s))
    paint.text(R.id.next_time) { if (next.isOverdue) it.danger else it.textSecondary }
    views.setOnClickPendingIntent(R.id.root, link(context, s.taskLink(next.item)))
    // Today's (and overdue ones) can be ticked here; a later day's opens the app.
    if (day.nextIsToday) {
      views.setViewVisibility(R.id.next_check, View.VISIBLE)
      check(context, views, paint, R.id.next_check, R.id.next_check_circle, R.id.next_check_tick, next)
    }
    return views
  }

  // MARK: Signed out

  /** The snapshot when nobody is signed in (also once it's old: it stays true). */
  private fun signedOut(day: CareDay): Snapshot? =
    (day as? CareDay.Message)?.snapshot?.takeIf { it.state == "signedOut" }

  /**
   * The sign-in screen's photo with an invitation and a Sign in button; the
   * whole widget opens the app (the root's link, set by Painter.frame). Daily
   * care puts the photo beside the text (`split`), Next care behind it.
   */
  private fun signIn(
    context: Context,
    views: RemoteViews,
    paint: Painter,
    s: Snapshot,
    options: Bundle,
    split: Boolean,
    defaultWidthDp: Int,
    defaultHeightDp: Int,
  ) {
    views.setViewVisibility(R.id.content, View.GONE)
    views.setViewVisibility(R.id.signin, View.VISIBLE)

    // Portrait: the width is the smallest the launcher gives it, the height the largest.
    val widthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH).takeIf { it > 0 } ?: defaultWidthDp
    val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT).takeIf { it > 0 } ?: defaultHeightDp
    val photoWidthDp = if (split) widthDp * 0.52f else widthDp.toFloat()
    backdrop(context, s.backdrop, photoWidthDp, heightDp.toFloat(), roundStartOnly = split, rtl = s.rtl)
      ?.let { views.setImageViewBitmap(R.id.signin_photo, it) }

    if (split) views.setImageViewResource(R.id.signin_fade, if (s.rtl) R.drawable.petto_widget_fade_start else R.drawable.petto_widget_fade_end)
    paint.tint(R.id.signin_fade) { it.background }

    val title = s.string("signInTitle").ifEmpty { s.message ?: "" }
    views.setTextViewText(R.id.signin_title, title)
    paint.text(R.id.signin_title) { it.textPrimary }
    val logo = bitmap(context, s.logo, 72, circle = false)
    if (logo != null) views.setImageViewBitmap(R.id.signin_logo, logo)
    else views.setViewVisibility(R.id.signin_logo, View.GONE)
    if (split) {
      paint.text(R.id.signin_eyebrow) { it.primary }
      views.setTextViewText(R.id.signin_body, s.string("signInBody"))
      paint.text(R.id.signin_body) { it.textSecondary }
      // Kept simple: the line about what's inside only when the widget is tall enough for it.
      views.setViewVisibility(R.id.signin_body, if (heightDp >= 180) View.VISIBLE else View.GONE)
    }

    views.setTextViewText(R.id.signin_button_label, s.string("signInAction").ifEmpty { s.string("openHome") })
    paint.tint(R.id.signin_button_bg) { it.primary }
    paint.text(R.id.signin_button_label) { it.onPrimary }
    paint.tint(R.id.signin_button_arrow) { it.onPrimary }
    views.setContentDescription(R.id.signin, "$title. ${s.string("signInAction")}")
  }

  /**
   * The photo cropped to its box, at most 640 px wide, with the widget's
   * rounded corners on its outer edge (or all round, behind Next care).
   */
  private fun backdrop(
    context: Context,
    name: String?,
    boxWidthDp: Float,
    boxHeightDp: Float,
    roundStartOnly: Boolean,
    rtl: Boolean,
  ): Bitmap? {
    if (name == null || name.contains('/')) return null
    val file = File(WidgetStore.imagesDir(context), name)
    if (!file.exists()) return null
    return try {
      val source = BitmapFactory.decodeFile(file.path) ?: return null
      val outW = minOf(640, source.width)
      val outH = maxOf(1, (outW * boxHeightDp / boxWidthDp).toInt())
      // Centre-crop the source to the box's shape.
      val scale = maxOf(outW.toFloat() / source.width, outH.toFloat() / source.height)
      val cropW = (outW / scale).toInt().coerceAtMost(source.width)
      val cropH = (outH / scale).toInt().coerceAtMost(source.height)
      val cropped = Bitmap.createBitmap(source, (source.width - cropW) / 2, (source.height - cropH) / 2, cropW, cropH)
      val scaled = Bitmap.createScaledBitmap(cropped, outW, outH, true)

      val r = 22f * outW / boxWidthDp
      val left = !roundStartOnly || !rtl
      val right = !roundStartOnly || rtl
      val radii = floatArrayOf(
        if (left) r else 0f, if (left) r else 0f,
        if (right) r else 0f, if (right) r else 0f,
        if (right) r else 0f, if (right) r else 0f,
        if (left) r else 0f, if (left) r else 0f,
      )
      val out = Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888)
      val path = Path().apply { addRoundRect(RectF(0f, 0f, outW.toFloat(), outH.toFloat()), radii, Path.Direction.CW) }
      val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = BitmapShader(scaled, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) }
      Canvas(out).drawPath(path, paint)
      out
    } catch (e: Exception) {
      null
    }
  }

  // MARK: Loading

  /**
   * The widget's shape in place of its content, sized to the widget (portrait:
   * its smallest width, its largest height), in the scheme on show. It's on
   * for seconds, so a dark mode switch meanwhile shows on the next redraw.
   */
  private fun skeleton(
    context: Context,
    views: RemoteViews,
    paint: Painter,
    day: CareDay.Loading,
    options: Bundle,
    defaultWidthDp: Int,
    defaultHeightDp: Int,
    draw: (WidgetSkeleton, Bitmap?) -> Unit,
  ) {
    val widthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH).takeIf { it > 0 } ?: defaultWidthDp
    val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT).takeIf { it > 0 } ?: defaultHeightDp
    val skeleton = WidgetSkeleton(
      paint.palette, paint.isDark, day.snapshot.rtl, context.resources.displayMetrics.density, widthDp, heightDp,
    )
    draw(skeleton, bitmap(context, day.snapshot.petImage, AVATAR_PX, circle = true))
    views.setViewVisibility(R.id.content, View.GONE)
    views.setViewVisibility(R.id.skeleton, View.VISIBLE)
    views.setImageViewBitmap(R.id.skeleton, skeleton.bitmap)
    views.setContentDescription(R.id.skeleton, day.text)
  }

  // MARK: Parts

  private fun snapshotOf(day: CareDay): Snapshot? = when (day) {
    is CareDay.Ready -> day.snapshot
    is CareDay.Message -> day.snapshot
    is CareDay.Loading -> day.snapshot
    CareDay.SetUp -> null
  }

  private fun message(context: Context, views: RemoteViews, paint: Painter, day: CareDay) {
    views.setViewVisibility(R.id.message, View.VISIBLE)
    views.setTextViewText(
      R.id.message,
      (day as? CareDay.Message)?.text ?: context.getString(R.string.petto_widget_set_up),
    )
    paint.text(R.id.message) { it.textSecondary }
  }

  private fun avatar(context: Context, views: RemoteViews, paint: Painter, snapshot: Snapshot?) {
    val picture = bitmap(context, snapshot?.petImage, AVATAR_PX, circle = true)
    if (picture != null) {
      views.setImageViewBitmap(R.id.avatar, picture)
    } else {
      views.setImageViewResource(R.id.avatar, R.drawable.petto_widget_ic_paw)
      paint.tint(R.id.avatar) { it.primary }
    }
  }

  private fun iconButton(
    context: Context,
    views: RemoteViews,
    paint: Painter,
    id: Int,
    bg: Int,
    icon: Int,
    url: String,
    label: String,
  ) {
    views.setViewVisibility(id, View.VISIBLE)
    paint.tint(bg) { it.tint }
    paint.tint(icon) { it.primary }
    views.setContentDescription(id, label)
    views.setOnClickPendingIntent(id, link(context, url))
  }

  /** The check circle: empty while open (a button), a tick once done (faded until synced), a dash if skipped. */
  private fun check(context: Context, views: RemoteViews, paint: Painter, button: Int, circle: Int, tick: Int, row: CareRow) {
    views.setContentDescription(button, row.accessibilityLabel)
    val alpha = if (row.isPending) 140 else 255
    views.setInt(circle, "setImageAlpha", alpha)
    views.setInt(tick, "setImageAlpha", alpha)
    when {
      row.isDone -> {
        views.setImageViewResource(circle, R.drawable.petto_widget_circle)
        paint.tint(circle) { it.success }
        views.setImageViewResource(tick, R.drawable.petto_widget_ic_check)
        views.setViewVisibility(tick, View.VISIBLE)
        paint.tint(tick) { it.onPrimary }
      }
      row.isSkipped -> {
        views.setImageViewResource(circle, R.drawable.petto_widget_circle)
        paint.tint(circle) { it.track }
        views.setImageViewResource(tick, R.drawable.petto_widget_ic_minus)
        views.setViewVisibility(tick, View.VISIBLE)
        paint.tint(tick) { it.textSecondary }
      }
      else -> {
        views.setImageViewResource(circle, R.drawable.petto_widget_ring)
        paint.tint(circle) { if (row.isOverdue) it.danger else it.outline }
        views.setViewVisibility(tick, View.GONE)
        views.setOnClickPendingIntent(button, completeIntent(context, row.item.key))
      }
    }
  }

  /** Opens one of the app's screens (src/widgets/links.ts), starting it if it isn't running. */
  private fun link(context: Context, url: String): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  /** Each activity's own intent (its key in the data), so the ticks never share one. */
  private fun completeIntent(context: Context, key: String): PendingIntent {
    val intent = Intent(context, WidgetActionReceiver::class.java)
      .setAction(WidgetActionReceiver.ACTION_COMPLETE)
      .setData(Uri.parse("petto-widget://complete/${Uri.encode(key)}"))
    return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  private fun scheduleNextChange(context: Context, at: Long?) {
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, WidgetActionReceiver::class.java).setAction(WidgetActionReceiver.ACTION_REFRESH)
    val pending = PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    if (at == null) {
      alarms.cancel(pending)
      return
    }
    // Inexact (no permission needed): an activity turns overdue on the widget within minutes.
    alarms.set(AlarmManager.RTC, at, pending)
  }

  /** A picture the app downloaded into the widgets' folder, scaled down (and round for the pet). */
  private fun bitmap(context: Context, name: String?, px: Int, circle: Boolean): Bitmap? {
    if (name == null || name.contains('/')) return null
    val file = File(WidgetStore.imagesDir(context), name)
    if (!file.exists()) return null
    return try {
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(file.path, bounds)
      var sample = 1
      while (bounds.outWidth / (sample * 2) >= px && bounds.outHeight / (sample * 2) >= px) sample *= 2
      val decoded = BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = sample })
        ?: return null
      if (circle) round(decoded, px) else Bitmap.createScaledBitmap(decoded, px, px * decoded.height / maxOf(1, decoded.width), true)
    } catch (e: Exception) {
      null
    }
  }

  private fun round(source: Bitmap, px: Int): Bitmap {
    val side = minOf(source.width, source.height)
    val square = Bitmap.createBitmap(source, (source.width - side) / 2, (source.height - side) / 2, side, side)
    val scaled = Bitmap.createScaledBitmap(square, px, px, true)
    val out = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = BitmapShader(scaled, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) }
    Canvas(out).drawCircle(px / 2f, px / 2f, px / 2f, paint)
    return out
  }

  /** Sets colours from the app's palette for the scheme on show (see the object's comment). */
  private class Painter(context: Context, private val views: RemoteViews, snapshot: Snapshot?) {
    private val light = snapshot?.light ?: resourcePalette(context, night = false)
    private val dark = snapshot?.dark ?: resourcePalette(context, night = true)
    private val rtl = snapshot?.rtl ?: false
    private val forced: Boolean? = when (snapshot?.appearance) {
      "dark" -> true
      "light" -> false
      else -> null
    }
    // The phone's own setting, not the app's (which may follow the owner's pick).
    private val systemDark =
      (Resources.getSystem().configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    private val followsPhone = forced == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
    private val current = if (forced ?: systemDark) dark else light
    /** The palette on show now, for what's drawn into a picture (the skeleton). */
    val palette: Palette get() = current
    val isDark: Boolean get() = current === dark
    private val homeLink = snapshot?.homeLink

    fun frame() {
      tint(R.id.background) { it.background }
      views.setInt(R.id.root, "setLayoutDirection", if (rtl) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR)
      homeLink?.let { views.setOnClickPendingIntent(R.id.root, linkFor(it)) }
    }

    fun text(id: Int, pick: (Palette) -> Int) = pair(id, "setTextColor", pick(light), pick(dark))

    fun tint(id: Int, pick: (Palette) -> Int) = pair(id, "setColorFilter", pick(light), pick(dark))

    fun pair(id: Int, method: String, lightColor: Int, darkColor: Int) {
      if (followsPhone && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        views.setColorInt(id, method, lightColor, darkColor)
      } else {
        views.setInt(id, method, if (current === dark) darkColor else lightColor)
      }
    }

    /** A tint list (the progress bar); Android 12+ only, before which the layout's colours stay. */
    fun tintList(id: Int, method: String, pick: (Palette) -> Int) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
      if (followsPhone) {
        views.setColorStateList(id, method, ColorStateList.valueOf(pick(light)), ColorStateList.valueOf(pick(dark)))
      } else {
        views.setColorStateList(id, method, ColorStateList.valueOf(pick(current)))
      }
    }

    private val appContext = context.applicationContext

    private fun linkFor(url: String): PendingIntent {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        .setPackage(appContext.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      return PendingIntent.getActivity(appContext, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    companion object {
      /** Before the app has written its palette: the layout's own colours (res/values*). */
      fun resourcePalette(context: Context, night: Boolean): Palette {
        val config = Configuration(context.resources.configuration).apply {
          uiMode = (uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or
            (if (night) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO)
        }
        val themed = context.createConfigurationContext(config)
        fun hex(id: Int) = String.format("#%06X", 0xFFFFFF and themed.getColor(id))
        return Palette(
          JSONObject()
            .put("background", hex(R.color.petto_widget_background))
            .put("textPrimary", hex(R.color.petto_widget_text_primary))
            .put("textSecondary", hex(R.color.petto_widget_text_secondary))
            .put("primary", hex(R.color.petto_widget_primary))
            .put("track", hex(R.color.petto_widget_track))
            .put("outline", hex(R.color.petto_widget_outline))
            .put("tint", hex(R.color.petto_widget_background)),
        )
      }
    }
  }
}
