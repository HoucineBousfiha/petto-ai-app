package expo.modules.pettowidgets

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

// What the app last wrote for the widgets (src/widgets/snapshot.ts), and the
// ticks made on them (src/widgets/taps.ts), in the app's files. The widgets
// decide nothing about care: they pick the entry for the time and show their
// own ticks as done until the app takes them in. The same folder and file
// names as the iOS widget (targets/petto-widget/WidgetStore.swift).

/** The snapshot shape these widgets read; another shows the set-up message. */
const val SNAPSHOT_VERSION = 1

class Palette(json: JSONObject) {
  val background = color(json, "background")
  val card = color(json, "card")
  val primary = color(json, "primary")
  val primarySoft = color(json, "primarySoft")
  val onPrimary = color(json, "onPrimary")
  val success = color(json, "success")
  val textPrimary = color(json, "textPrimary")
  val textSecondary = color(json, "textSecondary")
  val textMuted = color(json, "textMuted")
  val outline = color(json, "outline")
  val track = color(json, "track")
  val danger = color(json, "danger")
  val tint = color(json, "tint")

  companion object {
    fun color(json: JSONObject, key: String): Int =
      try {
        android.graphics.Color.parseColor(json.optString(key, "#000000"))
      } catch (e: IllegalArgumentException) {
        android.graphics.Color.BLACK
      }
  }
}

class Item(json: JSONObject) {
  val key: String = json.getString("key")
  val petId: String = json.getString("petId")
  val planId: String = json.getString("planId")
  val date: String = json.getString("date")
  val time: String = json.getString("time")
  val title: String = json.getString("title")
  val status: String = json.getString("status")
  val pending: Boolean = json.optBoolean("pending")
  val image: String? = json.optStringOrNull("image")
  val washLight: Int = Palette.color(json.getJSONObject("wash"), "light")
  val washDark: Int = Palette.color(json.getJSONObject("wash"), "dark")
  private val a11y = json.getJSONObject("a11y")
  val a11yOpen: String = a11y.getString("open")
  val a11yDone: String = a11y.getString("done")
  val a11yDonePending: String = a11y.getString("donePending")
  val a11ySkipped: String = a11y.getString("skipped")
}

class Row(json: JSONObject) {
  val key: String = json.getString("key")
  val group: String = json.getString("group")
  val label: String = json.getString("label")
  val counts: String = json.getString("counts")
}

class Entry(json: JSONObject) {
  val at: Long = json.getLong("at")
  val rows: List<Row> = json.getJSONArray("rows").objects().map(::Row)
  val upcoming: Row? = json.optJSONObject("upcoming")?.let(::Row)
  private val progress = json.getJSONObject("progress")
  fun progress(done: Int, total: Int): String? = progress.optStringOrNull("$done/$total")
}

class Snapshot(json: JSONObject) {
  val generatedAt: Long = json.getLong("generatedAt")
  val staleAt: Long = json.getLong("staleAt")
  val state: String = json.getString("state")
  val userId: String? = json.optStringOrNull("userId")
  val rtl: Boolean = json.optBoolean("rtl")
  val appearance: String = json.optString("appearance", "system")
  val petName: String? = json.optJSONObject("pet")?.optStringOrNull("name")
  val petImage: String? = json.optJSONObject("pet")?.optStringOrNull("image")
  /** The sign-in screen's photo, behind the signed-out widget. */
  val backdrop: String? = json.optStringOrNull("backdrop")
  /** The app's logo, beside "PETTO" on the signed-out widget. */
  val logo: String? = json.optStringOrNull("logo")
  val items: Map<String, Item> = json.getJSONArray("items").objects().map(::Item).associateBy { it.key }
  val entries: List<Entry> = json.getJSONArray("entries").objects().map(::Entry)
  private val strings = json.getJSONObject("strings")
  fun string(key: String): String = strings.optString(key, "")
  val message: String? = strings.optStringOrNull("message")
  val light = Palette(json.getJSONObject("colors").getJSONObject("light"))
  val dark = Palette(json.getJSONObject("colors").getJSONObject("dark"))
  private val links = json.getJSONObject("links")
  val homeLink: String = links.getString("home")
  val petsLink: String = links.getString("pets")
  val assistantLink: String = links.getString("assistant")

