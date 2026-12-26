import Foundation
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Identifies a temporary exported `.qbackup` file presented via system document picker.
struct QibanBackupExportItem: Identifiable {
    let id = UUID()
    let url: URL
}

/// Strong-retained UIKit document picker delegate presented directly on the topmost
/// `UIViewController` to avoid SwiftUI `.fileImporter` modal conflicts and open-in-place stalls.
@MainActor
final class QibanBackupImportPresenter: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
    enum Outcome {
        case picked(URL, UIDocumentPickerViewController)
        case emptySelection
        case cancelled
    }

    weak var presentedPicker: UIDocumentPickerViewController?
    private var finished = false
    private let onComplete: @MainActor (Outcome) -> Void

    var isPresented: Bool {
        presentedPicker?.presentingViewController != nil
    }

    init(onComplete: @escaping @MainActor (Outcome) -> Void) {
        self.onComplete = onComplete
        super.init()
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard !finished else { return }
        finished = true
        if let url = urls.first {
            onComplete(.picked(url, controller))
        } else {
            onComplete(.emptySelection)
        }
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        guard !finished else { return }
        finished = true
        onComplete(.cancelled)
    }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        guard !finished else { return }
        finished = true
        onComplete(.cancelled)
    }
}

/// UIKit presentation helpers for top-most modal hosting and dismissal synchronization.
@MainActor
enum QibanBackupPickerHost {
    static func topMostViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let activeScene = scenes.first(where: { $0.activationState == .foregroundActive })
            ?? scenes.first(where: { $0.activationState == .foregroundInactive })
            ?? scenes.first
        let keyWindow = activeScene?.windows.first(where: { $0.isKeyWindow })
            ?? activeScene?.windows.first(where: { !$0.isHidden })
            ?? activeScene?.windows.first
        var current = keyWindow?.rootViewController
        while let presented = current?.presentedViewController, !presented.isBeingDismissed {
            current = presented
        }
        return current
    }

    static func ensurePickerDismissed(_ controller: UIViewController) async {
        try? await Task.sleep(nanoseconds: 50_000_000)
        if controller.presentingViewController == nil {
            return
        }
        if controller.isBeingDismissed {
            for _ in 0..<12 where controller.presentingViewController != nil {
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
            return
        }
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            controller.dismiss(animated: true) {
                continuation.resume()
            }
        }
    }
}

/// Zero-copy document exporter sheet backed by a file URL on disk.
struct QibanBackupExportPicker: UIViewControllerRepresentable {
    let url: URL
    let onFinish: () -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onFinish)
    }

    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIDocumentPickerViewController, context: Context) {}

    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        let onFinish: () -> Void

        init(_ onFinish: @escaping () -> Void) {
            self.onFinish = onFinish
        }

        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            onFinish()
        }

        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
            onFinish()
        }
    }
}
