import AVFoundation
import CoreImage
import PhotosUI
import UIKit
import VisionKit

/// Scanning: the system's document camera (finds the edges, straightens and takes many pages) or pictures from
/// Photos become page-NNNN.png in the folder the engine asked for, as the scanner helper does on the computer.
final class Pictures: NSObject, VNDocumentCameraViewControllerDelegate, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
    private struct Job { let folder: String, color: String, maxSide: CGFloat, done: (Result<Int, Error>) -> Void }
    private unowned let controller: WebViewController
    private var job: Job?
    nonisolated private let context = CIContext()
    init(controller: WebViewController) { self.controller = controller }

    func capture(_ input: [String: Any], _ done: @escaping (Result<Int, Error>) -> Void) {
        guard job == nil else { done(.failure(FileError("Já há uma digitalização em andamento."))); return }
        let next = Job(folder: input["folder"] as? String ?? "", color: input["color"] as? String ?? "color", maxSide: CGFloat((input["maxSide"] as? NSNumber)?.doubleValue ?? 3508), done: done)
        if input["source"] as? String == "gallery" {
            // Runs outside the app: it needs no access to the whole library.
            var configuration = PHPickerConfiguration()
            configuration.filter = .images
            configuration.selectionLimit = 0
            configuration.selection = .ordered
            let picker = PHPickerViewController(configuration: configuration)
            picker.delegate = self
            job = next
            show(picker)
            return
        }
        guard VNDocumentCameraViewController.isSupported else { done(.failure(FileError("Este aparelho não tem câmera para digitalizar."))); return }
        AVCaptureDevice.requestAccess(for: .video) { granted in
            DispatchQueue.main.async {
                guard granted else { done(.failure(FileError("A câmera não está liberada. Toque em Configurações › Permissões › Câmera para liberar."))); return }
                let camera = VNDocumentCameraViewController()
                camera.delegate = self
                self.job = next
                self.show(camera)
            }
        }
    }
    private func show(_ screen: UIViewController) {
        controller.top.present(screen, animated: true)
        screen.presentationController?.delegate = self
    }
    nonisolated private func finish(_ result: Result<Int, Error>) { DispatchQueue.main.async { let done = self.job?.done; self.job = nil; done?(result) } }
    func presentationControllerDidDismiss(_ presentation: UIPresentationController) { finish(.success(0)) }

    // MARK: document camera

    func documentCameraViewControllerDidCancel(_ camera: VNDocumentCameraViewController) { camera.dismiss(animated: true); finish(.success(0)) }
    func documentCameraViewController(_ camera: VNDocumentCameraViewController, didFailWithError error: Error) { camera.dismiss(animated: true); finish(.failure(error)) }
    func documentCameraViewController(_ camera: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        camera.dismiss(animated: true)
        guard let job else { return }
        DispatchQueue.global(qos: .userInitiated).async {
            self.finish(Result {
                for page in 0..<scan.pageCount { try autoreleasepool { try self.write(scan.imageOfPage(at: page), page + 1, job) } }
                return scan.pageCount
            })
        }
    }

    // MARK: Photos

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let job else { return }
        Task.detached {
            do {
                for (n, result) in results.enumerated() {
                    let image: UIImage = try await withCheckedThrowingContinuation { waiter in
                        _ = result.itemProvider.loadObject(ofClass: UIImage.self) { image, error in
                            if let image = image as? UIImage { waiter.resume(returning: image) } else { waiter.resume(throwing: error ?? FileError("Imagem indisponível.")) }
                        }
                    }
                    try self.write(image, n + 1, job)
                }
                self.finish(.success(results.count))
            } catch { self.finish(.failure(error)) }
        }
    }

    nonisolated private func write(_ image: UIImage, _ page: Int, _ job: Job) throws {
        let pixels = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale), scale = min(1, job.maxSide / max(pixels.width, pixels.height, 1))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        // Drawing also applies the orientation of the photo.
        var result = UIGraphicsImageRenderer(size: CGSize(width: (pixels.width * scale).rounded(), height: (pixels.height * scale).rounded()), format: format).image { image.draw(in: $0.format.bounds) }
        if job.color != "color", let source = CIImage(image: result) {
            // The same greys, and the same contrast for black and white, as on the other phones.
            var filtered = source.applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 0])
            if job.color == "bw" {
                let gain = 2.2, shift = -200.0 / 255
                filtered = filtered.applyingFilter("CIColorMatrix", parameters: ["inputRVector": CIVector(x: gain, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: gain, z: 0, w: 0), "inputBVector": CIVector(x: 0, y: 0, z: gain, w: 0), "inputBiasVector": CIVector(x: shift, y: shift, z: shift, w: 0)])
                    .applyingFilter("CIColorClamp")
            }
            if let bitmap = context.createCGImage(filtered, from: source.extent) { result = UIImage(cgImage: bitmap) }
        }
        guard let data = result.pngData() else { throw FileError("Imagem inválida.") }
        try data.write(to: FileStore.shared.location(job.folder).appendingPathComponent(String(format: "page-%04d.png", page)))
    }
}
