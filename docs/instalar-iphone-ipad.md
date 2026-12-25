# Instalar o GCP-PDF no iPhone e no iPad

Para iOS ou iPadOS **16.4 ou mais recente**. É gratuito e não precisa de conta de desenvolvedor: você usa o seu próprio Apple ID.

A Apple não deixa abrir um aplicativo sem assinatura. Por isso, um programa gratuito chamado **iloader** assina o GCP-PDF com o seu Apple ID e o instala pelo cabo USB. Funciona no Windows, no macOS e no Linux.

## 1. Prepare o computador (uma vez)

| O que baixar | Link |
|---|---|
| **iloader** | [Baixar o iloader](https://github.com/nab138/iloader/releases/latest) |
| **iTunes**, só no Windows, para o computador reconhecer o aparelho | [Baixar o iTunes](https://apps.microsoft.com/detail/9pb2mz1zmb1s) |
| **GCP-PDF** (`GCP-PDF-x.y.z-ios.ipa`) | [Página da última versão](https://github.com/cliqueprojeto/GCP-PDF/releases/latest) |

## 2. Instale pelo cabo

1. Ligue o iPhone ou o iPad ao computador, desbloqueie a tela e toque em **Confiar**.
2. Abra o **iloader**, clique em **Refresh** e selecione o aparelho em **iDevice**.
3. Em **Apple ID**, entre com o seu e-mail e a sua senha e clique em **Login**. O iloader é um programa de terceiros: se preferir, crie um Apple ID só para isso.
4. Em **Installers**, clique em **Import IPA** e escolha o arquivo `GCP-PDF-x.y.z-ios.ipa`.
5. Espere **Sign & Install App** terminar. Deixe o cabo ligado e o aparelho desbloqueado; leva alguns minutos e a tela não mostra porcentagem.

## 3. Libere no aparelho (na primeira vez)

1. **Ajustes › Geral › VPN e Gerenciamento de Dispositivo** › seu Apple ID › **Confiar**.
2. Se o sistema pedir: **Ajustes › Privacidade e Segurança › Modo Desenvolvedor**, ligue e reinicie.
3. Abra o **GCP-PDF**.

## 4. Permissões

Na primeira abertura, o GCP-PDF mostra cada permissão com um botão:

- **Câmera**: para digitalizar documentos.
- **Notificações**: para avisar de versões novas e da renovação da assinatura.

Se você negar e mudar de ideia, abra **Configurações › Permissões** no GCP-PDF: o botão **Abrir Ajustes** leva direto à página certa. Os arquivos não precisam de permissão geral: o sistema libera cada um que você escolher.

## A cada 7 dias

A assinatura gratuita da Apple vale 7 dias, e o GCP-PDF avisa um dia antes. Para renovar, repita o passo 2 com o **mesmo Apple ID**, por cima do aplicativo instalado.

**Não desinstale antes**: desinstalar apaga os arquivos guardados dentro do aplicativo. Se o prazo passar, ele só deixa de abrir até você renovar. Guarde uma cópia do que for importante no iCloud Drive ou em outra pasta do app Arquivos.

## Atualizações

O GCP-PDF avisa quando sai uma versão nova. Toque em **Baixar e instalar**: ele baixa, confere e reabre atualizado, sem computador. Quando a versão também mudar a parte nativa, baixe o `.ipa` novo e repita o passo 2, por cima do atual.

## Limites da Apple para contas gratuitas

- Até 3 aplicativos instalados assim por aparelho. Os vencidos também contam.
- No Brasil já é possível usar lojas alternativas, mas elas só aceitam aplicativos de conta de desenvolvedor paga e aprovados pela Apple.

## Se algo não funcionar

| O que aparece | O que fazer |
|---|---|
| "No devices found" | Desbloqueie o aparelho, toque em **Confiar** e clique em **Refresh**. Troque o cabo: alguns só carregam |
| "Auth error -29004 … environment mismatch" | No iloader, use **Reset Anisette State**, feche-o, abra de novo e refaça o login. Pode ser preciso repetir uma ou duas vezes; não insista além disso no mesmo dia |
| "Desenvolvedor não confiável" | **Ajustes › Geral › VPN e Gerenciamento de Dispositivo › Confiar** |
| "You can only have 3 sideloaded apps" | Remova um dos aplicativos instalados assim. O SideStore também conta |
| Parado em **Sign & Install App** por mais de 10 minutos | Feche o iloader, religue o cabo e repita |

## Renovar sem computador (opcional)

O **SideStore** instala e renova no próprio aparelho, mas depende do **LocalDevVPN**, que [a Apple retirou da App Store](https://github.com/jkcoxson/LocalDevVPN). Quem já o baixou antes ainda pode baixá-lo de novo em **App Store › sua conta › Apps**. Nesse caso, conecte o LocalDevVPN, abra **Sources › +** no SideStore e cole:

```text
https://github.com/cliqueprojeto/GCP-PDF/releases/latest/download/altstore.json
```

Se o SideStore estiver instalado sem o LocalDevVPN, o aviso de renovação do GCP-PDF o abre, mas a renovação não funciona por ele: use o computador, como no passo 2.

Quem usa **AltStore** ou **TrollStore** pode instalar o mesmo `.ipa` por eles.

Página do projeto: [iloader](https://github.com/nab138/iloader).
