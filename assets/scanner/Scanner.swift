import Foundation
import ImageCaptureCore
import AppKit

// Short-lived ICA client. Supports both local USB and network (Bonjour/AirScan) scanners.
final class ScannerClient: NSObject, ICDeviceBrowserDelegate, ICScannerDeviceDelegate {
    let browser = ICDeviceBrowser()
    let args = CommandLine.arguments
    var scanners: [ICScannerDevice] = []
    var selected: ICScannerDevice?
    var finished = false
    var selecting = false
    var scanning = false
    var count = 0
    var maxPages = 100

    func finish(_ value: Any? = nil, _ error: Error? = nil) {
        guard !finished else { return }; finished = true
        if let error = error { fputs("\(error.localizedDescription)\n", stderr) }
        if let value = value, let data = try? JSONSerialization.data(withJSONObject: value), let json = String(data: data, encoding: .utf8) { print(json) }
        selected?.requestCloseSession(); browser.stop()
        exit(error == nil ? 0 : 1)
    }

    func fail(_ text: String) { finish(nil, NSError(domain: "GCPScanner", code: 1, userInfo: [NSLocalizedDescriptionKey: text])) }

    func transport(for device: ICScannerDevice) -> String {
        let type = (device.transportType ?? "").lowercased()
        if type.contains("tcp") || type.contains("bonjour") || type.contains("network") || type.contains("ip") { return "network" }
        if type.contains("usb") || type.contains("firewire") { return "usb" }
        return "unknown"
    }

    func start() {
        browser.delegate = self
        let mask = ICDeviceTypeMask.scanner.rawValue
            | ICDeviceLocationTypeMask.local.rawValue
            | ICDeviceLocationTypeMask.bonjour.rawValue
            | ICDeviceLocationTypeMask.shared.rawValue
        browser.browsedDeviceTypeMask = ICDeviceTypeMask(rawValue: mask)!
        browser.start()
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
            if self.args[1] == "list" {
                self.finish(self.scanners.map { [
                    "id": $0.uuidString ?? "",
                    "name": $0.name ?? "Scanner",
                    "transport": self.transport(for: $0)
                ] })
            } else if self.selected == nil {
                self.fail("Scanner não encontrado pelo Image Capture. Verifique a conexão USB/Wi-Fi e o driver ICA/AirScan.")
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 165) { self.selected?.cancelScan(); self.fail("Tempo de digitalização esgotado.") }
    }

    func deviceBrowser(_ browser: ICDeviceBrowser, didAdd device: ICDevice, moreComing: Bool) {
        guard let scanner = device as? ICScannerDevice else { return }
        if !scanners.contains(where: { $0.uuidString == scanner.uuidString }) {
            scanners.append(scanner)
        }
        if args.count > 2 && scanner.uuidString == args[2] && selected == nil {
            selected = scanner; scanner.delegate = self; scanner.requestOpenSession()
        }
    }

    func deviceBrowser(_ browser: ICDeviceBrowser, didRemove device: ICDevice, moreGoing: Bool) {
        scanners.removeAll { $0 === device }
        if selected === device { fail("Scanner desconectado.") }
    }

    func didRemove(_ device: ICDevice) { fail("Scanner desconectado.") }
    func device(_ device: ICDevice, didOpenSessionWithError error: Error?) { if let error = error { finish(nil, error) } }
    func device(_ device: ICDevice, didCloseSessionWithError error: Error?) {}
    func device(_ device: ICDevice, didEncounterError error: Error?) { if let error = error { finish(nil, error) } }
    func deviceDidBecomeReady(_ device: ICDevice) { if let scanner = device as? ICScannerDevice { ready(scanner) } }
    func scannerDeviceDidBecomeAvailable(_ scanner: ICScannerDevice) { ready(scanner) }

