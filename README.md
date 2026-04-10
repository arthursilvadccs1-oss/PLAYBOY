# Bot PlayBoy

Bot de boas-vindas para Discord que envia uma embed automatica quando uma pessoa entra no servidor, no estilo da imagem que voce mandou.

## Como usar

1. Copie `.env.example` para `.env`.
2. Preencha `DISCORD_TOKEN` com o token do seu bot.
3. Preencha `WELCOME_CHANNEL_ID` com o ID do canal onde a mensagem sera enviada.
4. Se quiser, ajuste `AUTO_ROLE_ID` para o cargo que deve ser entregue automaticamente ao entrar no servidor.
5. Preencha `VOICE_CHANNEL_ID` com a call em que o bot deve permanecer conectado 24/7.
6. Preencha `GIVEAWAY_PANEL_CHANNEL_ID` com o canal staff do painel de sorteios.
7. Preencha `GIVEAWAY_PUBLIC_CHANNEL_ID` com o canal publico onde os sorteios serao publicados.
8. Se quiser, adicione uma imagem em `WELCOME_THUMBNAIL_URL` para deixar a embed parecida com a da foto.
9. Rode `npm install`.
10. Rode `npm start`.

## Deploy em host

- O ponto de entrada principal do projeto agora e `index.js` na raiz.
- Em hospedagens Node.js, basta apontar o start para `node index.js`.

## Painel de sorteios

- Rode `npm run giveaway:panel` para publicar ou atualizar o painel de criacao de sorteios no canal administrativo.
- O admin clica em `Criar sorteio`, informa o premio e a data final no formato `DD/MM/AAAA HH:mm`.
- O bot publica o sorteio automaticamente no canal publico com botao de participacao e encerra sozinho na data configurada.

## Painel F4

- Rode `npm run f4:panel` para publicar ou atualizar o painel de solicitacao F4.
- O usuario clica em `Solicitar F4`, preenche `nome` e `id`, e o bot abre um topico automaticamente no mesmo canal.
- O topico marca o cargo responsavel pelo F4 e envia os dados preenchidos para a equipe acompanhar.

## Regras

- Rode `npm run rules:deploy` para publicar ou atualizar a mensagem de regras.
- O bot envia as regras em embed com visual de anuncio no canal configurado em `RULES_CHANNEL_ID`.

## Painel de avisos

- Rode `npm run announcement:panel` para publicar ou atualizar o painel de avisos da staff.
- O admin informa `titulo` e `mensagem` em um formulario.
- O bot publica o aviso no canal configurado em `ANNOUNCEMENT_PUBLIC_CHANNEL_ID`, com banner fixo de `TICKET_PANEL_BANNER_URL` e marcacao automatica do cargo definido em `ANNOUNCEMENT_ROLE_ID`.

## Importante no Discord Developer Portal

Ative estas opcoes na aba **Bot**:

- `SERVER MEMBERS INTENT`
- permissao `Manage Roles` para o bot, com o cargo dele acima do cargo automatico na hierarquia
- permissoes `View Channel` e `Connect` na call de voz onde ele deve ficar
- permissao `Send Messages`, `Embed Links` e `Read Message History` nos canais do painel e dos sorteios
- permissao `Use Application Commands` e `Send Messages in Threads` nao sao obrigatorias para o painel atual

O bot ja inicia com o intent `GuildVoiceStates` no codigo para conseguir permanecer conectado na call configurada.

Sem isso, o evento de entrada de membros nao funciona.
