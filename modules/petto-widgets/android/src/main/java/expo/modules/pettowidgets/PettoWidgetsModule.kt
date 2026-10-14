package expo.modules.pettowidgets

import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

// The app's side of the home screen widgets. The app writes `snapshot.json`
// (what they show, from src/widgets/snapshot.ts) and its pictures under
// `images/` in the widgets' folder; a tick on a widget saves a file of its own
// under `taps/`, which the app reads, queues and removes (src/widgets/taps.ts).
class PettoWidgetsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  @Volatile private var observing = false

  override fun definition() = ModuleDefinition {
    Name("PettoWidgets")

    Events("onWidgetTap")

    Constants {
      mapOf("directory" to appContext.reactContext?.let { "${Uri.fromFile(WidgetStore.directory(it))}/" })
    }

    Function("setSnapshot") { json: String ->
      WidgetStore.writeSnapshot(context, json)
      WidgetRenderer.updateAll(context)
    }

    Function("readTaps") {
      WidgetStore.readTaps(context).map { (name, json) -> mapOf("name" to name, "json" to json) }
    }

    Function("removeTaps") { names: List<String> ->
      WidgetStore.removeTaps(context, names)
      WidgetRenderer.updateAll(context)
    }

    OnCreate {
      current = WeakReference(this@PettoWidgetsModule)
    }

    OnStartObserving("onWidgetTap") {
      observing = true
    }

    OnStopObserving("onWidgetTap") {
      observing = false
    }
  }

  companion object {
    @Volatile private var current: WeakReference<PettoWidgetsModule>? = null

    /** Tells the running app a widget was ticked, so it sends the tick straight away. */
    fun notifyTap() {
      val module = current?.get() ?: return
      if (module.observing) module.sendEvent("onWidgetTap", emptyMap<String, Any?>())
    }
  }
}
