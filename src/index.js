require('dotenv').config();
const crypto = require('node:crypto');
const {
  Client, GatewayIntentBits, Partials, EmbedBuilder, ActionRowBuilder,
  StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits,
  ChannelType, AttachmentBuilder
} = require('discord.js');
const { pool, initDb, getConfig, setConfig } = require('./db');

const client = new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages],partials:[Partials.Channel]});
const OWNER_ID = process.env.OWNER_DISCORD_ID;
const TYPES = {
  suporte:{label:'🎧 Suporte',description:'Dúvidas e problemas gerais.',emoji:'🎧'},
  evento:{label:'🎁 Receber Evento',description:'Receber sua premiação ou evento.',emoji:'🎁'},
  denuncia:{label:'⚠️ Denunciar',description:'Denunciar um membro ou situação.',emoji:'⚠️'},
  equipe:{label:'👥 Vagas Equipe',description:'Candidatar-se à equipe.',emoji:'👥'},
  influencer:{label:'📊 Vagas Influencer',description:'Vagas para influenciadores da organização.',emoji:'📊'},
  reembolso:{label:'💸 Reembolso',description:'Solicitar ajuda sobre reembolso.',emoji:'💸'}
};
const isOwner = id => Boolean(OWNER_ID && id === OWNER_ID);
const hasStaffRole = async (member, cfg) => {
  if (member.permissions.has(PermissionFlagsBits.ManageGuild) || isOwner(member.id)) return true;
  const ids = [cfg.staffRoleId, ...Object.values(cfg.ticketTypes||{}).map(x=>x.roleId)].filter(Boolean);
  return Boolean(member.roles?.cache && ids.some(id=>member.roles.cache.has(id)));
};
const makeKey = () => `VT-${crypto.randomBytes(4).toString('hex').toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const safeName = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-').slice(0,35);

function panelEmbed(cfg) {
  const e = new EmbedBuilder().setColor(0x2563eb).setTitle('🎫 Central de Atendimento')
    .setDescription('Escolha uma opção abaixo para qual seja sua necessidade.\n\n' + Object.entries(TYPES).filter(([k])=>k!=='reembolso').map(([k,v])=>`• ${v.label}: ${v.description}`).join('\n'));
  if (cfg.logo) e.setThumbnail(cfg.logo);
  if (cfg.banner) e.setImage(cfg.banner);
  return e;
}
function panelRow() {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('ticket:create')
    .setPlaceholder('Escolha o tipo de atendimento').addOptions(Object.entries(TYPES).map(([value,t])=>({label:t.label.replace(/^\S+\s/,''),value,description:t.description,emoji:t.emoji}))));
}
function ticketEmbed(type, user, cfg) {
  const e = new EmbedBuilder().setColor(0x2563eb).setTitle(`🎫 Ticket ${TYPES[type]?.label || type}`)
    .setDescription(`Olá ${user}!\n\nAguarde para ser atendido. A equipe responde assim que possível.\n\n**Agradecemos pela paciência!**\n\nAberto agora.`);
  if (cfg.logo) e.setThumbnail(cfg.logo);
  if (cfg.ticket_banner || cfg.banner) e.setImage(cfg.ticket_banner || cfg.banner);
  return e;
}
function ticketButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:claim').setLabel('Assumir ticket').setEmoji('🫂').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('ticket:call').setLabel('Chamar staff').setEmoji('🔔').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('ticket:staff').setLabel('Menu staff').setEmoji('🎛️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('ticket:close').setLabel('Fechar ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger)
  );
}
async function requireLicense(interaction) {
  if (isOwner(interaction.user.id)) return true;
  const {rows} = await pool.query(`SELECT id FROM license_keys WHERE redeemed_by=$1 AND status='redeemed' AND (expires_at IS NULL OR expires_at>NOW()) LIMIT 1`,[interaction.user.id]);
  if (rows.length) return true;
  const cfg = interaction.guildId ? await getConfig(interaction.guildId) : {};
  await interaction.reply({content:cfg.noKeyMessage || '🔒 Você precisa resgatar uma Key válida antes de utilizar este bot. Use **/resgatar-key**.',ephemeral:true});
  return false;
}
async function requireOwner(interaction) {
  if (isOwner(interaction.user.id)) return true;
  await interaction.reply({content:'⛔ Este comando é exclusivo do proprietário do bot.',ephemeral:true});
  return false;
}
async function requireStaff(interaction,cfg) {
  if (await hasStaffRole(interaction.member,cfg)) return true;
  await interaction.reply({content:'⛔ Você não tem permissão para administrar este ticket.',ephemeral:true});
  return false;
}
async function validateImage(url) {
  if (!url || !/^https:\/\//i.test(url)) throw new Error('Use um link HTTPS direto da imagem ou envie um anexo.');
  const r = await fetch(url,{method:'HEAD',redirect:'follow',signal:AbortSignal.timeout(8000)});
  const ct = r.headers.get('content-type') || '';
  if (!r.ok || !ct.startsWith('image/')) throw new Error('O link não retornou uma imagem acessível. Use um link direto do Discord CDN ou anexe a imagem.');
  return r.url;
}

client.once('ready',()=>console.log(`✅ Online como ${client.user.tag} | ${client.guilds.cache.size} servidor(es)`));
client.on('shardError', err => console.error('[Discord] Erro de conexão do shard:', err));
client.on('error', err => console.error('[Discord] Erro do cliente:', err));
process.on('unhandledRejection', reason => console.error('[Node] Promise rejeitada sem tratamento:', reason));
process.on('uncaughtException', err => { console.error('[Node] Exceção não tratada:', err); process.exit(1); });
client.on('interactionCreate',async interaction=>{
  try {
    if (interaction.isChatInputCommand()) {
      const {commandName:cmd,guildId,user}=interaction;
      if (cmd==='resgatar-key') {
        const key=interaction.options.getString('key',true).trim().toUpperCase();
        const cx=await pool.connect();
        try {
          await cx.query('BEGIN');
          const q=await cx.query('SELECT * FROM license_keys WHERE key_value=$1 FOR UPDATE',[key]);
          if (!q.rows.length) {await cx.query('ROLLBACK');return interaction.reply({content:'❌ Key não encontrada.',ephemeral:true});}
          const k=q.rows[0];
          if (k.status!=='available') {await cx.query('ROLLBACK');return interaction.reply({content:'❌ Esta Key já foi utilizada ou revogada.',ephemeral:true});}
          const used=await cx.query("SELECT id FROM license_keys WHERE redeemed_by=$1 AND status='redeemed' AND (expires_at IS NULL OR expires_at>NOW())",[user.id]);
          if (used.rows.length) {await cx.query('ROLLBACK');return interaction.reply({content:'⚠️ Você já possui uma Key ativa vinculada à sua conta.',ephemeral:true});}
          await cx.query("UPDATE license_keys SET status='redeemed',redeemed_by=$2,redeemed_at=NOW() WHERE id=$1",[k.id,user.id]);
          await cx.query('COMMIT');
          return interaction.reply({content:'✅ Key resgatada com sucesso! Ela agora está vinculada ao seu ID do Discord.',ephemeral:true});
        } catch(e){await cx.query('ROLLBACK');throw e;} finally{cx.release();}
      }
      if (cmd==='dono') {
        if (!await requireOwner(interaction)) return;
        const e=new EmbedBuilder().setColor(0x2563eb).setTitle('👑 Painel do Proprietário').setDescription('Gerencie Keys e configurações usando os comandos abaixo.\n\n🔑 `/gerar-key`\n🖼️ `/config-imagens`\n📢 `/config-aviso`\n📊 `/key-info`\n🚫 `/revogar-key`');
        return interaction.reply({embeds:[e],ephemeral:true});
      }
      if (cmd==='gerar-key') {
        if (!await requireOwner(interaction)) return;
        const qty=interaction.options.getInteger('quantidade',true), days=interaction.options.getInteger('validade-dias');
        const keys=Array.from({length:qty},makeKey);
        for (const key of keys) await pool.query('INSERT INTO license_keys(key_value,created_by,expires_at) VALUES($1,$2,$3)',[key,user.id,days?new Date(Date.now()+days*86400000):null]);
        return interaction.reply({content:`✅ **${qty} Key(s) gerada(s).**\nValidade: ${days?`${days} dias`:'Sem expiração'}\n\n${keys.map(k=>`\`${k}\``).join('\n')}\n\n⚠️ Cada Key pode ser resgatada uma única vez.`,ephemeral:true});
      }
      if (cmd==='revogar-key') {
        if (!await requireOwner(interaction)) return;
        const key=interaction.options.getString('key',true).trim().toUpperCase();
        const r=await pool.query("UPDATE license_keys SET status='revoked' WHERE key_value=$1 AND status<>'revoked' RETURNING id",[key]);
        return interaction.reply({content:r.rowCount?'✅ Key revogada.':'❌ Key não encontrada ou já revogada.',ephemeral:true});
      }
      if (cmd==='key-info') {
        const r=await pool.query('SELECT status,created_at,redeemed_at,expires_at,redeemed_by FROM license_keys WHERE redeemed_by=$1 ORDER BY redeemed_at DESC LIMIT 1',[user.id]);
        if (!r.rows.length) return interaction.reply({content:'Você ainda não possui uma Key resgatada.',ephemeral:true});
        const k=r.rows[0];
        return interaction.reply({content:`🔑 **Sua licença**\nStatus: ${k.status}\nResgatada em: ${k.redeemed_at?.toLocaleString('pt-BR')||'—'}\nExpira em: ${k.expires_at?.toLocaleString('pt-BR')||'Nunca'}`,ephemeral:true});
      }
      if (!await requireLicense(interaction)) return;
      const cfg=await getConfig(guildId);
      if (cmd==='config-painel') {
        if (!await requireStaff(interaction,cfg)) return;
        const channel=interaction.options.getChannel('canal',true);
        await channel.send({embeds:[panelEmbed(cfg)],components:[panelRow()]});
        return interaction.reply({content:`✅ Painel publicado em ${channel}.`,ephemeral:true});
      }
      if (cmd==='config-canais') {
        if (!await requireStaff(interaction,cfg)) return;
        const type=interaction.options.getString('tipo',true), category=interaction.options.getChannel('categoria',true), role=interaction.options.getRole('equipe');
        const ticketTypes={...(cfg.ticketTypes||{}),[type]:{categoryId:category.id,roleId:role?.id||cfg.staffRoleId||null}};
        await setConfig(guildId,{ticketTypes});
        return interaction.reply({content:`✅ ${TYPES[type].label}: categoria ${category.name} configurada${role?` e equipe ${role}`:''}.`,ephemeral:true});
      }
      if (cmd==='config-cargos') {
        if (!await requireStaff(interaction,cfg)) return;
        const role=interaction.options.getRole('equipe',true); await setConfig(guildId,{staffRoleId:role.id});
        return interaction.reply({content:`✅ Cargo da equipe configurado: ${role}.`,ephemeral:true});
      }
      if (cmd==='config-imagens') {
        if (!await requireStaff(interaction,cfg)) return;
        const type=interaction.options.getString('tipo',true), link=interaction.options.getString('link'), file=interaction.options.getAttachment('arquivo');
        if (!link && !file) return interaction.reply({content:'Envie um link ou anexe uma imagem.',ephemeral:true});
        const url=await validateImage(file?.url||link);
        await setConfig(guildId,{[type]:url});
        return interaction.reply({content:`✅ ${type==='logo'?'Logo':type==='banner'?'Banner principal':'Banner dos tickets'} atualizado.`,ephemeral:true});
      }
      if (cmd==='config-aviso') {
        if (!await requireOwner(interaction)) return;
        const msg=interaction.options.getString('mensagem',true); await setConfig(guildId,{noKeyMessage:msg});
        return interaction.reply({content:'✅ Aviso de acesso atualizado.',ephemeral:true});
      }
      if (cmd==='config-posicao') {
        if (!await requireStaff(interaction,cfg)) return;
        const type=interaction.options.getString('tipo',true), category=interaction.options.getChannel('categoria',true);
        const ticketTypes={...(cfg.ticketTypes||{}),[type]:{...(cfg.ticketTypes||{})[type],categoryId:category.id}};
        await setConfig(guildId,{ticketTypes});
        return interaction.reply({content:`✅ Tickets de ${type} serão criados na categoria ${category.name}.`,ephemeral:true});
      }
      if (cmd.startsWith('ticket-')) {
        const record=await pool.query("SELECT * FROM ticket_records WHERE channel_id=$1 AND status='open'",[interaction.channelId]);
        if (!record.rows.length) return interaction.reply({content:'Este comando só funciona dentro de um ticket aberto.',ephemeral:true});
        if (cmd==='ticket-fechar') {
          if (user.id!==record.rows[0].user_id && !await requireStaff(interaction,cfg)) return;
          await pool.query("UPDATE ticket_records SET status='closed',closed_at=NOW() WHERE channel_id=$1",[interaction.channelId]);
          await interaction.reply({content:'🔒 Ticket fechado. O canal será removido em 5 segundos.'});
          setTimeout(()=>interaction.channel.delete('Ticket fechado').catch(()=>{}),5000); return;
        }
        if (!await requireStaff(interaction,cfg)) return;
        if (cmd==='ticket-add'||cmd==='ticket-remove') {
          const member=interaction.options.getMember('membro');
          if (cmd==='ticket-add') await interaction.channel.permissionOverwrites.edit(member.id,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true});
          else await interaction.channel.permissionOverwrites.delete(member.id);
          return interaction.reply({content:cmd==='ticket-add'?`✅ ${member} adicionado.`:`✅ ${member} removido.`,ephemeral:true});
        }
        if (cmd==='ticket-transcript') {
          const msgs=await interaction.channel.messages.fetch({limit:100});
          const body=[...msgs.values()].reverse().map(m=>`[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}`).join('\n');
          const file=new AttachmentBuilder(Buffer.from(body||'Sem mensagens de texto.'),{name:`transcript-${interaction.channelId}.txt`});
          return interaction.reply({files:[file],ephemeral:true});
        }
      }
    }

    if (interaction.isStringSelectMenu() && interaction.customId==='ticket:create') {
      if (!await requireLicense(interaction)) return;
      const type=interaction.values[0], cfg=await getConfig(interaction.guildId), setup=cfg.ticketTypes?.[type];
      if (!setup?.categoryId) return interaction.reply({content:`⚙️ O tipo ${TYPES[type].label} ainda não foi configurado pela equipe.`,ephemeral:true});
      const category=await interaction.guild.channels.fetch(setup.categoryId).catch(()=>null);
      if (!category) return interaction.reply({content:'❌ A categoria configurada não existe mais. Reconfigure com /config-canais.',ephemeral:true});
      const existing=await pool.query("SELECT channel_id FROM ticket_records WHERE guild_id=$1 AND user_id=$2 AND status='open' LIMIT 1",[interaction.guildId,interaction.user.id]);
      if (existing.rows.length) return interaction.reply({content:`⚠️ Você já possui um ticket aberto: <#${existing.rows[0].channel_id}>`,ephemeral:true});
      const overwrites=[{id:interaction.guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},{id:interaction.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]}];
      const roleId=setup.roleId||cfg.staffRoleId; if (roleId) overwrites.push({id:roleId,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]});
      const channel=await interaction.guild.channels.create({name:`${safeName(interaction.user.username)}-${type}`,type:ChannelType.GuildText,parent:category.id,permissionOverwrites:overwrites,topic:`ticket-owner:${interaction.user.id};type:${type}`});
      await pool.query('INSERT INTO ticket_records(channel_id,guild_id,user_id,ticket_type) VALUES($1,$2,$3,$4)',[channel.id,interaction.guildId,interaction.user.id,type]);
      await channel.send({content:`${interaction.user}${roleId?` <@&${roleId}>`:''}`,embeds:[ticketEmbed(type,interaction.user,cfg)],components:[ticketButtons()]});
      return interaction.reply({content:`✅ Seu ticket foi criado: ${channel}`,ephemeral:true});
    }

    if (interaction.isButton() && interaction.customId.startsWith('ticket:')) {
      const rec=await pool.query("SELECT * FROM ticket_records WHERE channel_id=$1 AND status='open'",[interaction.channelId]);
      if (!rec.rows.length) return interaction.reply({content:'Este ticket já foi fechado ou não foi registrado.',ephemeral:true});
      const cfg=await getConfig(interaction.guildId), r=rec.rows[0];
      if (interaction.customId==='ticket:claim') {
        if (!await requireStaff(interaction,cfg)) return;
        if (r.claimed_by) return interaction.reply({content:`Este ticket já foi assumido por <@${r.claimed_by}>.`,ephemeral:true});
        await pool.query('UPDATE ticket_records SET claimed_by=$1 WHERE channel_id=$2',[interaction.user.id,interaction.channelId]);
        return interaction.reply({content:`✅ ${interaction.user} assumiu este atendimento.`});
      }
      if (interaction.customId==='ticket:call') {
        const roleId=(cfg.ticketTypes?.[r.ticket_type]?.roleId)||cfg.staffRoleId;
        return interaction.reply({content:roleId?`🔔 <@&${roleId}>, ${interaction.user} solicitou atendimento.`:`🔔 ${interaction.user} solicitou atendimento.`,allowedMentions:{roles:roleId?[roleId]:[]}});
      }
      if (interaction.customId==='ticket:staff') {
        if (!await requireStaff(interaction,cfg)) return;
        const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ticket:close').setLabel('Fechar ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger));
        return interaction.reply({content:'🎛️ Menu staff: use `/ticket-add`, `/ticket-remove` e `/ticket-transcript` para administrar este atendimento.',components:[row],ephemeral:true});
      }
      if (interaction.customId==='ticket:close') {
        if (interaction.user.id!==r.user_id && !await requireStaff(interaction,cfg)) return;
        await pool.query("UPDATE ticket_records SET status='closed',closed_at=NOW() WHERE channel_id=$1",[interaction.channelId]);
        await interaction.reply({content:'🔒 Ticket fechado. O canal será removido em 5 segundos.'});
        setTimeout(()=>interaction.channel.delete('Ticket fechado').catch(()=>{}),5000);
      }
    }
  } catch(err) {
    console.error('interaction error:',err);
    const msg='❌ Ocorreu um erro ao executar esta ação. Verifique as permissões do bot e as configurações.';
    if (interaction.isRepliable()) {
      if (interaction.deferred || interaction.replied) await interaction.followUp({content:msg,ephemeral:true}).catch(()=>{});
      else await interaction.reply({content:msg,ephemeral:true}).catch(()=>{});
    }
  }
});

(async()=>{
  const missing = ['DISCORD_TOKEN','OWNER_DISCORD_ID'].filter(name => !process.env[name]);
  if (missing.length) throw new Error(`Variáveis ausentes na Railway: ${missing.join(', ')}.`);
  let connected = false;
  for (let attempt = 1; attempt <= 12; attempt++) {
    try {
      await initDb();
      connected = true;
      console.log('✅ PostgreSQL conectado e tabelas verificadas.');
      break;
    } catch (err) {
      console.error(`[PostgreSQL] Tentativa ${attempt}/12 falhou:`, err.message);
      if (attempt === 12) throw err;
      await new Promise(resolve => setTimeout(resolve, Math.min(5000 * attempt, 30000)));
    }
  }
  if (!connected) throw new Error('Não foi possível conectar ao PostgreSQL.');
  await client.login(process.env.DISCORD_TOKEN);
})().catch(err=>{console.error('Falha ao iniciar:',err);process.exit(1);});
