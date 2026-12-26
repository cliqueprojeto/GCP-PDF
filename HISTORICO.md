# Histórico de versões do GCP-PDF

## 0.19.0 — 26/12/2026

- Editar texto do PDF: a caixa agora cresce sozinha com o que você digita, sem o aviso de que o texto ultrapassa o espaço. Títulos centralizados e valores à direita mantêm o alinhamento, e as linhas seguintes do bloco descem junto.
- Caixa de texto com oito alças para ajustar largura e altura à mão e um ícone para mover sem perder o que foi digitado.
- Ao arrastar textos, imagens, assinaturas e formas aparecem guias de alinhamento. Shift trava o eixo, Alt desliga as guias e as setas do teclado fazem o ajuste fino (Shift + seta: 10 pontos).
- Páginas giradas e textos com largura de letra modificada agora podem ser editados normalmente.
- Um campo já assinado com certificado digital não mostra mais "Assinar aqui" por cima do carimbo.
- Adicionar texto: o PDF salvo agora quebra as linhas como aparece na tela. Antes, um texto comprido podia sair numa linha só e passar da borda da página.
- Botão Justificar para o texto original e para o texto adicionado.
- As dicas da ferramenta em uso passaram para a barra do rodapé: a página não se move mais ao entrar e sair da edição.
- Mover ficou direto: arraste qualquer texto do PDF, sem abrir a edição antes. A moldura da caixa aberta também arrasta, e as setas ajustam o item escolhido. No celular, segure o texto por um instante e arraste.
- Remover ficou direto: Delete, a lixeira ao lado da caixa, o botão direito ou apagar todas as letras.
- Corrigido: depois de Desfazer, os elementos da página não podiam mais ser movidos.
- Corrigido: blocos de várias linhas não podiam ser editados em PDFs assinados digitalmente.
- Conversão para Word: degradês, desenhos recortados, molduras inclinadas e marcadores de lista desenhados não se perdem mais; palavras coloridas no meio da frase mantêm a cor; valores à direita continuam à direita; páginas curtas não geram página extra.
- Conversão para Excel: texto em colunas não se mistura mais, cartões com letra branca ficam legíveis, e imagens, desenhos e códigos de barras entram na planilha.
- Conversão para PowerPoint: códigos de barras, linhas de corte e quadros arredondados são mantidos; rótulo e valor ficam em linhas separadas, como no PDF.
- Celular: a página aberta aparece inteira na largura da tela mesmo quando o PDF tem páginas deitadas, e o botão Aplicar da edição de texto ocupa a linha toda.
- Mac: as teclas Home, End, Page Up e Page Down não tiram mais a página do lugar durante a edição de um texto.
- Arrastar um elemento obedece só ao dedo ou mouse que começou o movimento: um segundo toque não leva mais o texto para outro lugar.
- Trocar de janela no meio da edição não aplica nem fecha mais o texto: ele continua aberto na volta.


## 0.18.0 — 24/12/2026

- GCP-PDF para iPhone e iPad (iOS e iPadOS 16.4 ou mais recente): a mesma interface e os mesmos recursos, com abrir e salvar pelo app Arquivos e pelo iCloud Drive, digitalização pela câmera com recorte automático, impressão, compartilhamento e chaves guardadas no Keychain. Sem conta de desenvolvedor: cada pessoa instala com o próprio Apple ID gratuito.
- iPhone e iPad: na primeira abertura, uma tela mostra cada permissão com um botão. Se alguma foi negada antes, o botão abre direto a página do GCP-PDF nos Ajustes. A lista fica também em Configurações.
- iPhone e iPad: aviso de versão nova por notificação e atualização dentro do próprio aplicativo, sem desinstalar nem instalar por cima. Se uma atualização não abrir, a versão anterior volta sozinha.
- iPhone e iPad: lembrete um dia antes de vencer a assinatura gratuita da Apple, com atalho para renovar.
- Android: o reconhecimento de texto (OCR) em inglês e espanhol agora vem no aplicativo, como no computador.


## 0.17.2 — 11/12/2026

