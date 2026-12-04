# Backup e sincronização com o Google Drive

Em **Configurações → Backup e sincronização**, o GCP-PDF guarda as suas assinaturas digitalizadas, o tema, os idiomas, as cores salvas, o dicionário, os carimbos personalizados, o seu nome nos comentários e as demais preferências:

- **Exportar backup / Restaurar backup**: um arquivo `.json`, com senha opcional (criptografia AES-256). Serve para guardar uma cópia ou levar tudo para outro computador. No celular, escolha o Google Drive no seletor de arquivos para salvar ou abrir o backup.
- **Conectar ao Google Drive**: entra com a sua conta Google no navegador e mantém tudo igual em todos os seus computadores. Os dados ficam na pasta **GCP-PDF** do seu Drive.

O GCP-PDF usa o escopo `drive.file`: ele só enxerga os arquivos que ele mesmo criou, nunca o restante do seu Drive. As chaves de IA não entram no backup nem na sincronização, porque ficam lacradas pelo cofre de senhas de cada computador.

## Como a sincronização decide o que vale

- **Assinaturas** são somadas: cada computador recebe as dos outros. Uma assinatura excluída continua excluída em todos.
- **Carimbos personalizados** também são somados.
- **Demais preferências** (tema, idiomas, cores, dicionário…): vale a alteração mais recente.

A sincronização automática acontece ao abrir o programa, quando a janela volta para a frente (no máximo a cada 10 minutos) e alguns segundos depois de criar ou excluir uma assinatura. O botão **Sincronizar agora** faz na hora.

## Usar o seu próprio cadastro do Google

As versões oficiais trazem o cadastro do Google pronto: basta clicar em **Conectar ao Google Drive**. Se a sua versão não trouxer (por exemplo, compilada por você), crie um cadastro gratuito em uns 10 minutos:

1. Em <https://console.cloud.google.com/projectcreate>, crie um projeto chamado **GCP-PDF**. Não é preciso cartão nem faturamento.
2. Ative a **Google Drive API** em <https://console.cloud.google.com/apis/library/drive.googleapis.com>.
3. Em <https://console.cloud.google.com/auth/overview>, clique em **Começar**: nome **GCP-PDF**, o seu e-mail de suporte, público **Externo** e e-mail de contato.
4. Em **Acesso a dados → Adicionar ou remover escopos**, marque `.../auth/drive.file`, `.../auth/userinfo.email` e `openid`. Os três são **não confidenciais**: o Google não exige verificação.
5. Em **Público-alvo**, clique em **Publicar app**. Sem isso, o Google desconecta a conta a cada 7 dias.
6. Em **Clientes → Criar cliente**, escolha **App para computador**, crie e clique em **Fazer o download do JSON**.
7. No GCP-PDF: **Configurações → Backup e sincronização → Usar meu cadastro do Google…**, escolha o arquivo baixado e clique em **Conectar ao Google Drive**.

No primeiro login, se aparecer "O Google não verificou este app", é esperado (o cadastro é seu): **Avançado → Acessar GCP-PDF**.

Nunca publique o arquivo `client_secret….json`.

## Para quem publica as versões

Os workflows de publicação embutem o cadastro a partir dos segredos do repositório `GCP_PDF_GOOGLE_CLIENT_ID` e `GCP_PDF_GOOGLE_CLIENT_SECRET` (**Settings → Secrets and variables → Actions**). Pode ser o mesmo cliente "App para computador" de outros aplicativos da série GCP, desde que o projeto do Google tenha o escopo `drive.file`.
