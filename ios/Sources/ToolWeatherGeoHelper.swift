import CoreLocation
import Foundation

struct ToolGeoCandidate: Equatable, Sendable {
    let query: String
    let isPrefectureFallback: Bool
}

/// Pure Chinese province/prefecture/county geocoding fallback generator
/// and bounded one-shot CoreLocation authorization helper for `ToolWeatherService`.
enum ToolWeatherGeoHelper {
    private static let adminSuffixes: [Character] = ["市", "区", "县", "州", "盟", "旗", "省", "镇", "乡"]

    static func buildGeocodeCandidates(_ rawCity: String) -> [ToolGeoCandidate] {
        let trimmed = rawCity.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }
        var out: [ToolGeoCandidate] = []
        var seen = Set<String>()
        func add(_ q: String, fallback: Bool = false) {
            let clean = q.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !clean.isEmpty, seen.insert(clean).inserted else { return }
            out.append(ToolGeoCandidate(query: clean, isPrefectureFallback: fallback))
        }

        // 1. Original query
        add(trimmed)

        let cjkOnly = trimmed.filter { isCjkScalar($0) }
        guard cjkOnly.count >= 2 else { return out }

        // 2. Append administrative suffix if missing (e.g. "荣成" -> "荣成市", "荣成区", "荣成县")
        if let last = trimmed.last, !adminSuffixes.contains(last) {
            add(trimmed + "市")
            add(trimmed + "区")
            add(trimmed + "县")
        }

        // 3. Compound 4+ CJK names (e.g. "威海荣成" / "山东省威海市荣成市" -> "荣成市", "荣成")
        let stripped = stripAdminDelimiters(cjkOnly)
        if stripped.count >= 4 {
            let tail2 = String(stripped.suffix(2))
            let tail3 = stripped.count >= 5 ? String(stripped.suffix(3)) : ""
            if !tail3.isEmpty {
                add(tail3 + "市")
                add(tail3)
            }
            add(tail2 + "市")
            add(tail2)
            add(tail2 + "县")
            add(tail2 + "区")

            // 4. Fallback to prefecture (first 2 chars, e.g. "威海")
            let head2 = String(stripped.prefix(2))
            if head2 != tail2 {
                add(head2, fallback: true)
                add(head2 + "市", fallback: true)
            }
        }
        return out
    }

    private static func isCjkScalar(_ ch: Character) -> Bool {
        guard let scalar = ch.unicodeScalars.first else { return false }
        let v = scalar.value
        return (v >= 0x4E00 && v <= 0x9FFF) || (v >= 0x3400 && v <= 0x4DBF)
    }

    private static func stripAdminDelimiters(_ text: String) -> String {
        var cleaned = text
        for token in ["自治区", "自治州", "特别行政区", "省", "市", "区", "县"] {
            cleaned = cleaned.replacingOccurrences(of: token, with: "")
        }
        return cleaned
    }
}

/// Bounded @MainActor one-shot CoreLocation requester that gently triggers
/// `requestWhenInUseAuthorization()` when status is `.notDetermined`, never hangs.
@MainActor
final class ToolLocationRequester: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var continuation: CheckedContinuation<(lat: Double, lon: Double)?, Never>?
    private var timeoutTask: Task<Void, Never>?

    func requestCoordinate(timeoutSeconds: TimeInterval = 6.0) async -> (lat: Double, lon: Double)? {
        let status = manager.authorizationStatus
        if status == .denied || status == .restricted {
            return nil
        }
        if (status == .authorizedWhenInUse || status == .authorizedAlways),
           let coord = manager.location?.coordinate,
           coord.latitude.isFinite, coord.longitude.isFinite {
            return (coord.latitude, coord.longitude)
        }
        return await withCheckedContinuation { cont in
            self.continuation = cont
            self.manager.delegate = self
            self.manager.desiredAccuracy = kCLLocationAccuracyKilometer
            let waitNs = UInt64(max(1.0, timeoutSeconds) * 1_000_000_000)
            self.timeoutTask = Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: waitNs)
                self?.finish(nil)
            }
            if status == .notDetermined {
                self.manager.requestWhenInUseAuthorization()
            } else {
                self.manager.requestLocation()
            }
        }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        Task { @MainActor [weak self] in
            guard let self, self.continuation != nil else { return }
            switch status {
            case .authorizedWhenInUse, .authorizedAlways:
                if let coord = self.manager.location?.coordinate,
                   coord.latitude.isFinite, coord.longitude.isFinite {
                    self.finish((coord.latitude, coord.longitude))
                } else {
                    self.manager.requestLocation()
                }
            case .denied, .restricted:
                self.finish(nil)
            default:
                break
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        let coord = locations.last?.coordinate
        Task { @MainActor [weak self] in
            guard let coord, coord.latitude.isFinite, coord.longitude.isFinite else {
                self?.finish(nil)
                return
            }
            self?.finish((coord.latitude, coord.longitude))
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor [weak self] in
            self?.finish(nil)
        }
    }

    private func finish(_ result: (lat: Double, lon: Double)?) {
        timeoutTask?.cancel()
        timeoutTask = nil
        manager.delegate = nil
        guard let cont = continuation else { return }
        continuation = nil
        cont.resume(returning: result)
    }
}
