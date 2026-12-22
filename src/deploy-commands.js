require('dotenv').config();
const { REST, Routes } = require('discord.js');
const { commands } = require('./commands');

(async()=>{
  if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) throw new Error('Configure DISCORD_TOKEN e CLIENT_ID.');
  const rest = new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
  await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), {body:commands});
  console.log(`Comandos publicados: ${commands.length}`);
})().catch(err=>{console.error(err);process.exit(1);});
