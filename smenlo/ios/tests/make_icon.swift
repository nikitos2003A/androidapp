import Foundation
import CoreGraphics
import ImageIO

let input = URL(fileURLWithPath: CommandLine.arguments[1])
let output = URL(fileURLWithPath: CommandLine.arguments[2])
let edge = 1024
let bounds = CGRect(x: 0, y: 0, width: CGFloat(edge), height: CGFloat(edge))
guard let source = CGImageSourceCreateWithURL(input as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
      let ctx = CGContext(data: nil, width: edge, height: edge, bitsPerComponent: 8, bytesPerRow: edge * 4,
                          space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
else { fatalError("Cannot load icon") }
ctx.setFillColor(red: 62.0/255, green: 89.0/255, blue: 201.0/255, alpha: 1)
ctx.fill(bounds)
ctx.interpolationQuality = .high
ctx.draw(image, in: bounds)
guard let result = ctx.makeImage(),
      let dest = CGImageDestinationCreateWithURL(output as CFURL, "public.png" as CFString, 1, nil)
else { fatalError("Cannot write icon") }
CGImageDestinationAddImage(dest, result, nil)
guard CGImageDestinationFinalize(dest) else { fatalError("Cannot finalize icon") }
