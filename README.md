# Ticket Pro Bot

Bot de tickets Discord com Discord.js v14 e PostgreSQL. Preparado para GitHub + Railway e edição pelo Android.

## Recursos
- Painel de atendimento com menu: Suporte, Receber Evento, Denunciar, Vagas Equipe, Vagas Influencer e Reembolso.
- Tickets privados com botões Assumir, Chamar staff, Menu staff e Fechar.
- Categorias e cargos configuráveis por tipo de ticket.
- Logo e banners configuráveis por URL HTTPS direta ou anexo.
- Licenças de uso único, vinculadas ao ID Discord e persistidas no PostgreSQL.
- `/dono` e geração/revogação de Keys restritos ao ID configurado em `OWNER_DISCORD_ID`.
- Aviso configurável para usuários sem licença.
- Transcript TXT e comandos para adicionar/remover membros.

## Instalação
1. Crie uma aplicação e um bot no Discord Developer Portal.
2. Convide o bot com os escopos `bot` e `applications.commands`. Permissões recomendadas: Manage Channels, View Channels, Send Messages, Embed Links, Attach Files, Read Message History e Manage Roles (somente se precisar gerenciar permissões de canais; o bot não atribui cargos).
3. Crie um projeto no Railway e adicione PostgreSQL.
4. No GitHub, envie todos os arquivos desta pasta para um repositório.
5. No Railway, conecte o repositório e configure as variáveis:
   - `DISCORD_TOKEN`: token do bot (nunca publique no GitHub).
   - `CLIENT_ID`: Application ID do bot.
   - `OWNER_DISCORD_ID`: seu ID de usuário Discord.
   - `DATABASE_URL`: referência `DATABASE_URL` do serviço PostgreSQL.
   - `PGSSL`: `true` se a conexão exigir SSL; caso contrário `false`.
6. O Railway executará `npm start` automaticamente.
7. Publique os comandos uma vez: localmente execute `npm install` e `npm run deploy`, ou crie temporariamente um serviço/execução com `npm run deploy` usando as mesmas variáveis. Os comandos globais podem levar alguns minutos para aparecer.

## Primeira configuração no servidor
1. Use `/config-cargos equipe:@SeuCargoStaff`.
2. Use `/config-canais` para cada tipo, selecionando a categoria e, se quiser, um cargo específico.
3. Use `/config-imagens` para configurar logo e banners.
4. Use `/config-painel canal:#tickets` para publicar o painel.
5. No privado do bot, o proprietário usa `/dono` e `/gerar-key quantidade:10`.
6. Envie cada Key ao usuário correspondente. Ele usa `/resgatar-key key:...`.

## Regra de licença
A tabela `license_keys` guarda a Key, status, criador, ID do usuário que resgatou, data de resgate e validade. O resgate usa transação SQL e `SELECT ... FOR UPDATE`, impedindo que duas pessoas resgatem a mesma Key simultaneamente. Cada usuário pode manter uma licença ativa por vez. As informações permanecem após reinicializações do bot.

## Observações
- O bot não solicita nem armazena token de conta Discord de usuários. A identidade é vinculada ao ID público do Discord.
- Links de imagem devem ser HTTPS diretos e acessíveis; links de páginas de compartilhamento que não retornam `image/*` serão recusados. Anexos enviados pelo Discord são aceitos.
- Para evitar perda de dados, não remova o serviço PostgreSQL do Railway.
- Dê ao bot permissão para gerenciar canais e visualizar/enviar mensagens nas categorias configuradas.
