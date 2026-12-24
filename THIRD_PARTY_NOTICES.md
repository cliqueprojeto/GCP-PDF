# Créditos e componentes de terceiros

GCP-PDF: desenvolvido por Bruno Albertini | Gestão Cultural Pro — https://gestaoculturalpro.com.br/
Distribuído sob a GNU General Public License, versão 3 ou posterior (arquivo LICENSE).

A identidade visual, o ícone e a interface do GCP-PDF são próprios. Nenhum ícone, fonte, imagem ou código do Adobe Acrobat ou do Wondershare PDFelement foi copiado.

## Componentes incluídos

- **Aplicativo Android** — o mesmo código da versão de computador (interface e motores) executado no WebView do sistema Android (Chromium, BSD), com uma camada nativa em Kotlin e AndroidX (Apache-2.0). Inclui o motor de edição PdfCraft CLI 0.15.0 compilado a partir do código-fonte oficial para ARM64, ARMv7 e x86_64 (`scripts/build-android-engine.sh`), e as fontes métricas Carlito (The Carlito Project Authors, OFL-1.1), Caladea (The Caladea Project Authors, OFL-1.1) e Liberation Sans/Serif/Mono 2 (Google e Red Hat, OFL-1.1), usadas no lugar de Calibri, Cambria, Arial, Times New Roman e Courier New para que as conversões de Word, Excel e PowerPoint mantenham o mesmo layout do computador. As licenças acompanham o APK em `assets/app/licenses` e `assets/app/assets/pdfcraft`.
- **Aplicativo para iPhone e iPad** — o mesmo código da versão de computador (interface e motores) executado no WebKit do próprio sistema, com uma camada nativa em Swift. Inclui o motor de edição PdfCraft 0.15.0 (MIT OU Apache-2.0) compilado como biblioteca a partir do código oficial, mais as fontes Carlito, Caladea e Liberation (SIL OFL 1.1).

- **Motor de edição de PDF** — baseado no PdfCraft CLI (ArtCraft Team e colaboradores do PdfCraft), sob MIT OU Apache-2.0. As licenças e o NOTICE originais estão em `assets/pdfcraft`. Este crédito não substitui os créditos dos autores do motor.
- **Cadeias de certificados ICP-Brasil e gov.br** (`assets/icp-brasil/icp-brasil.pem`) — certificados públicos das autoridades certificadoras publicados pelo ITI (Instituto Nacional de Tecnologia da Informação) em acraiz.icpbrasil.gov.br e repo.iti.br; origem, data e SHA-256 em `assets/icp-brasil/fonte.json`. Servem só para reconhecer a cadeia ao verificar assinaturas.
- **Fonte Inter** — SIL Open Font License 1.1 (`assets/OFL-Inter.txt`); a interface também usa o pacote `@fontsource/inter`, sob OFL.
- **Modelos de OCR em português, inglês e espanhol** (`por.traineddata`, `eng.traineddata`, `spa.traineddata`) — repositório oficial tesseract-ocr/tessdata_fast, tag 4.1.0, sob Apache-2.0 (`assets/tessdata/LICENSE`). O reconhecimento de texto roda no computador; nenhuma página é enviada para OCR remoto.
- **Dicionários de sinônimos** (`assets/dictionaries/synonyms-*.dat.gz`, formato MyThes dos dicionários do LibreOffice, convertidos para UTF-8): português do Brasil — Projeto VERO/Raimundo Moura e comunidade LibreOffice Brasil, LGPLv3 e MPL; espanhol — OpenThesaurus Tesauro Español (Marcelo Garrone), LGPL 2.1; inglês — th_en_US_v2 baseado no WordNet (Princeton University), licença WordNet.
- **Dicionários de tradução** (`assets/dictionaries/*-*.tsv.gz`) — WikDict (https://www.wikdict.com), dados dos colaboradores do Wiktionary, sob Creative Commons Atribuição-CompartilhaIgual 3.0. Detalhes e formato em `assets/dictionaries/LEIA-ME.txt`; gerados por `scripts/prepare-dictionaries.mjs`.
- **Leitura de quadrinhos (CBZ, CBR, CB7)** — libarchive-wasm (ofk, licença MIT), uma compilação para WebAssembly da libarchive (Tim Kientzle e colaboradores do projeto libarchive, licença BSD de 2 cláusulas). Só lê os arquivos; o GCP-PDF não cria arquivos RAR. Os testes usam duas amostras RAR da suíte de testes da libarchive (BSD de 2 cláusulas).
- **Bibliotecas** — Electron/Chromium, React, PDF.js, pdf-lib, fontkit, Lucide, docx, ExcelJS, PptxGenJS, Tesseract.js, @napi-rs/canvas, fflate, xmldom e QRCode, cada uma com sua licença no respectivo pacote. O `package-lock.json` fixa as versões e a integridade de cada dependência.

## Apoio ao projeto

O botão "Apoie o projeto" mostra um QR Code PIX (chave aleatória de doação do autor) e um link de doação pelo Stripe. O programa não processa pagamentos nem recebe dados bancários: o link só é aberto no navegador quando você clica.

## OpenWN-PT (sinônimos em português)

Alexandre Rademaker, Valeria de Paiva e colaboradores. Dados do OpenWordnet-PT distribuídos pelo Open Multilingual Wordnet, snapshot 406bf83b3c507a3d1f26e88252d5d66893fd36bf, sob CC BY-SA 3.0 conforme a licença deste snapshot. Fonte, revisão, SHA-256 e transformação em `assets/dictionaries/openwordnet-source.json`; licença em `assets/dictionaries/licenses/OpenWN-PT.txt`. Grupos de lemas com o mesmo sentido foram convertidos para MyThes UTF-8, sem relações de antônimos/hiperônimos. O arquivo convertido permanece sob CC BY-SA 3.0.

Fonte: https://github.com/omwn/omw-data/tree/406bf83b3c507a3d1f26e88252d5d66893fd36bf/wns/por
