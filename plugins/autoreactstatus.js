const { bot } = require('../lib/pluginLoader');
const { loadConfig, saveConfig } = require('../lib/config');

const REACTIONS = ['🔥', '❤️', '😍', '👏', '💯', '✨'];

async function toggleStatusFeature(sock, chatId, message, args, query, ctx) {
  if (!message?.key?.fromMe) {
    await sock.sendMessage(chatId, { text: '❌ Owner only!' });
    return;
  }

  const command = ctx.c.toLowerCase();
  const key = command === 'autolike'
    ? 'AUTO_STATUS_LIKE'
    : command === 'autostatusreply'
      ? 'AUTO_STATUS_REPLY'
      : 'AUTO_STATUS_REACT';
  const value = args[0]?.toLowerCase();

  if (!value || !['on', 'off'].includes(value)) {
    await sock.sendMessage(chatId, {
      text: 'Usage: ' + ctx.effectivePrefix + command + ' on|off',
    });
    return;
  }

  const config = loadConfig(ctx.sessionNumber);
  config[key] = value === 'on' ? 'true' : 'false';
  saveConfig(config, ctx.sessionNumber);
  await sock.sendMessage(chatId, {
    text: '✅ ' + command + ' is now *' + value.toUpperCase() + '*',
  });
}

bot({
  command: ['autoreactstatus', 'autoreact'],
  description: 'Automatically react to WhatsApp statuses',
  category: 'owner',
}, toggleStatusFeature);

bot({
  command: ['autostatusreply'],
  description: 'Automatically reply to WhatsApp statuses',
  category: 'owner',
}, toggleStatusFeature);

bot({
  command: ['autolike'],
  description: 'Automatically like WhatsApp statuses',
  category: 'owner',
}, toggleStatusFeature);

bot({ on: 'status' }, async ({ sock, status }) => {
  const messages = status?.messages || (status?.key ? [{ key: status.key }] : []);
  if (!messages.length) return;

  const config = loadConfig(sock?._sessionNumber);
  const autoReact = String(config.AUTO_STATUS_REACT || '').toLowerCase() === 'true';
  const autoLike = String(config.AUTO_STATUS_LIKE || '').toLowerCase() === 'true';
  const autoReply = String(config.AUTO_STATUS_REPLY || '').toLowerCase() === 'true';

  if (!autoReact && !autoLike && !autoReply) return;

  for (const item of messages) {
    const key = item?.key;
    const participant = key?.participant || key?.participantAlt || key?.remoteJidAlt;\n    if (key?.remoteJid !== 'status@broadcast' || !participant) continue;

    try {
      if (autoReact || autoLike) {
        const emoji = autoLike
          ? '❤️'
          : REACTIONS[Math.floor(Math.random() * REACTIONS.length)];
        await sock.sendMessage('status@broadcast', {
          react: { text: emoji, key },
        }, { statusJidList: [participant] });
      }

      if (autoReply) {
        await sock.sendMessage(key.participant, {
          text: config.AUTO_STATUS_MSG || 'Status viewed.',
        });
      }
    } catch (error) {
      console.error('[auto-status] Action failed:', error.message);
    }
  }
});
