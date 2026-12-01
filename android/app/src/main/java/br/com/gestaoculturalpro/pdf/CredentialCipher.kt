package br.com.gestaoculturalpro.pdf

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Encrypts the values stored by the web layer with a non-exportable, app-scoped key. */
internal object CredentialCipher {
    private const val provider = "AndroidKeyStore"
    private const val alias = "gcp-pdf-credential-cipher"
    private const val ivBytes = 12
    private const val tagBits = 128

    @Synchronized
    private fun key(create: Boolean): SecretKey {
        val keyStore = KeyStore.getInstance(provider).apply { load(null) }
        val existing = keyStore.getKey(alias, null)
        if (existing is SecretKey) return existing
        check(create && existing == null) { "A chave do cofre do aplicativo não está disponível." }

        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, provider).run {
            init(
                KeyGenParameterSpec.Builder(
                    alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
                )
                    .setKeySize(256)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setRandomizedEncryptionRequired(true)
                    .build()
            )
            generateKey()
        }
    }

    fun encrypt(text: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key(create = true))
        check(cipher.iv.size == ivBytes)
        return Base64.encodeToString(cipher.iv + cipher.doFinal(text.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
    }

    fun decrypt(text: String): String {
        val bytes = Base64.decode(text, Base64.NO_WRAP)
        require(bytes.size >= ivBytes + tagBits / 8) { "Dados de credencial inválidos." }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(create = false), GCMParameterSpec(tagBits, bytes, 0, ivBytes))
        return cipher.doFinal(bytes, ivBytes, bytes.size - ivBytes).toString(Charsets.UTF_8)
    }
}