  fun taskLink(item: Item): String {
    fun enc(s: String) = android.net.Uri.encode(s)
    return links.getString("task")
      .replace("{petId}", enc(item.petId))
      .replace("{planId}", enc(item.planId))
      .replace("{date}", enc(item.date))
      .replace("{time}", enc(item.time))
  }
}

object WidgetStore {
  fun directory(context: Context): File = File(context.filesDir, "petto-widget").apply { mkdirs() }
  private fun tapsDir(context: Context) = File(directory(context), "taps").apply { mkdirs() }
  fun imagesDir(context: Context) = File(directory(context), "images").apply { mkdirs() }

  fun snapshot(context: Context): Snapshot? =
    try {
      val file = File(directory(context), "snapshot.json")
      if (!file.exists()) null
      else {
        val json = JSONObject(file.readText())
        if (json.optInt("version") != SNAPSHOT_VERSION) null else Snapshot(json)
      }
    } catch (e: Exception) {
      null
    }

  /** Written to a temporary file and renamed into place, so a widget never reads half of it. */
  fun writeAtomically(file: File, text: String) {
    val tmp = File(file.parentFile, "${file.name}.tmp")
    tmp.writeText(text)
    if (!tmp.renameTo(file)) {
      file.delete()
      tmp.renameTo(file)
    }
  }

  fun writeSnapshot(context: Context, json: String) =
    writeAtomically(File(directory(context), "snapshot.json"), json)

  fun readTaps(context: Context): List<Pair<String, String>> =
    tapsDir(context).listFiles { f -> f.isFile && f.name.endsWith(".json") }
      ?.mapNotNull { f -> try { f.name to f.readText() } catch (e: Exception) { null } }
      ?: emptyList()

  fun removeTaps(context: Context, names: List<String>) {
    val dir = tapsDir(context)
    // Only plain file names: nothing outside the taps folder can be named.
    for (name in names) if (!name.contains('/') && name.endsWith(".json")) File(dir, name).delete()
  }

  /** The activities ticked on a widget for this account, not yet taken in by the app. */
  fun tappedKeys(context: Context, userId: String?): Set<String> {
    if (userId == null) return emptySet()
    return readTaps(context).mapNotNull { (_, text) ->
      try {
        val tap = JSONObject(text)
        if (tap.optString("userId") != userId) null
        else "${tap.getString("planId")}|${tap.getString("date")}|${tap.getString("time")}"
      } catch (e: Exception) {
        null
      }
    }.toSet()
  }

  /** Saves a tick on an open activity of the pet on show, once. The item it was, or null. */
  fun recordCompletion(context: Context, key: String): Item? {
    val snapshot = snapshot(context) ?: return null
    val userId = snapshot.userId ?: return null
    if (snapshot.state != "ready") return null
    val item = snapshot.items[key] ?: return null
    if (item.status != "open" || tappedKeys(context, userId).contains(key)) return null

    val id = UUID.randomUUID().toString()
    val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
      timeZone = TimeZone.getTimeZone("UTC")
    }
    val tap = JSONObject()
      .put("id", id)
      .put("userId", userId)
      .put("petId", item.petId)
      .put("planId", item.planId)
      .put("date", item.date)
      .put("time", item.time)
      .put("action", "completed")
      .put("recordedAt", iso.format(Date()))
    return try {
      writeAtomically(File(tapsDir(context), "$id.json"), tap.toString())
      item
    } catch (e: Exception) {
      null
    }
  }
}

private fun JSONObject.optStringOrNull(key: String): String? =
  if (isNull(key) || !has(key)) null else optString(key).takeIf { it.isNotEmpty() }

private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
