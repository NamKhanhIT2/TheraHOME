import AppKit
import Foundation

// App Store marketing compositions. Each tilted phone contains a capture from
// the current iOS app. Floating callouts repeat features or words visible in
// the app; the training detail is cropped from that same capture.

let scriptURL = URL(fileURLWithPath: #filePath)
let appRoot = scriptURL.deletingLastPathComponent().deletingLastPathComponent()
let outputRoot = appRoot.appendingPathComponent("previews/app-store-2026-11")
let sourceRoot = outputRoot.appendingPathComponent("sources")
let brandURL = appRoot.appendingPathComponent("assets/brandmark-gradient.png")
let aiAvatarURL = appRoot.appendingPathComponent("assets/ai-assistant.png")
let supportAvatarURL = appRoot.appendingPathComponent("assets/therahome-specialist.png")

struct Slide {
    let file: String
    let source: String
    let label: String
    let title: String
    let subtitle: String
    let accent: NSColor
    let phoneX: CGFloat
    let phoneY: CGFloat
    let phoneWidth: CGFloat
    let angle: CGFloat
}

let slides: [Slide] = [
    .init(file: "01-trang-chu", source: "home.png", label: "THERAHOME",
          title: "Mỗi ngày, một bước\nchăm sóc bản thân", subtitle: "Lộ trình và tiến độ trong tầm tay",
          accent: NSColor(calibratedRed: 0.05, green: 0.54, blue: 0.98, alpha: 1), phoneX: 180, phoneY: 910, phoneWidth: 920, angle: -6),
    .init(file: "02-lo-trinh", source: "roadmap.png", label: "LỘ TRÌNH",
          title: "Lộ trình rõ ràng\ncho từng ngày", subtitle: "Theo dõi từng chặng luyện tập",
          accent: NSColor(calibratedRed: 0.16, green: 0.68, blue: 0.98, alpha: 1), phoneX: 256, phoneY: 922, phoneWidth: 930, angle: 7),
    .init(file: "03-tap-cung-chuyen-vien", source: "training.png", label: "TẬP CÙNG CHUYÊN VIÊN",
          title: "Tập cùng chuyên viên\nngay tại nhà", subtitle: "Video hướng dẫn có keypoint trực quan",
          accent: NSColor(calibratedRed: 0.14, green: 0.77, blue: 0.97, alpha: 1), phoneX: 175, phoneY: 918, phoneWidth: 925, angle: -6),
    .init(file: "04-tro-ly-ai", source: "assistant.png", label: "TRỢ LÝ AI",
          title: "Hỏi đáp cùng\nTrợ lý AI", subtitle: "Gợi ý về lộ trình và bài tập",
          accent: NSColor(calibratedRed: 0.28, green: 0.64, blue: 0.98, alpha: 1), phoneX: 246, phoneY: 916, phoneWidth: 930, angle: 6),
    .init(file: "05-tro-ly-therahome", source: "human-assistant.png", label: "TRỢ LÝ THERAHOME",
          title: "Kết nối trực tiếp\nvới TheraHOME", subtitle: "Nhắn tin cho đội ngũ hỗ trợ",
          accent: NSColor(calibratedRed: 0.14, green: 0.75, blue: 0.68, alpha: 1), phoneX: 174, phoneY: 922, phoneWidth: 930, angle: -7),
    .init(file: "06-cong-dong", source: "community.png", label: "CỘNG ĐỒNG",
          title: "Chia sẻ và học hỏi\ncùng cộng đồng", subtitle: "Bài viết và thử thách từ TheraHOME",
          accent: NSColor(calibratedRed: 0.55, green: 0.34, blue: 0.98, alpha: 1), phoneX: 252, phoneY: 922, phoneWidth: 930, angle: 7),
]

struct Canvas {
    let width: Int
    let height: Int
    let rep: NSBitmapImageRep
    let ctx: CGContext
    var W: CGFloat { CGFloat(width) }
    var H: CGFloat { CGFloat(height) }
    let sx: CGFloat
    let sy: CGFloat

    init(width: Int, height: Int) {
        self.width = width
        self.height = height
        self.sx = CGFloat(width) / 1320
        self.sy = CGFloat(height) / 2868
        guard let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height,
                                           bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                                           isPlanar: false, colorSpaceName: .deviceRGB,
                                           bytesPerRow: 0, bitsPerPixel: 0),
              let graphics = NSGraphicsContext(bitmapImageRep: bitmap) else { fatalError("Bitmap setup failed") }
        rep = bitmap
        NSGraphicsContext.current = graphics
        graphics.imageInterpolation = .high
        ctx = graphics.cgContext
        ctx.scaleBy(x: sx, y: sy)
    }

    func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) -> NSRect {
        NSRect(x: x, y: 2868-y-h, width: w, height: h)
    }

    func rounded(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ radius: CGFloat,
                 fill: NSColor, stroke: NSColor? = nil, line: CGFloat = 1) {
        let p = NSBezierPath(roundedRect: rect(x,y,w,h), xRadius: radius, yRadius: radius)
        fill.setFill(); p.fill()
        if let stroke { stroke.setStroke(); p.lineWidth = line; p.stroke() }
    }

    func text(_ value: String, x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat,
              size: CGFloat, weight: NSFont.Weight, color: NSColor,
              align: NSTextAlignment = .center, tracking: CGFloat = 0, lineHeight: CGFloat? = nil) {
        let paragraph = NSMutableParagraphStyle()
        paragraph.alignment = align
        paragraph.lineBreakMode = .byWordWrapping
        if let lineHeight { paragraph.minimumLineHeight = lineHeight; paragraph.maximumLineHeight = lineHeight }
        let style: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: size, weight: weight),
            .foregroundColor: color,
            .paragraphStyle: paragraph,
            .kern: tracking,
        ]
        (value as NSString).draw(in: rect(x,y,w,h), withAttributes: style)
    }

    func image(_ path: URL, x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat) {
        guard let picture = NSImage(contentsOf: path) else { fatalError("Missing image: \(path.path)") }
        picture.draw(in: rect(x,y,w,h), from: .zero, operation: .sourceOver, fraction: 1)
    }

    func circle(_ x: CGFloat, _ y: CGFloat, _ diameter: CGFloat, color: NSColor) {
        color.setFill()
        NSBezierPath(ovalIn: rect(x,y,diameter,diameter)).fill()
    }

    func floatingCard(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat,
                      accent: NSColor, fill: NSColor = NSColor(calibratedRed: 0.055, green: 0.12, blue: 0.17, alpha: 0.97)) {
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 0, height: -18), blur: 56,
                      color: NSColor(calibratedWhite: 0, alpha: 0.61).cgColor)
        rounded(x,y,w,h,48,fill:fill)
        ctx.restoreGState()
        rounded(x,y,w,h,48,fill:NSColor(calibratedWhite: 1, alpha: 0.001),
                stroke:accent.withAlphaComponent(0.68),line:3)
    }

    func croppedImage(_ path: URL, source: NSRect, x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat,
                      radius: CGFloat) {
        guard let picture = NSImage(contentsOf: path) else { fatalError("Missing image: \(path.path)") }
        ctx.saveGState()
        NSBezierPath(roundedRect: rect(x,y,w,h), xRadius: radius, yRadius: radius).addClip()
        picture.draw(in: rect(x,y,w,h), from: source, operation: .sourceOver, fraction: 1)
        ctx.restoreGState()
    }

    func background(accent: NSColor) {
        let colors = [
            NSColor(calibratedRed: 0.085, green: 0.091, blue: 0.102, alpha: 1).cgColor,
            NSColor(calibratedRed: 0.034, green: 0.044, blue: 0.059, alpha: 1).cgColor,
            NSColor(calibratedRed: 0.018, green: 0.033, blue: 0.050, alpha: 1).cgColor,
        ] as CFArray
        let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors,
                                  locations: [0, 0.54, 1])!
        ctx.drawLinearGradient(gradient, start: CGPoint(x: 0, y: 2868), end: CGPoint(x: 0, y: 0), options: [])
        let glow = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [
            accent.withAlphaComponent(0.31).cgColor,
            accent.withAlphaComponent(0.14).cgColor,
            accent.withAlphaComponent(0).cgColor,
        ] as CFArray, locations: [0, 0.42, 1])!
        ctx.drawRadialGradient(glow, startCenter: CGPoint(x: 660, y: 980), startRadius: 10,
                               endCenter: CGPoint(x: 660, y: 980), endRadius: 1030, options: [])
    }

    func phone(_ path: URL, x: CGFloat, y: CGFloat, w: CGFloat, angle: CGFloat) {
        guard let screenshot = NSImage(contentsOf: path) else { fatalError("Missing screenshot: \(path.path)") }
        let sourceRatio = screenshot.size.height / screenshot.size.width
        let h = w * sourceRatio + 30
        let center = CGPoint(x: x+w/2, y: 2868-y-h/2)
        ctx.saveGState()
        ctx.translateBy(x: center.x, y: center.y)
        ctx.rotate(by: angle * .pi / 180)
        ctx.translateBy(x: -center.x, y: -center.y)
        let phoneRect = rect(x,y,w,h)
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 28, height: -34), blur: 100,
                      color: NSColor(calibratedRed: 0, green: 0, blue: 0, alpha: 0.78).cgColor)
        rounded(x,y,w,h,112,fill: NSColor(calibratedRed: 0.02, green: 0.035, blue: 0.06, alpha: 1))
        ctx.restoreGState()
        rounded(x,y,w,h,112,fill: NSColor(calibratedRed: 0.012, green: 0.016, blue: 0.024, alpha: 1),
                stroke: NSColor(calibratedWhite: 0.77, alpha: 0.72), line: 11)
        let inset: CGFloat = 18
        let screenX = x+inset, screenY = y+inset
        let screenW = w-2*inset, screenH = h-2*inset
        let clip = NSBezierPath(roundedRect: rect(screenX,screenY,screenW,screenH),
                                xRadius: 92, yRadius: 92)
        ctx.saveGState()
        clip.addClip()
        screenshot.draw(in: rect(screenX,screenY,screenW,screenH), from: .zero,
                        operation: .sourceOver, fraction: 1)
        ctx.restoreGState()
        let rim = NSBezierPath(roundedRect: phoneRect, xRadius: 112, yRadius: 112)
        NSColor(calibratedWhite: 1, alpha: 0.20).setStroke()
        rim.lineWidth = 2
        rim.stroke()
        ctx.restoreGState()
    }

    func save(_ url: URL) {
        guard let data = rep.representation(using: .png, properties: [:]) else { fatalError("PNG export failed") }
        try! data.write(to: url)
    }
}