    func ready(_ scanner: ICScannerDevice) {
        guard !selecting && !scanning else { return }
        if args[1] == "capabilities" {
            var sources: [String] = []
            if scanner.availableFunctionalUnitTypes.contains(NSNumber(value: ICScannerFunctionalUnitType.flatbed.rawValue)) { sources.append("Mesa") }
            if scanner.availableFunctionalUnitTypes.contains(NSNumber(value: ICScannerFunctionalUnitType.documentFeeder.rawValue)) {
                selecting = true; scanner.requestSelect(.documentFeeder); return
            }
            finish([
                "sources": sources,
                "nativeUi": false,
                "supportsDuplex": false,
                "supportsBatch": false,
                "description": "macOS Image Capture • driver ICA/AirScan (USB e Wi-Fi)."
            ])
            return
        }
        guard args.count > 4, let data = args[4].data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let source = o["source"] as? String else {
            fail("Opções inválidas."); return
        }
        let target: ICScannerFunctionalUnitType = source == "Mesa" ? .flatbed : .documentFeeder
        selecting = true; scanner.requestSelect(target)
    }

    func scannerDevice(_ scanner: ICScannerDevice, didSelect unit: ICScannerFunctionalUnit, error: Error?) {
        if let error = error { finish(nil, error); return }
        if args[1] == "capabilities" {
            var sources: [String] = []
            if scanner.availableFunctionalUnitTypes.contains(NSNumber(value: ICScannerFunctionalUnitType.flatbed.rawValue)) { sources.append("Mesa") }
            sources.append("Alimentador")
            let duplex = (unit as? ICScannerFunctionalUnitDocumentFeeder)?.supportsDuplexScanning ?? false
            if duplex { sources.append("Alimentador duplex") }
            finish([
                "sources": sources,
                "nativeUi": false,
                "supportsDuplex": duplex,
                "supportsBatch": true,
                "description": "macOS Image Capture • compatível com lote contínuo no alimentador e frente e verso (USB e Wi-Fi)."
            ])
            return
        }
        guard !scanning, let data = args[4].data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let dpi = o["dpi"] as? Int else { return }
        let chosenDpi: Int
        if unit.supportedResolutions.contains(dpi) {
            chosenDpi = dpi
        } else if let nearest = unit.supportedResolutions.min(by: { abs($0 - dpi) < abs($1 - dpi) }) {
            chosenDpi = nearest
        } else {
            fail("Resolução não suportada pelo scanner. Escolha outra resolução."); return
        }
        let source = o["source"] as? String ?? "Mesa"
        let isDuplex = source == "Alimentador duplex"
        let isFeeder = source != "Mesa"
        let batch = (o["batch"] as? Bool) ?? isFeeder
        maxPages = (isFeeder && batch) ? 100 : (isDuplex ? 2 : 1)

        scanning = true
        unit.resolution = chosenDpi; unit.measurementUnit = .inches
        unit.pixelDataType = o["color"] as? String == "gray" ? .gray : o["color"] as? String == "bw" ? .BW : .RGB
        let papers: [String: [Double]] = ["A4": [210, 297], "A3": [297, 420], "A5": [148, 210], "Carta": [215.9, 279.4], "Ofício": [215.9, 355.6]]
        let size = papers[o["paper"] as? String ?? "A4"] ?? [210, 297]
        let width = min(size[0] / 25.4, unit.physicalSize.width)
        let height = min(size[1] / 25.4, unit.physicalSize.height)
        unit.scanArea = NSRect(x: 0, y: 0, width: width, height: height)
        if let feeder = unit as? ICScannerFunctionalUnitDocumentFeeder {
            feeder.duplexScanningEnabled = isDuplex
        }
        scanner.transferMode = .fileBased
        scanner.downloadsDirectory = URL(fileURLWithPath: args[3], isDirectory: true)
        scanner.documentUTI = "public.png"; scanner.documentName = "capture"
        scanner.requestScan()
    }

    func scannerDevice(_ scanner: ICScannerDevice, didScanTo url: URL) {
        count += 1
        guard count <= 100 else { scanner.cancelScan(); fail("Limite de 100 páginas por aquisição."); return }
        let target = URL(fileURLWithPath: args[3]).appendingPathComponent(String(format: "page-%04d.png", count))
        do { try FileManager.default.moveItem(at: url, to: target) } catch { finish(nil, error); return }
        if count >= maxPages && maxPages < 100 {
            scanner.cancelScan()
        }
    }

    func scannerDevice(_ scanner: ICScannerDevice, didCompleteScanWithError error: Error?) {
        if count > 0 && count >= maxPages && maxPages < 100 {
            finish(nil, nil)
            return
        }
        finish(nil, error)
    }
}

guard CommandLine.arguments.count >= 2 else { exit(1) }
let client = ScannerClient(); client.start(); RunLoop.main.run()
