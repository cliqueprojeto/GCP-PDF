# Instalar o GCP-PDF no iPhone e no iPad

Para iOS ou iPadOS **16.4 ou mais recente**. É gratuito e não precisa de conta de desenvolvedor: você usa o seu próprio Apple ID.

A Apple não deixa instalar um aplicativo sem assinatura. Por isso, um aplicativo gratuito chamado **SideStore** assina o GCP-PDF com o seu Apple ID, no seu aparelho. O computador só é necessário **uma vez**, para colocar o SideStore no iPhone ou no iPad.

## 1. Prepare o aparelho e o computador (uma vez)

| Onde | O que instalar | Link |
|---|---|---|
| 📱 iPhone ou iPad | **LocalDevVPN**, da App Store. Ele deixa o SideStore falar com o próprio aparelho; não envia seus dados para fora. | [Abrir a página do SideStore com o link](https://docs.sidestore.io/docs/installation/prerequisites) |
| 💻 Computador | **iloader**, para Windows, macOS ou Linux | [Baixar o iloader](https://github.com/nab138/iloader/releases/latest) |
| 💻 Só no Windows | **iTunes**, para o computador reconhecer o aparelho | [Baixar o iTunes](https://apps.microsoft.com/detail/9pb2mz1zmb1s) |

## 2. Coloque o SideStore no aparelho (uma vez)

1. Ligue o iPhone ou o iPad ao computador pelo cabo e toque em **Confiar**.
2. Abra o **iloader** e entre com o seu Apple ID. Se preferir, crie um Apple ID só para isso.
3. Escolha o aparelho e clique em **Install SideStore (Stable)**.
4. No aparelho, libere o SideStore em **Ajustes › Geral › VPN e Gerenciamento de Dispositivo** › seu Apple ID › **Confiar**.
5. Se o sistema pedir, ligue **Ajustes › Privacidade e Segurança › Modo Desenvolvedor** e reinicie.
6. Abra o **LocalDevVPN** e toque em **Connect**. Depois abra o **SideStore**, entre com o mesmo Apple ID e toque em **7 DAYS** para confirmar que está tudo certo.

## 3. Instale o GCP-PDF

No SideStore, abra **Sources**, toque em **+** e cole este endereço:

```text
https://github.com/cliqueprojeto/GCP-PDF/releases/latest/download/altstore.json
```

Depois toque no **GCP-PDF** e em **Free** (ou **Get**).

Se preferir o arquivo, baixe o `.ipa` na [página da última versão](https://github.com/cliqueprojeto/GCP-PDF/releases/latest) e, no SideStore, toque em **My Apps › +**.

## 4. Permissões

Na primeira abertura, o GCP-PDF mostra cada permissão com um botão:

- **Câmera**: para digitalizar documentos.
- **Notificações**: para avisar de versões novas e da renovação da assinatura.

Se você negar e mudar de ideia, abra **Configurações › Permissões** no GCP-PDF: o botão **Abrir Ajustes** leva direto à página certa. Os arquivos não precisam de permissão geral: o sistema libera cada um que você escolher.

## Atualizações

O GCP-PDF avisa quando sai uma versão nova. Toque em **Baixar e instalar**: ele baixa, confere e reabre atualizado, sem reinstalar. Quando a versão também muda a parte nativa, ele abre o SideStore com ela pronta, e basta confirmar. Seus arquivos e configurações ficam.

## A cada 7 dias

A assinatura gratuita da Apple vale 7 dias. O SideStore a renova no próprio aparelho, sem computador, com o LocalDevVPN ligado. O GCP-PDF avisa um dia antes; ao tocar no aviso, o SideStore abre e basta tocar no contador de dias.

Se passar do prazo, o aplicativo não abre até ser renovado, mas **nada é apagado**. Não desinstale: renove no SideStore.

## Limites da Apple para contas gratuitas

- Até 3 aplicativos instalados assim por aparelho (o SideStore conta como um).
- Quem usa **AltStore** ou **TrollStore** pode instalar o mesmo `.ipa` por eles.
- No Brasil já é possível usar lojas alternativas, mas elas só aceitam aplicativos de conta de desenvolvedor paga e aprovados pela Apple.

## Se algo não funcionar

| O que aparece | O que fazer |
|---|---|
| "Desenvolvedor não confiável" | **Ajustes › Geral › VPN e Gerenciamento de Dispositivo › Confiar** |
| O SideStore não instala nem renova | Abra o LocalDevVPN e toque em **Connect** |
| Parou depois de atualizar o iOS | Ligue ao computador, abra o iloader e use **Manage Pairing File › Place** ao lado do SideStore |

Instruções oficiais: [SideStore](https://docs.sidestore.io/docs/installation/install) · [iloader](https://github.com/nab138/iloader).