- Linux: chaves de API de IA e a conexão de backup/sincronização com o Google Drive agora salvam automaticamente sem exigir KWallet, Chaveiro do GNOME ou senha de cofre do sistema, funcionando em qualquer distribuição Linux.
- Armazenamento local automático protegido (AES-256-GCM com permissão restrita ao usuário) no Linux e como alternativa automática quando o cofre do sistema não estiver disponível, mantendo compatibilidade com credenciais já salvas.


## 0.17.1 — 11/12/2026

- Windows (WIA): corrigido o erro "Parâmetro incorreto" ao digitalizar no alimentador automático (ADF) de scanners Brother (como o ADS-1000W) e outros modelos WIA 2.0, mantendo a digitalização contínua em lote e frente e verso (duplex) funcionando normalmente.
- Windows (WIA): corrigida a acentuação nas mensagens do driver PowerShell (UTF-8 com BOM), garantindo também a seleção correta dos papéis Ofício e Padrão do driver.
- Compactação de PDF mais eficiente: ajuste fino de resolução (DPI) e limpeza estrutural completa (imagens alternativas, dados privados e configurações de impressão), além de páginas digitalizadas em cores/cinza já salvas com compressão inteligente sem perda visual.
- Novo modo "Alvo de tamanho (MB)" em Comprimir PDF: informe o limite desejado (como 2 MB, 5 MB ou 10 MB) para encontrar automaticamente a maior qualidade que cabe no limite, com atalho direto para comprimir e dividir em partes quando o arquivo for grande demais.
- Botão Comprimir também acessível na aba Converter antes de OCR, mantendo-o em Organizar.


## 0.17.0 — 10/12/2026

- Correção definitiva na digitalização pelo Windows (WIA) com scanners Brother (como o ADS-1000W) e outros modelos WIA 2.0: eliminada a falha de conversão de formato (InvalidCastException), com ajuste seguro de resolução e área de papel.
- Nova janela de digitalização redesenhada: layout limpo sem campos estourados e sem barras de rolagem duplas, com indicador de conexão (USB ou Wi-Fi), botão de girar todas as páginas e intercalação rápida de frente e verso para duplex manual.
- Digitalização contínua em lote (ADF) e frente e verso (duplex) aprimorados no Windows, Linux e macOS: digitalize todas as folhas do alimentador de uma só vez, com término limpo quando o papel acaba.
- Descoberta de scanners Wi-Fi e rede também no macOS (AirScan/Bonjour), além de Windows (WSD/WIA) e Linux (SANE/AirScan).
- Novo Diagnóstico inteligente e assistente de drivers para scanners e impressoras (USB e Wi-Fi): verifica serviços do sistema (WIA, Spooler, SANE, AirScan, ipp-usb, CUPS e Avahi), identifica marcas e modelos conectados, explica a causa de erros e instala pacotes universais ou abre o driver oficial do modelo com um clique.
- Janela de impressão melhorada: botão para atualizar impressoras USB e Wi-Fi sem fechar a janela, indicador de tipo de conexão, diagnóstico integrado e acesso direto ao diálogo do sistema.


## 0.16.0 — 04/12/2026

- Links nos documentos abrem com um clique: endereços de sites e e-mails, inclusive os escritos como texto, abrem no navegador ou no programa de e-mail, e links internos levam à página certa.
- Novo Backup e sincronização em Configurações: exporte e restaure em um arquivo (com senha opcional) as assinaturas digitalizadas, o tema, os idiomas, as cores, o dicionário, os carimbos e as demais preferências.
- Sincronização com o Google Drive: conecte a sua conta e mantenha as assinaturas e as configurações iguais em todos os seus computadores. O GCP-PDF só acessa a pasta que ele mesmo cria no seu Drive.
- Formulários mais completos: data no formato do seu idioma (DD/MM/AAAA em português, MM/DD/AAAA em inglês dos EUA), hora, moeda, número, porcentagem, CPF, CNPJ, CEP, celular e telefone fixo como ferramentas próprias, com ícones e máscara automática ao digitar.
- Formato personalizado nos campos: crie a sua máscara (9 número, A letra, O letra ou número, X qualquer caractere) e teste o preenchimento antes de aplicar.
- A janela de propriedades do campo agora abre com as configurações atuais do campo, sem perder o que já estava definido.
- Campos de assinatura funcionam: clique em "Assinar aqui" para colocar uma assinatura salva, criar uma nova ou assinar com certificado digital (ICP-Brasil ou gov.br) dentro do próprio campo.
- Atualizações instaladas pelo próprio programa também no Linux e no macOS: a nova versão é baixada, conferida (SHA-256) e instalada por cima, sem desinstalar. No Android, o sistema oferece "Atualizar" sobre o app instalado.


