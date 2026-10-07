import UniformTypeIdentifiers
import UserNotifications

/// Attaches the picture a push names in `richContent.image` (the pet's photo or
/// avatar on a care reminder), so it shows beside the text and large on long-press.
/// A push without one, or whose picture can't be fetched in time, shows as sent.
class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var bestAttemptContent: UNMutableNotificationContent?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    self.contentHandler = contentHandler
    guard let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
      contentHandler(request.content)
      return
    }
    bestAttemptContent = content

    guard let url = Self.imageUrl(in: content.userInfo) else {
      contentHandler(content)
      return
    }
    URLSession.shared.downloadTask(with: url) { location, response, _ in
      if let location, let attachment = Self.attachment(from: location, response: response) {
        content.attachments = [attachment]
      }
      contentHandler(content)
    }.resume()
  }

  /// iOS stops the extension after about 30 seconds; the reminder still shows, without its picture.
  override func serviceExtensionTimeWillExpire() {
    if let contentHandler, let bestAttemptContent {
      contentHandler(bestAttemptContent)
    }
  }

  /// Expo's push service puts `richContent` under `body._richContent`.
  private static func imageUrl(in userInfo: [AnyHashable: Any]) -> URL? {
    let body = userInfo["body"] as? [String: Any]
    let richContent = body?["_richContent"] as? [String: Any] ?? userInfo["_richContent"] as? [String: Any]
    guard let image = richContent?["image"] as? String else { return nil }
    return URL(string: image)
  }

  /// iOS tells an attachment's type from its file extension, so the download is renamed to match.
  private static func attachment(from location: URL, response: URLResponse?) -> UNNotificationAttachment? {
    let type = response?.mimeType.flatMap { UTType(mimeType: $0) } ?? .jpeg
    let ext = type.preferredFilenameExtension ?? "jpg"
    let file = FileManager.default.temporaryDirectory
      .appendingPathComponent(UUID().uuidString)
      .appendingPathExtension(ext)
    do {
      try FileManager.default.moveItem(at: location, to: file)
      return try UNNotificationAttachment(identifier: "pet-picture", url: file, options: nil)
    } catch {
      return nil
    }
  }
}
