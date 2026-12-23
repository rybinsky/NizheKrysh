import AppKit
import Foundation

// Original harbour emblem, rasterised at each macOS icon size.
let dir = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
for size in [16, 32, 128, 256, 512] {
  for ratio in [1, 2] {
    let dim = size * ratio
    let img = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: dim, pixelsHigh: dim, bitsPerSample: 8, samplesPerPixel: 4,
      hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let gc = NSGraphicsContext(bitmapImageRep: img)!
    NSGraphicsContext.current = gc
    let c = gc.cgContext
    c.scaleBy(x: CGFloat(dim) / 1024, y: CGFloat(dim) / 1024)
    func color(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat) -> NSColor {
      NSColor(srgbRed: r / 255, green: g / 255, blue: b / 255, alpha: 1)
    }
    let bg = NSBezierPath(
      roundedRect: NSRect(x: 70, y: 70, width: 884, height: 884), xRadius: 197, yRadius: 197)
    bg.addClip()
    NSGradient(colors: [color(5, 28, 37), color(21, 72, 80), color(11, 39, 50)])!.draw(
      in: bg, angle: 90)
    color(251, 154, 71).setFill()
    NSBezierPath(ovalIn: NSRect(x: 360, y: 420, width: 414, height: 414)).fill()
    func line(_ pts: [(CGFloat, CGFloat)], _ col: NSColor, _ width: CGFloat) {
      let p = NSBezierPath()
      p.lineWidth = width
      p.lineJoinStyle = .round
      p.lineCapStyle = .round
      p.move(to: NSPoint(x: pts[0].0, y: pts[0].1))
      for pt in pts.dropFirst() { p.line(to: NSPoint(x: pt.0, y: pt.1)) }
      col.setStroke()
      p.stroke()
    }
    let ink = color(9, 35, 44)
    let sun = color(255, 233, 193)
    let house = NSBezierPath()
    house.move(to: NSPoint(x: 210, y: 470))
    house.line(to: NSPoint(x: 464, y: 684))
    house.line(to: NSPoint(x: 730, y: 460))
    house.line(to: NSPoint(x: 730, y: 230))
    house.line(to: NSPoint(x: 210, y: 230))
    house.close()
    ink.setFill()
    house.fill()
    line([(174, 454), (468, 700), (766, 450)], ink, 110)
    line([(174, 454), (468, 700), (766, 450)], sun, 48)
    sun.setFill()
    NSBezierPath(rect: NSRect(x: 427, y: 467, width: 84, height: 89)).fill()
    for i in 0...2 {
      let y = CGFloat(398 - i * 112)
      let path = NSBezierPath()
      path.move(to: NSPoint(x: -24, y: y))
      for n in 0...2 {
        let x = CGFloat(-24 + n * 359)
        path.curve(
          to: NSPoint(x: x + 359, y: y), controlPoint1: NSPoint(x: x + 125, y: y + 116),
          controlPoint2: NSPoint(x: x + 239, y: y - 116))
      }
      path.lineWidth = 119
      ink.setStroke()
      path.stroke()
      path.lineWidth = 43
      (i == 0 ? sun : color(94, 183, 178)).setStroke()
      path.stroke()
    }
    gc.flushGraphics()
    let filename = "icon_\(size)x\(size)" + (ratio == 2 ? "@2x" : "") + ".png"
    try img.representation(using: .png, properties: [:])!.write(
      to: dir.appendingPathComponent(filename))
  }
}