## 0.15.0 — 30/11/2026

- Impressão no computador com prévia por folha, A4 e margens de 10 mm por padrão. Escolha papel, orientação, até 16 páginas por folha, margens por lado e escala.
- A prévia avisa quando o tamanho real ou a escala personalizada corta conteúdo na folha. Use Ajustar à área útil para reduzir páginas grandes.
- Os seis temas têm melhor contraste nos textos, controles e botões. O atalho claro/escuro alterna entre as paletas correspondentes.
- Digitalização no Linux passa a respeitar os modos de cor anunciados pelo scanner SANE, inclusive preto e branco quando o driver oferece saída de um bit.


## 0.14.1 — 24/11/2026

- Conversões para Word e PowerPoint não escrevem mais textos por cima dos campos: em tabelas e formulários, rótulo e valor ficam cada um no seu lugar, com o espaçamento original das linhas.
- Páginas escaneadas que já tinham texto reconhecido (OCR) por outro programa saem com o texto editável no lugar das letras impressas, sem duplicar, mantendo a digitalização, as linhas e as assinaturas ao fundo.
- Corrigida a conversão para Word e PowerPoint que parava com erro em alguns PDFs com desenhos e textos.
- Android: tocar dentro da caixa de edição de texto posiciona o cursor sem fechar o editor, e a caixa cresce conforme o texto.
- Android: a tela Organizar rola normalmente com o dedo para chegar a todas as páginas.


## 0.14.0 — 24/11/2026

- GCP-PDF para Android: o mesmo programa do computador no celular e no tablet, adaptado ao toque, com pinça para zoom, seleção de texto por toque longo, digitalização pela câmera, “Abrir com” e “Compartilhar”. Conversões para Word, Excel e PowerPoint saem com o mesmo layout do computador.
- Assinaturas com certificado ICP-Brasil e gov.br agora aparecem como válidas no próprio GCP-PDF em qualquer sistema: as cadeias públicas do ITI vêm junto com o programa.
- Novo carimbo da assinatura com certificado digital: mais compacto, com prévia do tamanho exato antes de inserir e o código SHA-256 do documento para conferência.
- Ao converter um PDF escaneado ou com letras desenhadas para Word, PowerPoint ou Excel, o programa pergunta se deve reconhecer o texto (OCR) e não sobrepõe mais o texto reconhecido ao original.
- Edição do texto original do PDF reduz um pouco a letra quando o texto novo não cabe, em vez de recusar a alteração.
- Interface em inglês e espanhol completa nas Configurações, no conversor de EPUB, nos dicionários, nas propriedades do documento e no assistente de IA.
- Em telas de toque, a aba e o botão selecionados mantêm a cor certa do texto em todos os temas.


## 0.13.2 — 20/11/2026

- “Converter para PDF” agora também converte apresentações do PowerPoint (.pptx) sem precisar do Microsoft Office nem do LibreOffice: cada slide vira uma página com o fundo, as formas, as imagens, as tabelas e o texto selecionável.
- Planilhas do Excel com fórmulas que não têm o resultado salvo no arquivo não mostram mais “[object Object]”: a célula fica vazia, como no Excel antes de recalcular.
- Planilhas com linhas ocultas dentro de células mescladas saem alinhadas, e planilhas mais largas que a página não perdem colunas: as que não cabem vão para as páginas seguintes, como na impressão do Excel.
- Documentos do Word com cabeçalho só na primeira página não repetem esse cabeçalho nas demais, e listas numeradas que continuam em outro trecho seguem a numeração como no Word.
- Arquivos de texto (.txt) salvos no Windows mantêm os acentos ao virar PDF.
- Quando o Microsoft Office instalado não consegue converter um arquivo antigo, a mensagem mostra o motivo real em vez de pedir para instalar o Office.


