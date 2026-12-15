import ExpoModulesCore
import AVKit

public final class LumaVideoModule: Module {
  private let queue = DispatchQueue(label: "app.luma.render", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("LumaVideo")
    AsyncFunction("render") { (scene: String, promise: Promise) in
      self.queue.async {
        do {
          let url = try Movie.render(scene)
          promise.resolve(url.absoluteString)
        } catch {
          promise.reject(error)
        }
      }
    }
    AsyncFunction("preview") { (url: URL, promise: Promise) in
      guard let controller = self.appContext?.utilities?.currentViewController(),
            url.isFileURL, url.pathExtension == "mp4",
            url.lastPathComponent.hasPrefix("luma-"),
            FileManager.default.fileExists(atPath: url.path) else {
        promise.reject("PREVIEW", "Cannot open movie")
        return
      }
      let player = AVPlayerViewController()
      player.player = AVPlayer(url: url)
      controller.present(player, animated: true) {
        player.player?.play()
        promise.resolve(nil)
      }
    }.runOnQueue(.main)
  }
}
