# Criar e digitalizar PDFs

Na barra superior, entre Abrir e Salvar, **Criar um PDF em branco** permite escolher A4, A3, A5, Carta ou Ofício, orientação e quantidade inicial (1–500 páginas). Use Organizar para acrescentar páginas depois.

O botão **Digitalizar para PDF** abre o assistente local. Escolha o scanner ou a multifuncional, a origem, resolução, cor e papel. A opção OCR está ligada inicialmente e usa o idioma de reconhecimento das Preferências. Nenhuma página é enviada à internet.

Após cada aquisição, revise a prévia, gire, reordene ou remova as páginas. Escolha **Digitalizar mais páginas** para continuar, ou **Finalizar e salvar PDF**. Também é possível inserir após a página atual de um PDF aberto; essa inserção pode ser desfeita. Cancelar a caixa Salvar mantém o documento aberto para salvar depois. Fechar o assistente com páginas pede confirmação de descarte.

## Drivers e diagnóstico por sistema

- **Windows x64:** driver compatível com WIA (USB e Wi-Fi/WSD) e serviço Aquisição de Imagens do Windows (`stisvc`). A conversão para PNG usa `.NET System.Drawing` com fallback seguro, compatível com drivers WIA 2.0 (como Brother ADS-1000W). A opção “Usar interface do scanner” abre as propriedades do driver.
- **Linux x64:** `scanimage` (SANE), `sane-airscan` (suporte universal Wi-Fi eSCL/WSD) e `ipp-usb` (suporte USB sem driver). O botão **Diagnóstico e drivers** identifica a distribuição (Arch/Omarchy, Debian/Ubuntu, Fedora, openSUSE) e instala automaticamente os pacotes universais e drivers da marca quando solicitado.
- **macOS Intel e Apple Silicon:** driver ICA / AirScan compatível com Image Capture para scanners **USB e Wi-Fi (Bonjour)**.

As origens exibidas vêm do driver. No alimentador automático (ADF), a opção **Digitalização contínua (lote)** digitaliza todas as folhas carregadas de uma vez (frente ou frente e verso, quando oferecido pelo driver). Sem duplex automático, digitalize a frente, vire o maço, digitalize o verso e use **Intercalar frente/verso** na prévia.

Em caso de erro ou equipamento não listado, abra **Diagnóstico e drivers** para verificar serviços do sistema, hardware USB/Wi-Fi detectado e buscar ou instalar o driver oficial do modelo.

## Recuperação e limites

Falhas do OCR preservam a imagem e exibem um aviso. Falhas do equipamento depois de produzir páginas preservam as imagens concluídas com o motivo de aquisição parcial. A sessão permite até 100 páginas e 256 MB de PDFs; cada imagem de entrada pode ter até 80 MB e 50 megapixels. Uma aquisição tem prazo de três minutos. Para documentos maiores, finalize um arquivo e comece outro. Não feche o aplicativo antes de salvar: a sessão de digitalização é temporária.

## Verificação da versão 0.11.0

Testes automatizados exercitam a montagem PDF, o OCR local, a prévia, a ordem, a rotação, exclusão, inserção com desfazer, erros parciais e cancelamento. O transporte de aquisição é simulado nesses testes. A enumeração WIA sem equipamento também foi executada no Windows.

**Não houve teste com scanner físico.** Compatibilidade por modelo, interface do fabricante, alimentação, atolamentos e duplex físico precisam de confirmação dos usuários com hardware. Não são recursos certificados para todos os drivers.

## Verificação da versão 0.15.0

No Linux, o backend virtual oficial do SANE foi usado para testar aquisição pela mesa e pelo alimentador, os três modos de cor e as resoluções de 75, 150, 200, 300 e 600 dpi. O teste do assistente exercitou o OCR local, a revisão das páginas e o salvamento. Os contratos com WIA, ICA e Android foram exercitados com transporte simulado. Compatibilidade por modelo, frente e verso físico e comportamento do alimentador com falhas mecânicas dependem de testes com o equipamento.

## Atualizações

O Windows baixa e confere o instalador pela opção Atualizações. Linux, macOS e Android abrem a release para baixar o pacote correspondente. Instalações feitas com o pacote Arch atualizam via Pamac ou `pacman -Syu` pelo repositório oficial [archlinux-repo](https://github.com/cliqueprojeto/GCP-PDF/releases/tag/archlinux-repo), hospedado nas releases do próprio projeto.