## 0.13.1 — 19/11/2026

- “Converter para PDF” e “Combinar em um PDF”, no menu do botão direito do Windows, Linux e macOS, agora mantêm o documento do Word idêntico ao original: fontes, tamanhos, cores, alinhamento, espaçamentos, bordas, tabelas, listas, imagens, cabeçalho e rodapé com numeração de páginas.
- O texto do PDF gerado continua sendo texto de verdade: dá para selecionar, copiar e pesquisar, sem virar imagem.
- Planilhas do Excel convertidas para PDF mantêm a largura das colunas, as células mescladas, as cores, as bordas, os números e datas no formato brasileiro, a orientação e o ajuste à página.
- Com o LibreOffice instalado, ele também é usado para Word e Excel, como já acontecia com o Microsoft Office no Windows.
- Documentos com fotos grandes passam a ser convertidos sem falhas.


## 0.13.0 — 17/11/2026

- Conversões para Word, Excel e PowerPoint mantêm sobrescritos e subscritos, links clicáveis, sublinhados e tachados.
- Textos girados ou verticais, como títulos de colunas e carimbos laterais, são preservados nas conversões; no Excel viram células com texto girado.
- Tabelas sem bordas são reconhecidas e viram tabelas de verdade no Word, com células mescladas e fundos coloridos.
- Ao editar um texto do PDF, a caixa acompanha o que você digita, respeita o negrito, o itálico e a cor do original e aceita novas linhas no parágrafo.
- Novas ferramentas em Organizar: Marca-d’água, Cabeçalho e rodapé com numeração de páginas, Cortar páginas e Achatar formulário e comentários.
- Nova Tarja de redação em Proteger: remove de forma definitiva textos, e-mails, telefones, números de cartão e datas, ou o trecho selecionado pelo botão direito.
- Novo PDF/A em Proteger: verifica a conformidade e salva uma cópia para arquivamento de longo prazo.
- Novo botão Importar dados em Formulário: preenche os campos com um arquivo XFDF, FDF, XML, CSV ou de texto.
- PDFs protegidos por senha agora abrem pedindo a senha, para você editar uma cópia sem proteção.
- Fontes do Microsoft Office, coleções de fontes (.ttc) e fontes do Linux instaladas pelo Flatpak ou Nix passam a ser reconhecidas.
- O LibreOffice é encontrado em mais locais de instalação, e no Linux o atualizador baixa o mesmo tipo de pacote que você instalou.
- Comparar documentos considera o tamanho real das páginas e lista as mudanças na ordem das páginas.


## 0.12.0 — 12/11/2026

- Conversão para Word mais fiel: linhas, caixas, fundos e contornos viram formas editáveis que você pode mover, recolorir e redimensionar; tabelas viram tabelas de verdade e as fotos continuam como imagens.
- Conversões para Word, Excel e PowerPoint mantêm os espaços entre as palavras, as frases inteiras nas células, a fonte de cada trecho e o tamanho real das colunas na impressão.
- PDFs criados pela junção de vários arquivos, que antes não abriam, agora abrem normalmente.
- Todas as mensagens de erro aparecem em português, com uma explicação clara do que aconteceu.
- Fechar uma aba, a janela ou o programa agora pede confirmação; com alterações, você escolhe entre Salvar agora e Fechar sem salvar.
- Ao abrir arquivos, o GCP-PDF vai direto para a última pasta que você usou.
- Novo botão Duplicar nas miniaturas das páginas, no menu do botão direito e na barra do painel Páginas.
- PDFs e livros reabrem exatamente na página e na posição onde você parou, em qualquer sistema.
- O programa sempre abre com a janela maximizada, ajustada à tela do seu monitor.


