import Foundation
import CoreGraphics
import AVFoundation

private enum MovieError: Error { case scene, frame, encoder, timeout }

private func color(_ hex: String, _ opacity: CGFloat = 1) throws -> CGColor {
  guard hex.count == 7, let n = UInt32(hex.dropFirst(), radix: 16) else { throw MovieError.scene }
  return CGColor(red: CGFloat(n >> 16) / 255, green: CGFloat((n >> 8) & 255) / 255,
                 blue: CGFloat(n & 255) / 255, alpha: opacity)
}

private struct Scene: Decodable {
  struct Shape: Decodable {
    let fill: String
    let alpha: CGFloat?
    let oval: [CGFloat]?
    let path: [[CGFloat]]?

    func outline() throws -> CGPath {
      if let o = oval, o.count == 4 {
        return CGPath(ellipseIn: CGRect(x:o[0]-o[2], y:o[1]-o[3], width:2*o[2], height:2*o[3]), transform:nil)
      }
      guard let points = path, let start = points.first, start.count == 2 else { throw MovieError.scene }
      let line = CGMutablePath()
      line.move(to: CGPoint(x:start[0], y:start[1]))
      for v in points.dropFirst() {
        func point(_ i:Int) -> CGPoint { CGPoint(x:v[i], y:v[i+1]) }
        switch v.count {
        case 2: line.addLine(to:point(0))
        case 4: line.addQuadCurve(to:point(2), control:point(0))
        case 6: line.addCurve(to:point(4), control1:point(0), control2:point(2))
        default: throw MovieError.scene
        }
      }
      line.closeSubpath()
      return line
    }
  }
  struct Layer: Decodable {
    let keys: [[CGFloat]]
    let shapes: [Shape]
  }
  let sky: [String]
  let layers: [Layer]
}

private struct Track {
  let keys: [[CGFloat]]
  let paths: [(CGColor, CGPath)]
  init(_ layer: Scene.Layer) throws {
    guard !layer.keys.isEmpty, layer.keys.allSatisfy({ $0.count == 5 }) else { throw MovieError.scene }
    keys = layer.keys
    paths = try layer.shapes.map { (try color($0.fill, $0.alpha ?? 1), try $0.outline()) }
  }

  func draw(_ c: CGContext, _ t: CGFloat) {
    let p = t * CGFloat(keys.count - 1)
    let i = Int(p)
    let u = p - CGFloat(i)
    func value(_ k: Int) -> CGFloat {
      let a = keys[max(0,i-1)][k], b = keys[i][k]
      let d = keys[min(i+1,keys.count-1)][k], e = keys[min(i+2,keys.count-1)][k]
      let v = (d-a)/2, w = (e-b)/2
      let curve = 2*(b-d)+v+w
      let bend = 3*(d-b)-2*v-w
      return b + u*(v + u*(bend + u*curve))
    }
    let scale = max(0,value(2))
    if scale == 0 { return }
    c.saveGState()
    c.translateBy(x:value(0), y:value(1))
    c.rotate(by:value(3) * .pi / 180)
    c.scaleBy(x:scale,y:scale)
    c.setAlpha(min(1,max(0,value(4))))
    for (fill,path) in paths {
      c.setFillColor(fill)
      c.addPath(path)
      c.fillPath()
    }
    c.restoreGState()
  }
}

enum Movie {
  static func render(_ json:String) throws -> URL {
    let scene = try JSONDecoder().decode(Scene.self, from:Data(json.utf8))
    let tracks = try scene.layers.map { try Track($0) }
    let rgb = CGColorSpaceCreateDeviceRGB()
    let colors = try scene.sky.map { try color($0) }
    guard colors.count == 2, !tracks.isEmpty,
          let gradient = CGGradient(colorsSpace:rgb, colors:colors as CFArray, locations:nil) else { throw MovieError.scene }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("luma-" + UUID().uuidString + ".mp4")
    let writer = try AVAssetWriter(outputURL:url, fileType:.mp4)
    defer {
      if writer.status == .writing { writer.cancelWriting() }
      if writer.status != .completed { try? FileManager.default.removeItem(at:url) }
    }
    let width = 720, height = 1280, count = 144
    let input = AVAssetWriterInput(mediaType:.video, outputSettings:[
      AVVideoCodecKey:AVVideoCodecType.h264, AVVideoWidthKey:width, AVVideoHeightKey:height,
      AVVideoCompressionPropertiesKey:[AVVideoAverageBitRateKey:4_000_000,AVVideoMaxKeyFrameIntervalKey:24]
    ])
    input.expectsMediaDataInRealTime = false
    let adapter = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput:input, sourcePixelBufferAttributes:[
      kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String:width,kCVPixelBufferHeightKey as String:height,
      kCVPixelBufferCGImageCompatibilityKey as String:true,kCVPixelBufferCGBitmapContextCompatibilityKey as String:true
    ])
    guard writer.canAdd(input) else { throw MovieError.encoder }
    writer.add(input)
    guard writer.startWriting() else { throw MovieError.encoder }
    writer.startSession(atSourceTime:.zero)
    guard let pool = adapter.pixelBufferPool else { throw MovieError.frame }
    let flags = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
    for i in 0..<count {
      let deadline = Date().addingTimeInterval(10)
      while !input.isReadyForMoreMediaData {
        guard writer.status == .writing, Date() < deadline else { throw MovieError.timeout }
        Thread.sleep(forTimeInterval:0.005)
      }
      try autoreleasepool {
        var pixel: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(nil,pool,&pixel) == kCVReturnSuccess, let buffer = pixel else { throw MovieError.frame }
        guard CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess else { throw MovieError.frame }
        do {
          defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
          guard let c = CGContext(data:CVPixelBufferGetBaseAddress(buffer),width:width,height:height,bitsPerComponent:8,bytesPerRow:CVPixelBufferGetBytesPerRow(buffer),space:rgb,bitmapInfo:flags) else { throw MovieError.frame }
          c.translateBy(x:0,y:CGFloat(height))
          c.scaleBy(x:1,y:-1)
          c.drawLinearGradient(gradient,start:.zero,end:CGPoint(x:0,y:CGFloat(height)),options:[])
          let t = CGFloat(i)/CGFloat(count-1)
          for layer in tracks { layer.draw(c,t) }
        }
        guard adapter.append(buffer,withPresentationTime:CMTime(value:Int64(i),timescale:24)) else { throw MovieError.encoder }
      }
    }
    input.markAsFinished()
    writer.endSession(atSourceTime:CMTime(value:6,timescale:1))
    let done = DispatchSemaphore(value:0)
    writer.finishWriting { done.signal() }
    guard done.wait(timeout:.now()+30) == .success, writer.status == .completed else { throw MovieError.encoder }
    return url
  }
}
