const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

const commands = [
  new SlashCommandBuilder().setName('dono').setDescription('Abrir o painel exclusivo do proprietário'),
  new SlashCommandBuilder().setName('gerar-key').setDescription('Gerar uma ou mais Keys (somente dono)')
    .addIntegerOption(o=>o.setName('quantidade').setDescription('Quantidade de Keys').setMinValue(1).setMaxValue(100).setRequired(true))
    .addIntegerOption(o=>o.setName('validade-dias').setDescription('Validade em dias (opcional)').setMinValue(1).setMaxValue(3650)),
  new SlashCommandBuilder().setName('resgatar-key').setDescription('Resgatar uma Key de uso único')
    .addStringOption(o=>o.setName('key').setDescription('Sua Key').setRequired(true)),
  new SlashCommandBuilder().setName('key-info').setDescription('Consultar o status da sua licença'),
  new SlashCommandBuilder().setName('revogar-key').setDescription('Revogar uma Key (somente dono)')
    .addStringOption(o=>o.setName('key').setDescription('Key a revogar').setRequired(true)),
  new SlashCommandBuilder().setName('config-painel').setDescription('Publicar o painel de atendimento')
    .addChannelOption(o=>o.setName('canal').setDescription('Canal onde publicar').addChannelTypes(ChannelType.GuildText).setRequired(true)),
  new SlashCommandBuilder().setName('config-canais').setDescription('Configurar categoria e cargo da equipe para um tipo de ticket')
    .addStringOption(o=>o.setName('tipo').setDescription('Tipo de atendimento').setRequired(true).addChoices(
      {name:'Suporte',value:'suporte'},{name:'Receber Evento',value:'evento'},{name:'Denunciar',value:'denuncia'},{name:'Vagas Equipe',value:'equipe'},{name:'Vagas Influencer',value:'influencer'},{name:'Reembolso',value:'reembolso'}))
    .addChannelOption(o=>o.setName('categoria').setDescription('Categoria onde os tickets serão criados').addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    .addRoleOption(o=>o.setName('equipe').setDescription('Cargo que poderá ver/atender os tickets')),
  new SlashCommandBuilder().setName('config-cargos').setDescription('Configurar o cargo padrão da equipe')
    .addRoleOption(o=>o.setName('equipe').setDescription('Cargo da equipe').setRequired(true)),
  new SlashCommandBuilder().setName('config-imagens').setDescription('Configurar logo e banner por link ou anexo')
    .addStringOption(o=>o.setName('tipo').setDescription('Imagem a configurar').setRequired(true).addChoices({name:'Logo',value:'logo'},{name:'Banner principal',value:'banner'},{name:'Banner dos tickets',value:'ticket_banner'}))
    .addStringOption(o=>o.setName('link').setDescription('URL direta da imagem (opcional)'))
    .addAttachmentOption(o=>o.setName('arquivo').setDescription('Imagem da galeria/anexo (opcional)')),
  new SlashCommandBuilder().setName('config-aviso').setDescription('Definir aviso para quem não possui Key (somente dono)')
    .addStringOption(o=>o.setName('mensagem').setDescription('Texto do aviso').setRequired(true).setMaxLength(1500)),
  new SlashCommandBuilder().setName('config-posicao').setDescription('Consultar ou definir categoria de um tipo de ticket')
    .addStringOption(o=>o.setName('tipo').setDescription('Tipo de ticket').setRequired(true).addChoices({name:'Suporte',value:'suporte'},{name:'Reembolso',value:'reembolso'},{name:'Evento',value:'evento'},{name:'Denúncia',value:'denuncia'},{name:'Equipe',value:'equipe'},{name:'Influencer',value:'influencer'}))
    .addChannelOption(o=>o.setName('categoria').setDescription('Categoria de destino').addChannelTypes(ChannelType.GuildCategory).setRequired(true)),
  new SlashCommandBuilder().setName('ticket-fechar').setDescription('Fechar o ticket atual'),
  new SlashCommandBuilder().setName('ticket-add').setDescription('Adicionar membro ao ticket atual')
    .addUserOption(o=>o.setName('membro').setDescription('Membro a adicionar').setRequired(true)),
  new SlashCommandBuilder().setName('ticket-remove').setDescription('Remover membro do ticket atual')
    .addUserOption(o=>o.setName('membro').setDescription('Membro a remover').setRequired(true)),
  new SlashCommandBuilder().setName('ticket-transcript').setDescription('Exportar as últimas mensagens do ticket atual')
].map(c=>c.toJSON());

module.exports = { commands };