## 0.11.0 — 03/11/2026

- Novo botão Criar um PDF em branco entre Abrir e Salvar, com papel A4, A3, A5, Carta ou Ofício, orientação e quantidade inicial de páginas.
- Novo assistente Digitalizar para PDF com seleção do scanner, origem, resolução, cor e papel; integração WIA no Windows, SANE no Linux e Image Capture no macOS.
- Prévia com rotação, reordenação e exclusão, digitalizações sucessivas no mesmo PDF e inserção no documento aberto com suporte a desfazer.
- OCR local automático por aquisição. Falhas de reconhecimento preservam a imagem, e aquisições parciais exibem aviso.
- Duplex depende das origens oferecidas pelo driver; o fluxo manual permite digitalizar frente e verso separadamente.
- Importante: não houve teste com scanner físico. O fluxo PDF/OCR e a interface foram testados com transporte simulado; compatibilidade com equipamentos e duplex físico precisa de validação pelos usuários.

## 0.10.0 — 01/11/2026

- Linux: PDFs em drives montados abrem pelo gerenciador de arquivos mesmo quando o drive usa identificadores sem extensão .pdf. Endereços file:// e abertura com o programa já em execução também foram corrigidos.
- Nova assinatura > Enviar imagem detecta transparência existente e preserva o PNG original sem remover seu fundo novamente.
- Para imagens com fundo opaco, a remoção local estima a cor do papel e oferece intensidade ajustável e escolha da cor do fundo, com prévia em tempo real.
- Recorte manual ou automático das margens, opção de desfazer e prévia em fundo quadriculado, branco ou escuro. O resultado ajustado é salvo em PNG transparente.
- O botão Salvar aguarda a prévia atualizada e impede salvar um recorte vazio. A imagem original não é modificada.
- Atualização disponível para Windows, Linux e macOS Intel/Apple Silicon, com estas novidades exibidas na atualização e na primeira abertura da versão nova.

## 0.9.1 — 31/10/2026

- Livros e quadrinhos: os painéis de opções recolhem ao clicar fora.
- Pesquisa no livro com botão para limpar o texto e os resultados.
- Marcadores vermelhos no leitor de livros, com a página identificada no painel de anotações.
- A leitura automática ativa a rolagem contínua e mostra um aviso em livros e quadrinhos.
- No PDF, a ação do trecho selecionado passa a se chamar "Adicionar comentário".
- O menu de seleção do livro tem botão de fechar, fecha ao clicar fora e permite pesquisar o trecho na Wikipédia e na Internet.

## 0.9.0 — 31/10/2026

- Comentários presos ao texto: selecione um trecho, clique com o botão direito e escolha "Adicionar nota ao texto". O trecho fica marcado na página e aparece resumido no balão e no painel Comentários.
- O balão do comentário agora tem uma seta que o liga ao ícone na página, mesmo quando você o arrasta para o lado.
- No painel Comentários, cada destaque mostra o trecho marcado (também os feitos em outros programas) e o clique leva direto ao ponto da página.
- Novo menu do botão direito no texto do PDF: copiar, selecionar tudo, destacar, sublinhar, tachar, sublinhado ondulado, nota ao texto, marcador, sinônimos e traduzir.
- Leitor de livros renovado: ao selecionar um trecho aparecem nota, copiar, traduzir, sinônimos, pesquisar no livro, sublinhar, marcador e destaque em quatro cores, com painel de destaques, notas e marcadores.
- Selecionar texto no livro não vira mais a página sem querer.
- Livros: alinhamento do texto (do livro, esquerda, justificado ou centralizado), rolagem contínua para cima e para baixo, velocidade da animação e rolagem automática com tempo.
- Livros sem sumário ganham o botão "Mapear capítulos", que monta o sumário pelos títulos do texto; nomes como "Start" e "Cover" aparecem em português.
- O livro reabre exatamente no trecho onde você parou, e livros e quadrinhos aparecem nos arquivos recentes com a porcentagem lida.
- Tempo restante estimado no capítulo e no livro, calculado pelo seu ritmo de leitura, e pesquisa no livro inteiro.
- Novo leitor de quadrinhos e mangás (CBZ, CBR e CB7): uma ou duas páginas ou rolagem vertical, leitura da direita para a esquerda, zoom, ferramenta mão para mover a página ampliada e passagem automática.


