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
