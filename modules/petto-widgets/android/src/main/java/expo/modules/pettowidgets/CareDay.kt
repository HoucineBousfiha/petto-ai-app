package expo.modules.pettowidgets

/** One activity as a widget draws it, the widget's own unsent ticks applied. */
class CareRow(val item: Item, val row: Row, val tapped: Boolean) {
  val isDone get() = tapped || item.status == "completed"
  val isSkipped get() = !tapped && item.status == "skipped"
  val isOpen get() = !isDone && !isSkipped
  /** Not on the server yet: ticked here, or still in the app's offline queue. */
  val isPending get() = tapped || (item.pending && !isOpen)
  val isOverdue get() = row.group == "overdue" && isOpen

  val accessibilityLabel: String
    get() = when {
      isSkipped -> item.a11ySkipped
      isDone -> if (isPending) item.a11yDonePending else item.a11yDone
      else -> "${item.a11yOpen}, ${row.label}"
    }

  /** "Overdue · Yesterday, 9:00 AM": said in words too, not only in red. */
  fun dueLabel(snapshot: Snapshot) =
    if (isOverdue) "${snapshot.string("overdue")} · ${row.label}" else row.label
}

/** What a widget shows now: a message, or the day. Mirrors CareDay in the iOS widget. */
sealed class CareDay {
  /** Nothing from the app yet, or from an older one. */
  object SetUp : CareDay()

  /** Signed out, no pet, not loaded, or out of date. */
  class Message(val snapshot: Snapshot, val text: String) : CareDay()

  /** Another account or pet is on its way from the app: a skeleton, `text` for TalkBack. */
  class Loading(val snapshot: Snapshot, val text: String) : CareDay()

  class Ready(
    val snapshot: Snapshot,
    /** Open first (overdue, then today's), then done and skipped. */
    val rows: List<CareRow>,
    val done: Int,
    val total: Int,
    val progress: String?,
    /** The first open activity today, else the first one after today. */
    val next: CareRow?,
    /** Whether `next` is one of today's (or overdue), so it can be ticked here. */
    val nextIsToday: Boolean,
    val anyPending: Boolean,
  ) : CareDay()

  companion object {
    fun at(snapshot: Snapshot?, tapped: Set<String>, now: Long): CareDay {
      if (snapshot == null) return SetUp
      if (now >= snapshot.staleAt) return Message(snapshot, snapshot.string("stale"))
      // The app writes the day the moment it's in; if it never does, the stale message follows.
      if (snapshot.state == "loading") return Loading(snapshot, snapshot.message ?: "")
      if (snapshot.state != "ready" || snapshot.entries.isEmpty()) {
        return Message(snapshot, snapshot.message ?: snapshot.string("stale"))
      }
      val entry = snapshot.entries.lastOrNull { it.at <= now } ?: snapshot.entries.first()
      val all = entry.rows.mapNotNull { row ->
        snapshot.items[row.key]?.let { CareRow(it, row, tapped.contains(row.key) && it.status == "open") }
      }
      val rows = all.filter { it.isOpen } + all.filter { !it.isOpen }

      // As Home counts (snapshot.ts, WidgetRow.counts).
      val counted = all.filter { it.row.counts == "always" || (it.row.counts == "whenDone" && it.isDone) }
      val done = counted.count { it.isDone && !it.isSkipped }
      val total = counted.size

      val todayNext = rows.firstOrNull { it.isOpen }
      val upcoming = entry.upcoming?.let { row ->
        snapshot.items[row.key]?.let { CareRow(it, row, tapped.contains(row.key)) }
      }?.takeIf { it.isOpen }
      return Ready(
        snapshot = snapshot,
        rows = rows,
        done = done,
        total = total,
        progress = if (total > 0) entry.progress(done, total) else null,
        next = todayNext ?: upcoming,
        nextIsToday = todayNext != null,
        anyPending = all.any { it.isPending },
      )
    }

    /** When what the widgets show next changes by itself: the next entry, or going stale. */
    fun nextChange(snapshot: Snapshot?, now: Long): Long? {
      if (snapshot == null || now >= snapshot.staleAt) return null
      val nextEntry = snapshot.entries.firstOrNull { it.at > now }?.at
      return nextEntry?.coerceAtMost(snapshot.staleAt) ?: snapshot.staleAt
    }
  }
}