## 0.8.0 — 31/10/2026

- Janela de sinônimos e tradução redesenhada: controles acessíveis, resultados por sentido e uma única área de rolagem quando necessária, tanto em Revisar quanto no texto selecionado.
- Ao consultar sinônimos de um trecho, escolha a palavra desejada sem perder o texto original da seleção.
- Novo dicionário principal de português OpenWN-PT, com 37.983 verbetes com sinônimos e VERO como alternativa; inglês e espanhol mantêm bases abertas locais. Termos relacionados e antônimos deixam de aparecer como sinônimos.
- Tradução distingue palavras de siglas: “no” não é mais confundido com “NO” (noroeste).
- Seis temas para escolher: Lavanda, Brisa e Areia (claros); Ametista, Oceano e Floresta (escuros). Novas instalações escolhem na primeira abertura e podem alterar depois em Configurações › Aparência. Atualizações preservam o tema anterior.
- README com as capturas reais em tema escuro e legendas das funcionalidades.


## 0.7.1 — 31/10/2026

- Leitor de EPUB mais seguro: conteúdos especiais de livros de origem desconhecida (seções CDATA) passam a ser exibidos só como texto.


## 0.7.0 — 31/10/2026

- Editar títulos com espaçamento entre letras personalizado agora mantém o espaçamento na tela, ao gravar no PDF e ao converter para Word, PowerPoint e Excel (antes surgiam espaços entre as letras).
- Novos controles de espaçamento entre linhas e entre caracteres ao editar o texto original.
- Minhas cores: salve as cores escolhidas com o conta-gotas e exclua quando quiser; elas aparecem em todos os seletores de cor.
- Carimbos de Situação com fundo sólido a 100% de opacidade e novo controle "Efeito batido", que imita falhas, concentração e vazamento de tinta de um carimbo de borracha.
- Copiar, recortar, colar e duplicar formas, desenhos, caixas de texto, imagens e carimbos com Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+D ou pelo botão direito.
- O painel Propriedades não abre nem fecha mais sozinho: o botão à direita avisa quando há opções, e o painel desliza suavemente sobre a borda sem empurrar a página.
- Sinônimos e tradução (português, inglês e espanhol) pelo botão direito sobre o texto e na aba Revisar, com dicionários abertos que funcionam sem internet. Os idiomas padrão ficam em Configurações.
- Destacar, sublinhar e tachar agora aplicam assim que você seleciona o texto, e a ferramenta continua ativa para o próximo trecho.
- Converter para EPUB: capítulos automáticos, sumário, notas de rodapé com links de ida e volta, capa gerada ou escolhida e metadados de título, autor, ano e gênero.
- Novo modo Livro para ler EPUB: fontes, margens, temas, efeitos de virar página, passagem automática com tempo ajustável e retomada de onde você parou. Arquivos .epub abrem direto nesse modo.


## 0.6.0 — 31/10/2026

- Conversão para Word em texto corrido, como nos melhores conversores: margens reais, parágrafos que se reorganizam ao editar, listas numeradas com recuo, tabelas reais com células mescladas e sombreadas, cabeçalho e rodapé com número de página automático.
- Cartazes, slides e páginas escaneadas continuam com o layout da página preservado no Word.
- Fontes reconhecidas mesmo quando o PDF esconde o nome (por exemplo, Calibri), com negrito e itálico corretos; quando a licença permite, a fonte vai junto no Word para abrir igual em qualquer computador.
- O Word mantém espaços de formulário como "[    ]" e o texto justificado, sem texto passando das bordas das tabelas.
- Páginas escaneadas são reconhecidas automaticamente (OCR) ao converter para Word, Excel, PowerPoint ou texto, com fonte, tamanho e negrito estimados e logotipos preservados.
- Editar tudo agrupa o texto como um editor: parágrafos, listas e o conteúdo de cada célula de tabela formam uma só caixa, editada, movida e formatada de uma vez, com desfazer e refazer.
- PowerPoint com mais formas, molduras e fundos editáveis, em vez de imagem.
- Excel separa corretamente as células de tabelas com bordas desenhadas em partes e mantém quantidades e valores como números.
- O painel Pesquisar rola em janelas pequenas, com a busca e a navegação entre resultados sempre visíveis no topo.
- O menu de mais opções (…) do balão de comentário agora abre ao lado do botão, com Editar e Excluir.
- Removida uma barra de rolagem sem função que aparecia na faixa de abas.


