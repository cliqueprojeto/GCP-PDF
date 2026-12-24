# GCP-PDF para iPhone e iPad

O GCP-PDF completo para iOS e iPadOS 16.4 ou mais recente. É **o mesmo código do computador** (a interface e o processo principal com todos os motores) em um aplicativo nativo em Swift, como no Android. Para instalar, veja o [passo a passo](../docs/instalar-iphone-ipad.md).

Desenvolvido por **Bruno Albertini | [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br)**.

## Como funciona (para desenvolvedores)

| Arquivo (`ios/App/`) | Papel |
|---|---|
| `WebViewController.swift` | A interface em tela cheia, áreas seguras, teclado, tema e gesto de voltar |
| `ContentScheme.swift` | O endereço próprio do aplicativo (`gcp-pdf://localhost/…`); nada vem da rede |
| `Bridge.swift` | Tudo o que a interface pode pedir ao sistema (`src/mobile/native.ts` é o outro lado) |
| `FileStore.swift` | Dono dos caminhos: pastas do aplicativo e documentos escolhidos no app Arquivos |
| `Engine.swift` + `ios/engine` | O PdfCraft 0.15.0 como biblioteca, porque o iOS não deixa um aplicativo iniciar outros programas |
| `HtmlPdf.swift` | Word, Excel, PowerPoint, texto e XML fiscal para PDF, com papel e margens vindos de `src/mobile/apple-print.ts` |
| `Content.swift` | O conteúdo que veio no aplicativo e o que foi baixado como atualização, com volta automática |
| `Notices.swift` | Aviso de versão nova, lembrete da assinatura e a loja que instalou o aplicativo |
| `Pictures.swift`, `Credentials.swift` | Câmera e Fotos; chaves cifradas com o Keychain |

## Atualizações

A interface e os motores em JavaScript são conteúdo. Uma versão nova deles é baixada (`GCP-PDF-x.y.z-ios-conteudo-sN.zip`), conferida pelo SHA-256 e aplicada pelo próprio aplicativo. `N` é o número em `ios/shell.txt`: **aumente-o quando o código Swift, o motor ou o `Info.plist` mudarem**. Os aplicativos instalados passam então a oferecer o `.ipa`, que a loja instala por cima, mantendo os dados.

Uma atualização que não chega a abrir duas vezes seguidas é descartada, e o conteúdo original volta.

## Compilar (macOS com Xcode, xcodegen, cmake e Rust)

```bash
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
npm ci
npm run engine:ios
npm run pack:ios
```

O `.ipa` sai em `release/ios`, sem assinatura: quem instala assina com o próprio Apple ID.

## Testes

`tests/ios/run.mjs` instala o aplicativo no simulador e usa a interface de verdade: abre, edita e salva PDF, converte Word, Excel, PowerPoint, texto e XML, faz OCR, exporta, protege, lê EPUB e quadrinhos, aplica uma atualização e desfaz outra com defeito. O workflow **iPhone e iPad (IPA)** roda tudo a cada publicação.
