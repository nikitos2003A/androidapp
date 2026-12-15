import Foundation
import CoreGraphics
import AVFoundation
import ImageIO
import CoreImage
#if os(iOS)
import Vision
#endif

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
  static func render(_ json:String, seconds:Int = 6) throws -> URL {
    let scene = try JSONDecoder().decode(Scene.self, from:Data(json.utf8))
    let tracks = try scene.layers.map { try Track($0) }
    let rgb = CGColorSpaceCreateDeviceRGB()
    let colors = try scene.sky.map { try color($0) }
    guard colors.count == 2, !tracks.isEmpty,
          let gradient = CGGradient(colorsSpace:rgb, colors:colors as CFArray, locations:nil) else { throw MovieError.scene }
    return try encode(seconds:seconds,width:720,height:1280) { c,t in
      c.translateBy(x:0,y:1280)
      c.scaleBy(x:1,y:-1)
      c.drawLinearGradient(gradient,start:.zero,end:CGPoint(x:0,y:1280),options:[])
      for layer in tracks { layer.draw(c,t) }
    }
  }

  private static func encode(seconds:Int,width:Int,height:Int,draw:(CGContext,CGFloat)->Void) throws -> URL {
    guard [3,6,10].contains(seconds) else { throw MovieError.scene }
    let rgb = CGColorSpaceCreateDeviceRGB()
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("luma-" + UUID().uuidString + ".mp4")
    let writer = try AVAssetWriter(outputURL:url, fileType:.mp4)
    defer {
      if writer.status == .writing { writer.cancelWriting() }
      if writer.status != .completed { try? FileManager.default.removeItem(at:url) }
    }
    let count = 24 * seconds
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
          draw(c,CGFloat(i)/CGFloat(count-1))
        }
        guard adapter.append(buffer,withPresentationTime:CMTime(value:Int64(i),timescale:24)) else { throw MovieError.encoder }
      }
    }
    input.markAsFinished()
    writer.endSession(atSourceTime:CMTime(value:Int64(seconds),timescale:1))
    let done = DispatchSemaphore(value:0)
    writer.finishWriting { done.signal() }
    guard done.wait(timeout:.now()+30) == .success, writer.status == .completed else { throw MovieError.encoder }
    return url
  }
}

extension Movie {
  private static func image(_ url:URL, limit:Int) throws -> CGImage {
    let opts:[CFString:Any] = [kCGImageSourceCreateThumbnailFromImageAlways:true,
      kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceThumbnailMaxPixelSize:limit,
      kCGImageSourceShouldCacheImmediately:true]
    guard url.isFileURL, let src = CGImageSourceCreateWithURL(url as CFURL,nil),
          let photo = CGImageSourceCreateThumbnailAtIndex(src,0,opts as CFDictionary) else { throw MovieError.scene }
    return photo
  }

  static func fit(_ url:URL, ratio:String) throws -> URL {
    let parts = ratio.split(separator:":").compactMap { Int($0) }
    guard parts.count == 2, parts.allSatisfy({ (1...16).contains($0) }) else { throw MovieError.scene }
    let photo = try image(url,limit:4096)
    let unit = min(photo.width/parts[0],photo.height/parts[1])
    let w = parts[0]*unit, h = parts[1]*unit
    let rect = CGRect(x:(photo.width-w)/2,y:(photo.height-h)/2,width:w,height:h)
    let out = FileManager.default.temporaryDirectory.appendingPathComponent("luma-" + UUID().uuidString + ".png")
    guard let cropped = photo.cropping(to:rect),
          let dst = CGImageDestinationCreateWithURL(out as CFURL,"public.png" as CFString,1,nil) else { throw MovieError.frame }
    CGImageDestinationAddImage(dst,cropped,nil)
    guard CGImageDestinationFinalize(dst) else { throw MovieError.frame }
    return out
  }

  private static func foreground(_ photo:CGImage) -> CGImage? {
    #if os(iOS)
    let handler = VNImageRequestHandler(cgImage:photo, options:[:])
    if #available(iOS 17.0, *) {
      let request = VNGenerateForegroundInstanceMaskRequest()
      if (try? handler.perform([request])) != nil, let result = request.results?.first,
         let buffer = try? result.generateMaskedImage(ofInstances:result.allInstances,from:handler,croppedToInstancesExtent:false) {
        let ci = CIImage(cvPixelBuffer:buffer)
        return CIContext().createCGImage(ci,from:ci.extent)
      }
    }
    let person = VNGeneratePersonSegmentationRequest()
    person.qualityLevel = .balanced
    person.outputPixelFormat = kCVPixelFormatType_OneComponent8
    guard (try? handler.perform([person])) != nil, let buffer = person.results?.first?.pixelBuffer else { return nil }
    let input = CIImage(cgImage:photo)
    let mask = CIImage(cvPixelBuffer:buffer)
    let scaled = mask.transformed(by:CGAffineTransform(scaleX:input.extent.width/mask.extent.width,y:input.extent.height/mask.extent.height))
    let blend = input.applyingFilter("CIBlendWithMask",parameters:[kCIInputMaskImageKey:scaled,kCIInputBackgroundImageKey:CIImage(color:CIColor(red:0,green:0,blue:0,alpha:0))])
    return CIContext().createCGImage(blend,from:input.extent)
    #else
    return nil
    #endif
  }

  static func animate(_ url:URL, seconds:Int, effect:String) throws -> URL {
    let photo = try image(url,limit:1920)
    let subject = foreground(photo)
    let wide = photo.width > photo.height
    let w = CGFloat(wide ? 1280 : 720), h = CGFloat(wide ? 720 : 1280)
    let factor = max(w/CGFloat(photo.width),h/CGFloat(photo.height))
    let pw = CGFloat(photo.width)*factor, ph = CGFloat(photo.height)*factor
    return try encode(seconds:seconds,width:Int(w),height:Int(h)) { c,t in
      let time = t*CGFloat(seconds)
      let ease = (1-cos(t * .pi))/2
      let zoom:CGFloat = effect == "drift" ? 1.12 : 1 + ease*0.095
      let pan:CGFloat = effect == "drift" ? (ease-0.5)*w*0.10 : 0
      func paint(_ image:CGImage, _ scale:CGFloat, _ x:CGFloat) {
        c.draw(image,in:CGRect(x:(w-pw*scale)/2+x,y:(h-ph*scale)/2,width:pw*scale,height:ph*scale))
      }
      paint(photo,zoom,pan)
      if effect != "drift" {
        c.saveGState()
        let snow = effect == "snow"
        for i in 0..<90 {
          let depth = CGFloat((i*37)%89)/89
          let r = 1.5 + depth * (snow ? 4 : 12)
          let base = CGFloat(i*113%97)/97
          let x = w*base + sin(time*0.8+CGFloat(i))*22
          let travel = time*(24+depth*90) + CGFloat(i*137)
          let y = travel.truncatingRemainder(dividingBy:h+40)-20
          let glow = (cos(CGFloat(i)+time*1.6)+1)*0.18
          c.setFillColor(red:1,green:snow ? 1 : 0.81,blue:snow ? 1 : 0.38,alpha:(snow ? 0.36 : 0.05)+glow)
          c.fillEllipse(in:CGRect(x:x-r,y:(snow ? h-y : y)-r,width:2*r,height:2*r))
        }
        c.restoreGState()
      }
      if let subject = subject {
        paint(subject,zoom+0.012+0.035*ease,pan+sin(t*2 * .pi)*2)
      }
    }
  }
}