func render(_ slide: Slide, width: Int, height: Int, folder: URL) {
    let source = sourceRoot.appendingPathComponent(slide.source)
    guard FileManager.default.fileExists(atPath: source.path) else {
        print("Skipping \(slide.file): missing \(source.lastPathComponent)")
        return
    }
    let c = Canvas(width: width, height: height)
    c.background(accent: slide.accent)
    if slide.file == "01-trang-chu" {
        c.image(brandURL, x: 445, y: 111, w: 86, h: 86)
        c.text("TheraHOME", x: 545, y: 122, w: 420, h: 80, size: 59,
               weight: .semibold, color: .white, align: .left, tracking: -1)
    } else {
        c.rounded(301, 119, 718, 83, 42,
                  fill: NSColor(calibratedWhite: 1, alpha: 0.075),
                  stroke: NSColor(calibratedWhite: 1, alpha: 0.18), line: 2)
        c.circle(356, 148, 22, color: slide.accent)
        c.text(slide.label, x: 390, y: 138, w: 560, h: 60, size: 37,
               weight: .medium, color: NSColor(calibratedWhite: 1, alpha: 0.88), tracking: 2)
    }
    c.text(slide.title, x: 63, y: 325, w: 1194, h: 295, size: 108,
           weight: .medium, color: .white, tracking: -2.5, lineHeight: 128)
    c.text(slide.subtitle, x: 100, y: 650, w: 1120, h: 95, size: 45,
           weight: .regular, color: NSColor(calibratedWhite: 1, alpha: 0.72))
    c.phone(source, x: slide.phoneX, y: slide.phoneY, w: slide.phoneWidth, angle: slide.angle)

    switch slide.file {
    case "01-trang-chu":
        c.floatingCard(715, 1635, 525, 296, accent: slide.accent)
        c.circle(760, 1692, 20, color: slide.accent)
        c.text("BUỔI TẬP HÔM NAY", x: 794, y: 1677, w: 385, h: 54, size: 31,
               weight: .semibold, color: NSColor(calibratedWhite: 1, alpha: 0.72), align: .left, tracking: 1)
        c.text("30 phút", x: 756, y: 1750, w: 420, h: 100, size: 79,
               weight: .semibold, color: .white, align: .left)
        c.text("Ngày 13 / 14", x: 758, y: 1853, w: 410, h: 55, size: 39,
               weight: .regular, color: NSColor(calibratedWhite: 1, alpha: 0.70), align: .left)
    case "02-lo-trinh":
        c.floatingCard(40, 1646, 555, 270, accent: slide.accent)
        c.text("TIẾN ĐỘ LỘ TRÌNH", x: 88, y: 1690, w: 470, h: 55, size: 32,
               weight: .semibold, color: NSColor(calibratedWhite: 1, alpha: 0.72), align: .left, tracking: 1)
        c.text("11 / 14 ngày", x: 88, y: 1764, w: 475, h: 88, size: 69,
               weight: .semibold, color: .white, align: .left)
        c.rounded(88, 1862, 455, 15, 8, fill: NSColor(calibratedWhite: 1, alpha: 0.16))
        c.rounded(88, 1862, 357, 15, 8, fill: slide.accent)
    case "03-tap-cung-chuyen-vien":
        c.floatingCard(594, 1581, 681, 477, accent: slide.accent,
                       fill: NSColor(calibratedRed: 0.025, green: 0.055, blue: 0.07, alpha: 0.98))
        // Exact video frame and keypoints from the app's training introduction.
        c.croppedImage(source, source: NSRect(x: 0, y: 1765, width: 1320, height: 735),
                       x: 618, y: 1606, w: 633, h: 352, radius: 29)
        c.circle(630, 1995, 18, color: slide.accent)
        c.text("KEYPOINT TRÊN VIDEO", x: 665, y: 1975, w: 550, h: 57, size: 35,
               weight: .semibold, color: .white, align: .left, tracking: 1)
    case "04-tro-ly-ai":
        c.circle(78, 1342, 247, color: slide.accent.withAlphaComponent(0.31))
        c.image(aiAvatarURL, x: 91, y: 1355, w: 221, h: 221)
        c.floatingCard(38, 1560, 575, 169, accent: slide.accent)
        c.circle(78, 1625, 24, color: slide.accent)
        c.text("Tôi thấy khó chịu khi tập", x: 125, y: 1611, w: 450, h: 84,
               size: 43, weight: .medium, color: .white, align: .left)
        c.floatingCard(84, 1776, 575, 169, accent: slide.accent)
        c.circle(124, 1841, 24, color: slide.accent)
        c.text("Lộ trình của tôi thế nào?", x: 171, y: 1828, w: 450, h: 84,
               size: 40, weight: .medium, color: .white, align: .left)
    case "05-tro-ly-therahome":
        c.circle(865, 1320, 247, color: slide.accent.withAlphaComponent(0.27))
        c.image(supportAvatarURL, x: 878, y: 1333, w: 221, h: 221)
        c.floatingCard(687, 1555, 554, 305, accent: slide.accent)
        c.text("ĐỘI NGŨ HỖ TRỢ", x: 735, y: 1603, w: 450, h: 54, size: 32,
               weight: .semibold, color: NSColor(calibratedWhite: 1, alpha: 0.72), align: .left, tracking: 1)
        c.circle(736, 1694, 25, color: slide.accent)
        c.text("Đang hoạt động", x: 783, y: 1678, w: 410, h: 70, size: 52,
               weight: .semibold, color: .white, align: .left)
        c.text("Nhắn tin trực tiếp trong ứng dụng", x: 735, y: 1774, w: 440, h: 60,
               size: 33, weight: .regular, color: NSColor(calibratedWhite: 1, alpha: 0.70), align: .left)
    case "06-cong-dong":
        c.floatingCard(42, 1648, 551, 277, accent: slide.accent,
                       fill: NSColor(calibratedRed: 0.12, green: 0.075, blue: 0.17, alpha: 0.98))
        c.text("THERAHOME CHÍNH THỨC", x: 89, y: 1692, w: 465, h: 55, size: 31,
               weight: .semibold, color: NSColor(calibratedWhite: 1, alpha: 0.70), align: .left, tracking: 1)
        c.text("Kiến thức &\nthử thách", x: 88, y: 1760, w: 460, h: 145, size: 59,
               weight: .semibold, color: .white, align: .left, lineHeight: 66)
    default: break
    }
    let out = folder.appendingPathComponent(slide.file + ".png")
    c.save(out)
    print(out.path)
}

for (folder, width, height) in [("iphone-6.9", 1320, 2868), ("iphone-6.5", 1242, 2688)] {
    let dest = outputRoot.appendingPathComponent(folder)
    try! FileManager.default.createDirectory(at: dest, withIntermediateDirectories: true)
    for slide in slides { render(slide, width: width, height: height, folder: dest) }
}
