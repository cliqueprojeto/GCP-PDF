import CryptoKit
import Foundation
import Security

/// API keys are sealed (AES-GCM) with a key that stays in this device's Keychain.
enum Credentials {
    private static let query: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "br.com.gestaoculturalpro.pdf", kSecAttrAccount: "credenciais"]

    private static func key(create: Bool) throws -> SymmetricKey {
        var item: CFTypeRef?
        let found = SecItemCopyMatching(query.merging([kSecReturnData: true]) { $1 } as CFDictionary, &item)
        if found == errSecSuccess, let data = item as? Data { return SymmetricKey(data: data) }
        guard create, found == errSecItemNotFound else { throw FileError("As chaves deste aparelho não estão disponíveis (\(found)).") }
        let key = SymmetricKey(size: .bits256)
        let added = SecItemAdd(query.merging([kSecValueData: key.withUnsafeBytes { Data($0) }, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil)
        guard added == errSecSuccess else { throw FileError("Não foi possível guardar a chave no aparelho (\(added)).") }
        return key
    }
    static func encrypt(_ text: String) throws -> String { try AES.GCM.seal(Data(text.utf8), using: key(create: true)).combined!.base64EncodedString() }
    static func decrypt(_ text: String) throws -> String {
        guard let data = Data(base64Encoded: text) else { throw FileError("Dados de credencial inválidos.") }
        return String(decoding: try AES.GCM.open(AES.GCM.SealedBox(combined: data), using: key(create: false)), as: UTF8.self)
    }
}
