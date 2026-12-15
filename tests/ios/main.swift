import Foundation
import AVFoundation

let source = try String(contentsOfFile:"tests/movie.json",encoding:.utf8)
let url = try Movie.render(source)
let asset = AVURLAsset(url:url)
guard let track = asset.tracks(withMediaType:.video).first,
      track.naturalSize == CGSize(width:720,height:1280),
      abs(asset.duration.seconds - 6) < 0.05,
      track.nominalFrameRate == 24 else { fatalError("Unexpected video format") }
try FileManager.default.copyItem(at:url,to:URL(fileURLWithPath:"Luma-demo.mp4"))
let sample = URL(fileURLWithPath:"assets/example.png")
let portrait = try Movie.fit(sample,ratio:"9:16")
let clip = try Movie.animate(portrait,seconds:3,effect:"snow")
let animated = AVURLAsset(url:clip)
guard abs(animated.duration.seconds-3)<0.05 else { fatalError("Photo duration") }
let extended = try Movie.render(source,seconds:10)
guard abs(AVURLAsset(url:extended).duration.seconds-10)<0.05 else { fatalError("Video duration") }