## 0.5.1 — 30/10/2026

- As abas dos documentos agora ficam logo abaixo da faixa de ferramentas, acima do documento, como nos leitores de PDF de mesa.
- Nova caixa Pesquisar no PDF na barra do logo: ao digitar, o painel Pesquisar abre e a busca acontece sozinha; o X limpa a busca e fecha o painel.
- Salvar como ganhou um ícone próprio, diferente de Salvar.


## 0.5.0 — 30/10/2026

- Comentários não cobrem mais o texto: o ícone de um comentário fica na margem, ao lado do trecho comentado, inclusive nos comentários vindos de outros leitores.
- Os ícones de comentário podem ser arrastados para qualquer lugar da página; clicar sem arrastar abre o balão.
- O balão de um comentário aberto também pode ser movido pela faixa do topo, para não atrapalhar a leitura.
- Novo painel Propriedades encaixado à direita, no lugar da barra de formatação: aparece sozinho ao escolher uma ferramenta ou selecionar um objeto e pode ser recolhido no botão da barra direita.
- A leitura ficou estável: escolher ferramentas não empurra mais o documento para baixo.
- Localizar ferramentas, o link Gestão Cultural Pro, a situação do arquivo (Salvo/Não salvo) e a navegação de páginas foram para a barra do logo, liberando mais espaço para o documento.
- Arraste uma aba para baixo, sobre o documento, para abri-la em uma nova janela; na barra de abas o arraste continua apenas reorganizando.
- Trocar de guia na faixa de opções volta para a ferramenta Selecionar, evitando ferramentas ativas por engano.


## 0.4.1 — 30/10/2026

- Destaques, sublinhados, tachados, desenhos e formas padrão são salvos como anotações nativas do PDF, preservadas ao reabrir e reconhecidas por outros leitores.
- Anotações de outros editores podem ser selecionadas e excluídas na página ou pelo painel Comentários, com suporte a desfazer e refazer.
- Clicar em um comentário leva à página correspondente e abre o balão no documento, inclusive para comentários de outros leitores.
- Novo botão Salvar como na barra de ferramentas e no localizador, com Ctrl+Shift+S e sugestão de nome para criar uma cópia separada.
- Mensagem em português explica quando um PDF está bloqueado por outro programa e orienta salvar uma cópia em outra pasta.
- Interface em português brasileiro, inglês e espanhol, com detecção do idioma do sistema e PT-BR como padrão para idiomas não reconhecidos.
- OCR local em português, inglês e espanhol, com modelos incluídos na instalação e seleção independente do idioma do aplicativo.
- Abas podem ser reorganizadas por arraste; a aba ativa ganhou mais destaque e o nome completo do arquivo aparece ao passar o mouse.
- Card Aberto nesta janela alinhado à borda direita da lista de Arquivos recentes.
- A verificação de atualizações ao abrir o aplicativo passa a ser o padrão; preferências já escolhidas continuam disponíveis.
- Proteção por senha revisada: abertura, impressão, edição e cópia verificadas separadamente nos três modos de criptografia. O diálogo exige o preenchimento de cada senha habilitada.
- Exclusão de anotações externas preserva os marcadores, metadados e campos de formulário do documento.
- Menus nativos acompanham a escolha de português, inglês ou espanhol.


## 0.4.0 — 30/10/2026

