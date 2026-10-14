import SwiftUI
import WidgetKit

@main
struct PettoWidgetBundle: WidgetBundle {
  var body: some Widget {
    DailyCareWidget()
    NextCareWidget()
  }
}
