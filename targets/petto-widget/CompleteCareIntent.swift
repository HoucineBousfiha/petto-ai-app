import AppIntents
import WidgetKit

/**
 * The tick beside an activity. Runs in the widget, with or without the app:
 * it saves the tick (WidgetStore.recordCompletion) and WidgetKit redraws the
 * widget. The app sends it to the server the next time it runs.
 */
struct CompleteCareIntent: AppIntent {
  static let title: LocalizedStringResource = "Mark a care activity as done"
  static let isDiscoverable = false

  @Parameter(title: "Activity")
  var key: String

  init() {}

  init(key: String) {
    self.key = key
  }

  func perform() async throws -> some IntentResult {
    WidgetStore.recordCompletion(key: key)
    return .result()
  }
}
