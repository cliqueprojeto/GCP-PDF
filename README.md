<div align="center">

<img src="assets/icon-256.png" width="128" alt="GCP-PDF" />

# GCP-PDF

**Leitor e editor de PDF completo: editar texto e imagens originais, comentar, organizar páginas, formulários, assinatura ICP-Brasil, OCR e conversão para Word, Excel, PowerPoint e EPUB — tudo no seu computador.**

Livre · Gratuito · Sem cadastro · Windows, Linux, macOS, Android, iPhone e iPad · Português, English e Español

[![Última versão](https://img.shields.io/github/v/release/cliqueprojeto/GCP-PDF?label=vers%C3%A3o&color=8b5cf6)](https://github.com/cliqueprojeto/GCP-PDF/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/cliqueprojeto/GCP-PDF/total?color=4cc3f5)](https://github.com/cliqueprojeto/GCP-PDF/releases)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-GPL--3.0-34d399)](LICENSE)
![Plataformas](https://img.shields.io/badge/Windows%20%C2%B7%20Linux%20%C2%B7%20macOS%20%C2%B7%20Android%20%C2%B7%20iOS%20%C2%B7%20iPadOS-ec4899)
![Idiomas](https://img.shields.io/badge/PT%20%C2%B7%20EN%20%C2%B7%20ES-f59e0b)

**[⬇️ Baixar](#️-download-e-instalação)** · **[✨ Recursos](#-recursos)** · **[🖼️ Telas](#️-telas)** · **[🔐 Segurança](#-segurança-e-privacidade)** · **[📜 Versões](HISTORICO.md)** · **[❤️ Apoie](#️-apoie-o-projeto)**

🇧🇷 Português · [🇺🇸 English](#-english) · [🇪🇸 Español](#-español)

<img src="docs/screenshots/01-inicio.png" width="900" alt="Tela inicial do GCP-PDF" />

</div>

---

## Sobre

O **GCP-PDF** faz parte da série de aplicativos **GCP** da [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br). Ele reúne num só programa o que normalmente exige vários:

- **Leitor completo** de PDF, livros EPUB e quadrinhos (CBZ, CBR e CB7), com abas, marcadores, modo leitura e retomada de onde você parou.
- **Editor de verdade**: altera o texto e as imagens originais da página mantendo fonte, tamanho e cor, além de comentários, carimbos, formas e medidas.
- **Escritório de documentos**: organizar páginas, criar e preencher formulários, assinar com certificado digital **ICP-Brasil e gov.br**, proteger com senha, reconhecer texto (OCR) e converter para **Word, Excel, PowerPoint e EPUB** com o layout preservado.

Os arquivos ficam **sempre no seu computador**: sem conta, sem envio para servidores e sem anúncios.

## 🆕 Novidades recentes

| Versão | Destaques |
|---|---|
| **0.19.0** | **Edição livre**: a caixa de texto cresce sozinha ou pelas alças, sem o aviso de espaço; textos e imagens são arrastados e excluídos direto na página; botão **Justificar**; dicas no rodapé, sem mover a página. **Conversão para Word, Excel e PowerPoint mais fiel** em PDFs com degradês, cartões, colunas, molduras e códigos de barras. Campo já assinado sem "Assinar aqui" por cima |
| **0.18.0** | **GCP-PDF para iPhone e iPad** com a mesma interface e os mesmos recursos, sem conta de desenvolvedor; permissões liberadas por botões; aviso de versão nova e **atualização dentro do próprio aplicativo**, sem reinstalar; OCR em inglês e espanhol também no Android |
| **0.17.2** | **Linux sem senha de cofre**: chaves de API de IA e backup/sincronização com o Google Drive salvam de forma 100% automática com proteção local (AES-256-GCM), sem exigir KWallet, Chaveiro do GNOME ou cofre do sistema |
| **0.17.1** | **Windows (WIA) validado em scanner Brother ADS-1000W** (ADF, lote contínuo, duplex e UTF-8 corrigidos); **compactação de PDF aprimorada** com novo modo **Alvo de tamanho (MB)**, compressão inteligente na digitalização e atalho direto para comprimir e dividir por tamanho |
| **0.17.0** | **Digitalização renovada**: correção definitiva no Windows (WIA) para Brother ADS-1000W e scanners WIA 2.0; interface redesenhada sem elementos estourados; **lote contínuo (ADF)** e **duplex** no Windows, Linux e macOS (USB e Wi-Fi); **intercalação frente/verso** para duplex manual; **diagnóstico inteligente e assistente de drivers** para scanners e impressoras |
| **0.16.0** | **Links clicáveis** nos documentos; **backup e sincronização com o Google Drive** das assinaturas e configurações; **formulários** com data no formato do idioma, ferramentas de CPF, CNPJ, CEP, telefone, moeda e formato personalizado com máscara ao digitar; **campo de assinatura** que assina com imagem ou certificado; **atualizações instaladas pelo próprio programa** no Linux, macOS e Android |
| **0.15.0** | Prévia de impressão por folha, controle de papel, margens e escala, contraste revisado nos seis temas e melhor reconhecimento dos modos de cor do scanner no Linux |
| **0.14.1** | Conversões para Word e PowerPoint sem textos sobrepostos em tabelas e formulários; páginas escaneadas com OCR antigo viram texto editável; no Android, o toque posiciona o cursor na edição e a tela Organizar rola com o dedo |
| **0.14.0** | **GCP-PDF para Android** (celular e tablet); assinaturas **ICP-Brasil e gov.br** reconhecidas em qualquer sistema; novo carimbo de assinatura com SHA-256; OCR oferecido na conversão de PDFs escaneados; interface completa em inglês e espanhol |
| **0.13.2** | **Converter para PDF** também converte PowerPoint (`.pptx`) sem Office nem LibreOffice; planilhas e documentos do Word mais fiéis |
| **0.13.1** | Word e Excel idênticos ao original em **Converter para PDF** e **Combinar em um PDF**; atualizações pelo `pacman -Syu` e pelo Pamac no Arch, BigLinux e Manjaro |

O histórico completo está em [HISTORICO.md](HISTORICO.md).

## ✨ Recursos

### 📖 Ler

| | Recurso | Detalhes |
|---|---|---|
| 📄 | **PDF** | Contínuo, página única ou duas páginas, zoom, tela cheia, modo leitura e filtros (sépia, papel, noturno, cinza, contraste); volta à página onde você parou |
| 🗂️ | **Abas e início** | Arquivos recentes, busca, abas reorganizáveis e destacáveis em outra janela |
| 🔎 | **Navegação** | Pesquisa na barra superior, marcadores (manuais ou pelos títulos), miniaturas e painel Propriedades deslizante |
| 📚 | **Livros EPUB** | Fontes, margens, alinhamento, temas, uma ou duas páginas ou rolagem, efeito de virar página, rolagem automática, notas de rodapé em janela, destaques em quatro cores, tempo restante pelo seu ritmo e "Mapear capítulos" para livros sem sumário |
| 💬 | **Quadrinhos e mangás** | CBZ, CBR e CB7 em uma ou duas páginas ou rolagem vertical, leitura da direita para a esquerda, zoom, ferramenta mão e passagem automática |

### ✏️ Comentar, revisar e editar

| | Recurso | Detalhes |
|---|---|---|
| 💬 | **Comentários** | Balões com respostas presos ao texto ou à margem, com seta até o trecho e painel que leva direto a cada um |
| 🖍️ | **Marcação de texto** | Destaque, sublinhado, tachado e ondulado aplicados ao selecionar, reconhecidos por outros leitores |
| 🧰 | **Anotações** | Caixas de texto, carimbos (com "efeito batido"), formas, desenho à mão livre, medidas em centímetros, "Minhas cores" e copiar/colar/duplicar |
| 🔤 | **Texto original** | Edita parágrafos, listas e células de tabela como blocos, mantendo fonte, tamanho, cor e espaçamento, com desfazer e refazer |
| 🖼️ | **Imagens originais** | Mover, redimensionar, girar, espelhar, substituir, recortar, ajustar cores e salvar como arquivo |
| 📚 | **Revisar** | Sinônimos e tradução PT/EN/ES com dicionários locais, comparação de dois PDFs, estatísticas e propriedades |

### 🗂️ Organizar e formulários

- **Páginas**: girar, excluir, extrair, copiar, colar e reordenar arrastando; combinar vários arquivos e dividir em partes; numeração de páginas e **Bates**.
- **Imprimir no computador**: prévia por folha com A4 e margem de 10 mm por padrão, orientação, formatos de papel predefinidos e personalizados, escala, até 16 páginas por folha, atualização de impressoras **USB e Wi-Fi**, diagnóstico de drivers e acesso ao diálogo do sistema.
- **Criar e digitalizar**: PDFs em branco com papel e orientação; digitalização por scanner **USB e Wi-Fi** com **lote contínuo (ADF)**, **frente e verso (duplex)**, intercalação manual frente/verso, **OCR local** automático e **diagnóstico inteligente de drivers** ([detalhes](docs/digitalizacao.md)).
- **Formulários**: campos de texto, data, hora, moeda, número, porcentagem, CPF, CNPJ, CEP, celular, telefone, seleção, lista, imagem, assinatura e botões com ações; data no formato do seu idioma, máscara automática ao digitar e **formato personalizado** (9 número, A letra, O letra ou número, X qualquer); campo de assinatura que assina com a sua imagem ou com certificado digital dentro do próprio campo; reconhecimento automático e exportação em CSV.

### ✍️ Assinar e proteger

- **Certificado digital ICP-Brasil** (A1 em arquivo ou A3 em token/cartão) com prévia do carimbo no tamanho exato; arquivos assinados aparecem como válidos no [Validador do ITI](https://validar.iti.gov.br/). As cadeias públicas da ICP-Brasil e do gov.br já vêm no programa.
- **Assinatura por imagem** com remoção local do fundo, prévia clara/escura e recorte automático.
- **Verificação** das assinaturas de um documento, **senha**, remoção de dados ocultos e edição das propriedades. Um PDF assinado nunca é sobrescrito por engano.

### 🔄 Converter

| | Para | Destaques |
|---|---|---|
| 📝 | **Word** | Texto corrido com margens reais, listas, tabelas com células mescladas, cabeçalho e rodapé; fontes incorporadas quando a licença permite |
| 📊 | **Excel e PowerPoint** | Cada célula no seu lugar e números como números; slides com formas, molduras e fundos editáveis |
| 📚 | **EPUB** | Capítulos automáticos, sumário, notas com ida e volta, capa gerada e metadados para Apple Livros, Google Play Livros, Kobo e Calibre |
| 🔤 | **OCR** | Português, inglês e espanhol no próprio computador; o texto reconhecido substitui o desenho das letras, sem camadas sobrepostas |
| 📄 | **Para PDF** | Word, Excel e PowerPoint com o layout original e texto selecionável, mesmo sem Office; compressão em vários níveis com prévia do tamanho |

### 🎨 Interface

- **Seis temas**: Lavanda, Brisa e Areia (claros); Ametista, Oceano e Floresta (escuros).
- **Português, inglês e espanhol**, com idioma da interface e do OCR escolhidos separadamente.
- **Ações rápidas no gerenciador de arquivos** (Explorador, Nautilus, Dolphin, Nemo, Thunar, Caja e Finder): **Combinar em um PDF** e **Converter para PDF** pelo botão direito.
- **Assistente de IA opcional** para perguntas e explicações sobre o documento, com o provedor que você configurar.
- **Links clicáveis**: sites, e-mails e links internos dos documentos abrem com um clique, inclusive endereços escritos como texto.
- **Backup e sincronização**: assinaturas, tema, idiomas, cores, dicionário, carimbos e preferências em um arquivo (com senha opcional) ou sincronizados entre computadores pelo **Google Drive** (o programa só acessa a própria pasta).
- **Atualizações** verificadas ao abrir, conferidas pelo SHA-256 e instaladas pelo próprio programa, por cima da versão atual, sem desinstalar.

## ⬇️ Download e instalação

Baixe o arquivo do seu sistema na [página da última versão](https://github.com/cliqueprojeto/GCP-PDF/releases/latest).

| Sistema | Arquivo | Como instalar |
|---|---|---|
| **Windows 10/11** | `GCP-PDF-Instalador-x.y.z-x64.exe` | Dê dois cliques e avance; cria atalhos e as ações no botão direito do Explorador. |
| **Windows (sem instalar)** | `GCP-PDF-Portatil-x.y.z-x64.exe` | Dois cliques e use, inclusive a partir de um pendrive. |
| **Arch, BigLinux, Manjaro** | `gcp-pdf-bin-x.y.z-1-x86_64.pkg.tar.zst` | Abra pelo Pamac (**Instalar pacotes locais**); as versões seguintes chegam pelo `pacman -Syu` e pelo Pamac. |
| **Debian, Ubuntu, Mint** | `GCP-PDF-x.y.z-linux-amd64.deb` | Dê dois cliques e escolha **Instalar**. |
| **Fedora, openSUSE** | `GCP-PDF-x.y.z-linux-x86_64.rpm` | Dê dois cliques e escolha **Instalar**. |
| **Qualquer Linux** | `GCP-PDF-x.y.z-linux-x86_64.AppImage` | Torne executável e abra (requer FUSE 2). |
| **macOS Apple Silicon** | `GCP-PDF-x.y.z-macOS-arm64.dmg` | Abra o DMG e arraste o GCP-PDF para **Aplicativos**. |
| **macOS Intel** | `GCP-PDF-x.y.z-macOS-x64.dmg` | Abra o DMG e arraste o GCP-PDF para **Aplicativos**. |
| **Android (celular e tablet)** | `GCP-PDF-x.y.z-android-arm64-v8a.apk` | Baixe pelo celular, toque no arquivo, permita *Instalar apps desconhecidos* e confirme. Há também `-armeabi-v7a.apk` (aparelhos mais simples) e o universal `-android.apk`. |
| **iPhone e iPad (iOS/iPadOS 16.4+)** | `GCP-PDF-x.y.z-ios.ipa` | Instale pelo cabo USB, com o iloader e o seu Apple ID gratuito. **[Passo a passo →](docs/instalar-iphone-ipad.md)** |

<details>
<summary><b>Instalar pelo terminal (Linux)</b></summary>

```bash
# Arch / BigLinux / Manjaro
sudo pacman -U ./gcp-pdf-bin-*-x86_64.pkg.tar.zst

# Debian / Ubuntu / Mint
sudo apt install ./GCP-PDF-*-linux-amd64.deb

# Fedora
sudo dnf install ./GCP-PDF-*-linux-x86_64.rpm
```

Sem FUSE, extraia o AppImage com `./arquivo.AppImage --appimage-extract` e execute `squashfs-root/AppRun`. Veja também [instalação, atualizações e receita compatível com AUR](packaging/archlinux/README.md).
</details>

<details>
<summary><b>Avisos no primeiro uso (Windows e macOS)</b></summary>

- **Windows:** o instalador ainda não tem assinatura digital de código; se aparecer "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**.
- **macOS:** os pacotes têm assinatura local (ad hoc), sem notarização. Na primeira abertura, vá a **Ajustes do Sistema › Privacidade e Segurança › Abrir Mesmo Assim**.
</details>

<details>
<summary><b>Atualizações</b></summary>

O programa verifica atualizações ao abrir (frequência em **Configurações › Atualizações**) e avisa quando há versão nova. Ela é baixada, conferida pelo SHA-256 e instalada por cima da atual, sem desinstalar e mantendo seus arquivos e configurações: no Windows pelo instalador; no Linux pelo mesmo tipo de pacote instalado (`.deb`, `.rpm`, AppImage ou o pacote do Arch), pedindo a senha de administrador pela janela do sistema; no macOS trocando o aplicativo ao fechar; no Android, o sistema oferece **Atualizar** sobre o app instalado; no iPhone e no iPad, o próprio aplicativo aplica a versão nova e reabre atualizado (se a parte nativa mudar, instale o `.ipa` novo por cima, pelo cabo ou pelo SideStore). No Arch, BigLinux e Manjaro, as atualizações chegam também pelo pacman e pelo Pamac. As versões até a 0.15.0 instalam a 0.16.0 pela página de downloads uma última vez; daí em diante, pelo próprio programa.
</details>

<details>
<summary><b>Certificado digital A1 e A3</b></summary>

Escolha o arquivo `.pfx`/`.p12` em **Assinar › Escolher arquivo A1**, informe a senha e assine — a senha não fica salva e a assinatura é verificada antes de gravar o PDF. No Windows, os certificados do repositório do sistema e os tokens A3 aparecem na lista; no macOS, também as identidades do Chaves. Tokens/cartões A3 fora do Windows ainda não são suportados.
</details>

<details>
<summary><b>Ações rápidas no gerenciador de arquivos</b></summary>

Depois da primeira abertura, **Combinar em um PDF** e **Converter para PDF** aparecem em **Scripts › GCP-PDF** (Nautilus/Caja), no submenu **GCP-PDF** (Dolphin) e com o prefixo GCP-PDF (Nemo e Thunar). No macOS, em **Ações Rápidas** ou **Serviços**. Podem ser desativadas em **Configurações › Ações rápidas nos arquivos**.

**Converter para PDF** usa o Microsoft Office (Windows) ou o LibreOffice quando instalados; senão, o conversor próprio para `.docx`, `.xlsx` e `.pptx`. Formatos antigos (`.doc`, `.xls`, `.ppt`, `.odt`, `.ods`, `.odp`, `.rtf`) precisam do Office ou do LibreOffice.
</details>

<details>
<summary><b>Verificar a integridade do download</b></summary>

Os hashes SHA-256 ficam em `SHA256SUMS-linux-macOS.txt`, `SHA256SUMS-ArchLinux.txt`, `SHA256SUMS-Android.txt` e `SHA256SUMS-iOS.txt` na própria release:

```bash
sha256sum -c SHA256SUMS-linux-macOS.txt --ignore-missing
```
</details>

## 🖼️ Telas

> Capturas do aplicativo em temas claros e escuros com documentos de demonstração.

| Editar | Comentários |
|---|---|
| <img src="docs/screenshots/02-editar.png" alt="Edição do texto e das imagens originais" /> | <img src="docs/screenshots/03-comentarios.png" alt="Comentários" /> |
| **Organizar páginas** | **Formulários** |
| <img src="docs/screenshots/04-organizar.png" alt="Organizar páginas" /> | <img src="docs/screenshots/05-formularios.png" alt="Formulários" /> |
| **Converter** | **Assinar** |
| <img src="docs/screenshots/06-converter.png" alt="Converter" /> | <img src="docs/screenshots/07-assinar.png" alt="Assinar" /> |
| **Proteger** | **Revisar** |
| <img src="docs/screenshots/08-proteger.png" alt="Proteger" /> | <img src="docs/screenshots/09-revisar.png" alt="Revisar" /> |
| **Exibição** | **Assistente de IA** |
| <img src="docs/screenshots/10-exibicao.png" alt="Exibição" /> | <img src="docs/screenshots/11-ia.png" alt="Assistente de IA" /> |
| **Assinatura por imagem** | **Impressão** |
| <img src="docs/screenshots/12-assinatura-importada.png" alt="Assinatura por imagem com remoção de fundo" /> | <img src="docs/screenshots/13-impressao.png" alt="Impressão em A4 paisagem com duas páginas por folha" /> |


<img src="docs/screenshots/14-digitalizacao.png" width="900" alt="Assistente de digitalização com duas páginas de demonstração e OCR" />

## 🔐 Segurança e privacidade

- **Seus documentos ficam no seu computador**: abertos, editados e salvos localmente, sem conta e sem envio para servidores.
- **OCR, dicionários e tradução palavra a palavra funcionam sem internet**; a tradução de frases com IA é opcional e avisa antes de enviar o trecho.
- **A senha do certificado não é salva**, e cada assinatura é verificada antes de gravar o arquivo.
- **PDF assinado nunca é sobrescrito**: alterações são salvas como cópia.
- A internet só é usada para verificar atualizações no GitHub, abrir links que você escolher e recursos opcionais que você configurar.

## 📱 Android (celular e tablet)

O mesmo GCP-PDF do computador, adaptado ao toque: barra superior, ferramentas por categoria na parte de baixo, painéis deslizantes, pinça para zoom, seleção de texto por toque longo, **digitalização com a câmera** e "Abrir com" / "Compartilhar" do Android. As conversões de Word, Excel, PowerPoint, EPUB e OCR usam os mesmos motores do computador. Detalhes e compilação em [android/README.md](android/README.md).

## 🍎 iPhone e iPad

<p align="center"><img src="docs/screenshots/ios/iphone-1.png" height="420" alt="Tela inicial no iPhone" /> <img src="docs/screenshots/ios/iphone-2.png" height="420" alt="Documento aberto no iPhone" /> <img src="docs/screenshots/ios/ipad-2.png" height="420" alt="Documento aberto no iPad" /></p>

O mesmo GCP-PDF, com a mesma interface e os mesmos motores, em um aplicativo nativo em Swift: abre e salva pelo app **Arquivos** e pelo **iCloud Drive**, recebe documentos por "Abrir com", **digitaliza com a câmera** recortando a folha, imprime, compartilha e guarda as chaves no Keychain. Serve também para dar sobrevida a aparelhos antigos: basta iOS ou iPadOS 16.4.

- **Instalação sem conta de desenvolvedor**: cada pessoa instala com o próprio Apple ID gratuito. [Passo a passo com links diretos](docs/instalar-iphone-ipad.md).
- **Permissões por botão**: a primeira tela lista cada uma; se alguma foi negada, o botão abre a página certa dos Ajustes.
- **O que a Apple exige**: a assinatura gratuita vale 7 dias. O GCP-PDF avisa um dia antes, e basta instalar de novo por cima, sem desinstalar.

Detalhes e compilação em [ios/README.md](ios/README.md).

## 🛠️ Desenvolvimento

```bash
git clone https://github.com/cliqueprojeto/GCP-PDF.git
cd GCP-PDF
npm ci                     # dependências travadas
npm run dev                # programa em modo de desenvolvimento
npm test                   # testes automatizados
npm run pack:win           # instalador e portátil do Windows (no Windows)
npm run prepare:native && npm run pack:linux   # pacotes Linux
npm run pack:mac           # DMG/ZIP (no macOS da arquitetura correspondente)
npm run engine:ios && npm run pack:ios         # IPA para iPhone e iPad (no macOS com Xcode e xcodegen)
```

Requisitos: Node.js da `.nvmrc` e o npm indicado em `package.json`. O workflow **Instaladores Linux e macOS** compila em cada arquitetura, roda os testes e testa o aplicativo empacotado (abertura, renderização, edição, OCR, assinatura A1 temporária e ações rápidas) antes de publicar. Como lançar uma versão: [docs/PUBLICAR.md](docs/PUBLICAR.md).

**Tecnologias:** Electron · React · TypeScript · PDF.js · pdf-lib · Tesseract (OCR).

Sugestões e problemas: aba [Issues](https://github.com/cliqueprojeto/GCP-PDF/issues).

## ❤️ Apoie o projeto

O GCP-PDF é gratuito e sem anúncios. Se ele ajuda no seu trabalho, considere apoiar o desenvolvimento:

| PIX (Brasil) | Stripe (internacional) |
|---|---|
| <img src="docs/pix-qrcode.png" width="200" alt="QR Code PIX" /> | [**Contribuir via Stripe →**](https://donate.stripe.com/fZu4gzeBSfhbd7451F6Ri00) |
| <details><summary>Código PIX copia e cola</summary><code>00020126850014br.gov.bcb.pix0136e474b71b-7491-4eac-992f-632652e5a4eb0223DEV GESTAO CULTURAL PRO5204000053039865802BR5915BRUNO ALBERTINI6006BRASIL62200516ChromeExtensions63042B27</code></details> | Qualquer valor, checkout seguro. |

O apoio é voluntário: todas as funções estão disponíveis sem contribuição.

## 📄 Licença

**Software livre** sob a [GNU General Public License v3.0](LICENSE) ou posterior: você pode redistribuí-lo e modificá-lo nesses termos. Ele é distribuído na esperança de ser útil, mas **sem nenhuma garantia**. Os componentes de terceiros (motor de edição, fontes, modelo de OCR e bibliotecas) mantêm suas próprias licenças, listadas em [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Desenvolvido por **Bruno Albertini** · [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br).

---

## 🇺🇸 English

**GCP-PDF** is a complete PDF reader and editor that runs on your own computer — no account, no uploads, no ads. Interface in Portuguese, English and Spanish, for Windows, Linux, macOS, Android, iPhone and iPad (iOS/iPadOS 16.4+, [installed with your own free Apple ID](docs/instalar-iphone-ipad.md)).

- **Read:** PDF with tabs, bookmarks, thumbnails, reading mode and filters; EPUB books with themes, page-turn effects, highlights and reading-time estimates; comics and manga (CBZ, CBR, CB7).
- **Edit:** change the original text and images of the page keeping font, size and color; comments anchored to text, highlights, stamps, shapes, freehand drawing and measurements.
- **Organize:** rotate, delete, extract, reorder, merge and split pages; page and Bates numbering; scanner capture with local OCR.
- **Forms:** date, time, currency, number, percentage, CPF, CNPJ, CEP and phone fields with typing masks and custom formats; dates follow your language (DD/MM/YYYY or MM/DD/YYYY); signature fields signed with your image or a digital certificate; auto-detect forms and export to CSV.
- **Sign and protect:** ICP-Brasil and gov.br digital certificates (A1/A3) accepted by the ITI validator, image signatures with background removal, signature verification, passwords and hidden-data removal.
- **Convert:** to Word, Excel, PowerPoint and EPUB with faithful layout; local OCR in PT/EN/ES; Word, Excel and PowerPoint to PDF without Office; compression with size preview.
- **Extras:** clickable links in documents, backup and Google Drive sync of signatures and settings, six themes, right-click quick actions in file managers, optional AI assistant, in-app updates installed over the current version on every system.

Download the installer for your system from the [latest release](https://github.com/cliqueprojeto/GCP-PDF/releases/latest). Free software under the [GPL-3.0](LICENSE). Developed by **Bruno Albertini** · [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br).

## 🇪🇸 Español

**GCP-PDF** es un lector y editor de PDF completo que funciona en tu propio ordenador — sin cuenta, sin subir archivos y sin anuncios. Interfaz en portugués, inglés y español, para Windows, Linux, macOS, Android, iPhone y iPad (iOS/iPadOS 16.4+, [instalado con su propio Apple ID gratuito](docs/instalar-iphone-ipad.md)).

- **Leer:** PDF con pestañas, marcadores, miniaturas, modo lectura y filtros; libros EPUB con temas, efecto de pasar página, destacados y tiempo restante; cómics y manga (CBZ, CBR, CB7).
- **Editar:** cambia el texto y las imágenes originales de la página manteniendo fuente, tamaño y color; comentarios, destacados, sellos, formas, dibujo libre y medidas.
- **Organizar:** girar, eliminar, extraer, reordenar, combinar y dividir páginas; numeración de páginas y Bates; escaneo con OCR local.
- **Formularios:** campos de fecha, hora, moneda, número, porcentaje, CPF, CNPJ, CEP y teléfono con máscara al escribir y formatos personalizados; la fecha sigue tu idioma (DD/MM/AAAA o MM/DD/AAAA); campos de firma que se firman con tu imagen o con certificado digital; reconocimiento automático y exportación a CSV.
- **Firmar y proteger:** certificados digitales ICP-Brasil y gov.br (A1/A3), firma por imagen con eliminación de fondo, verificación de firmas, contraseña y eliminación de datos ocultos.
- **Convertir:** a Word, Excel, PowerPoint y EPUB con el diseño fiel; OCR local en PT/EN/ES; Word, Excel y PowerPoint a PDF sin Office; compresión con vista previa del tamaño.
- **Extras:** enlaces que se abren con un clic, copia de seguridad y sincronización con Google Drive de firmas y configuración, seis temas, acciones rápidas en el gestor de archivos, asistente de IA opcional y actualizaciones instaladas por el propio programa en todos los sistemas.

Descarga el instalador de tu sistema en la [última versión](https://github.com/cliqueprojeto/GCP-PDF/releases/latest). Software libre bajo la [GPL-3.0](LICENSE). Desarrollado por **Bruno Albertini** · [Gestão Cultural Pro](https://www.gestaoculturalpro.com.br).

---

<div align="center">

Desenvolvido por **[Bruno Albertini | Gestão Cultural Pro](https://www.gestaoculturalpro.com.br)**

<sub>Série GCP · <a href="https://github.com/cliqueprojeto">github.com/cliqueprojeto</a></sub>

</div>
