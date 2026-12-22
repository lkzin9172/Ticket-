TICKET PRO BOT

Bot profissional de atendimento para Discord, desenvolvido em Node.js com Discord.js e PostgreSQL.

Recursos

- Sistema de tickets com menus e botões.
- Suporte a múltiplos servidores.
- Configuração individual para cada servidor.
- Gerador de Keys de uso único.
- Resgate de Keys.
- Armazenamento permanente das Keys no PostgreSQL.
- Registro do ID Discord de quem resgatou.
- Painel exclusivo do proprietário através de "/dono".
- Configuração de banners e logos.
- Configuração de canais, categorias e cargos.
- Histórico de atendimento.

Variáveis da Railway

Configure as seguintes variáveis:

DISCORD_TOKEN=
CLIENT_ID=
OWNER_DISCORD_ID=
DATABASE_URL=
PGSSL=true

Instalação

1. Envie o projeto para o GitHub.
2. Conecte o repositório à Railway.
3. Adicione um banco PostgreSQL.
4. Configure as variáveis de ambiente.
5. Faça o deploy.
6. Convide o bot para os servidores desejados.

Banco de dados

O PostgreSQL mantém os registros das Keys, usuários que realizaram resgates e configurações persistentes.

Proprietário

O comando "/dono" é restrito ao usuário definido em "OWNER_DISCORD_ID".

Hospedagem

- Node.js
- Discord.js
- PostgreSQL
- Railway
- GitHub