- Destaques, sublinhados, tachados, desenhos e formas padrão são salvos como anotações nativas do PDF, preservadas ao reabrir e reconhecidas por outros leitores.
- Anotações de outros editores podem ser selecionadas e excluídas na página ou pelo painel Comentários, com suporte a desfazer e refazer.
- Clicar em um comentário leva à página correspondente e abre o balão no documento, inclusive para comentários de outros leitores.
- Novo botão Salvar como na barra de ferramentas e no localizador, com Ctrl+Shift+S e sugestão de nome para criar uma cópia separada.
- Mensagem em português explica quando um PDF está bloqueado por outro programa e orienta salvar uma cópia em outra pasta.
- Interface em português brasileiro, inglês e espanhol, com detecção do idioma do sistema e PT-BR como padrão para idiomas não reconhecidos.
- OCR local em português, inglês e espanhol, com modelos incluídos na instalação e seleção independente do idioma do aplicativo.
- Abas podem ser reorganizadas por arraste; a aba ativa ganhou mais destaque e o nome completo do arquivo aparece ao passar o mouse.
- Card Aberto nesta janela alinhado à borda direita da lista de Arquivos recentes.
- A verificação de atualizações ao abrir o aplicativo passa a ser o padrão; preferências já escolhidas continuam disponíveis.
- Proteção por senha revisada: abertura, impressão, edição e cópia verificadas separadamente nos três modos de criptografia. O diálogo exige o preenchimento de cada senha habilitada.


## 0.3.7 — 30/10/2026

- Ao arrastar uma imagem do PDF, a tela não pula nem pisca mais, e a própria imagem acompanha o mouse até você soltar.
- Barras de rolagem mais largas em todo o programa, mais fáceis de clicar e arrastar.
- Tela inicial: o cartão do documento aberto ficou mais próximo do título e mais organizado.
- IA: o modelo padrão agora é o gemini-3.5-flash-lite, que funciona com a chave gratuita do Google. O botão "Encontrar melhor modelo" escolhe um modelo mais completo quando a sua chave tem faturamento.
- Atualizações: o programa procura e baixa as novas versões direto do GitHub, sem precisar de token ou de cadastro.


## 0.3.6 — 30/10/2026

- Configurações de IA: novos botões para ver os modelos da sua chave, testar o modelo e encontrar automaticamente um modelo que funcione na chave gratuita do Google AI Studio.
- Quando um modelo não tem uso gratuito, a mensagem agora explica isso claramente (antes dizia que as requisições diárias tinham acabado).


## 0.3.5 — 30/10/2026

- Nova página inicial com arquivos recentes, busca e opções para remover itens ou limpar o histórico.
- Volte ao início pela logo ou pelo botão de casinha, mantendo seus documentos abertos nas abas.
- A leitura continua na página e na posição onde você parou, inclusive na primeira página.
- Consulte as estatísticas diárias de IA neste computador e receba mensagens claras quando o provedor atingir um limite.
- Melhoramos as mensagens em português quando a IA envia uma resposta inesperada.
- A publicação de novas versões ficou mais segura, com testes e recuperação em caso de falha no envio.
- Edite o texto e clique fora da caixa para aplicar. Se a mudança não couber, seu rascunho será mantido para você ajustar.
- PDFs assinados têm proteção reforçada: editar textos, imagens ou páginas não permite sobrescrever o arquivo original assinado.
- A assinatura digital recém-criada é conferida antes de salvar o arquivo. A verificação também informa quando há alterações não salvas.
- As miniaturas têm mais espaço: a orientação para arrastar páginas aparece apenas como dica ao passar o mouse.


## 0.3.4 — 30/10/2026

- A assinatura com certificado digital (ICP-Brasil) continua válida depois de aberta no programa e aparece como válida, igual ao validador do ITI.
- Comentários: o balão fica sempre visível e fecha com Esc ou clicando fora.
- Formulários: caixas de seleção mais limpas, campo de imagem funcionando e botões com ação (abrir link, ir para página, limpar, imprimir).
- Marcadores: crie, renomeie e organize marcadores, ou gere automaticamente a partir dos títulos.
- O programa volta para a última página que você estava lendo.
- Atualizações automáticas pelo próprio programa.
