import CoreGraphics
import Foundation
import ImageIO
import UIKit

/// Bounded pixel-dimension scaling and `CGImage` downsampling helpers for `OfflineVisionOcrService`
/// so high-resolution photos never trigger memory spikes before running Vision OCR.
enum OfflineVisionImageClamp {
    static let maxDecodedPixelSide = 4096

    static func scaledPixelSize(
        width: Int,
        height: Int,
        maxSide: Int = maxDecodedPixelSide
    ) -> (width: Int, height: Int) {
        guard width > 0, height > 0, maxSide > 0 else { return (0, 0) }
        let longest = max(width, height)
        guard longest > maxSide else { return (width, height) }
        let scale = Double(maxSide) / Double(longest)
        let targetW = max(1, min(maxSide, Int((Double(width) * scale).rounded())))
        let targetH = max(1, min(maxSide, Int((Double(height) * scale).rounded())))
        return (targetW, targetH)
    }

    static func clampCGImage(_ image: CGImage, maxSide: Int = maxDecodedPixelSide) -> CGImage? {
        guard image.width > 0, image.height > 0 else { return nil }
        if image.width <= maxSide && image.height <= maxSide {
            return image
        }
        let target = scaledPixelSize(width: image.width, height: image.height, maxSide: maxSide)
        guard target.width > 0, target.height > 0 else { return nil }
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        guard let ctx = CGContext(
            data: nil,
            width: target.width,
            height: target.height,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else {
            return nil
        }
        ctx.interpolationQuality = .high
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: target.width, height: target.height))
        return ctx.makeImage()
    }

    static func decodeBoundedCGImage(_ data: Data, maxSide: Int = maxDecodedPixelSide) -> CGImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else {
            guard let fallback = UIImage(data: data)?.cgImage else { return nil }
            return clampCGImage(fallback, maxSide: maxSide)
        }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: false,
            kCGImageSourceThumbnailMaxPixelSize: maxSide
        ]
        if let thumb = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) {
            return clampCGImage(thumb, maxSide: maxSide)
        }
        guard let fallback = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
            return nil
        }
        return clampCGImage(fallback, maxSide: maxSide)
    }
}
