package expo.modules.pettowidgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.notifications.service.NotificationsService

/** Daily care: the day's checklist. */
class DailyCareWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) =
    WidgetRenderer.updateAll(context)

  // Resized: the rows that fit change.
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
    WidgetRenderer.updateAll(context)
}

/** Next care: what the pet needs next. */
class NextCareWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) =
    WidgetRenderer.updateAll(context)
}

/**
 * A tick on a widget, and the widgets' own clock (an activity turning overdue,
 * a new day). Runs in the app's process, with or without the app open: the
 * tick is saved for the app (WidgetStore.recordCompletion), the activity's
 * reminders still waiting on the phone are taken off, and the app, if it's
 * running, takes the tick in and sends it straight away.
 */
class WidgetActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      ACTION_COMPLETE -> {
        val key = intent.data?.lastPathSegment ?: return
        val item = WidgetStore.recordCompletion(context, key)
        WidgetRenderer.updateAll(context)
        if (item != null) {
          cancelReminders(context, item)
          PettoWidgetsModule.notifyTap()
        }
      }
      ACTION_REFRESH -> WidgetRenderer.updateAll(context)
    }
  }

  /** The same ids the app gives them (src/utils/local-reminders.ts, localReminderId). */
  private fun cancelReminders(context: Context, item: Item) {
    val ids = listOf("due", "heads-up").map { "petto-care:${item.planId}:${item.date}:${item.time}:$it" }
    try {
      NotificationsService.removeScheduledNotifications(context, ids)
      NotificationsService.dismiss(context, ids.toTypedArray())
    } catch (e: Throwable) {
      // The app cancels them when it next schedules the reminders.
    }
  }

  companion object {
    const val ACTION_COMPLETE = "expo.modules.pettowidgets.COMPLETE"
    const val ACTION_REFRESH = "expo.modules.pettowidgets.REFRESH"
  }
}
