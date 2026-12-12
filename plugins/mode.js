const fs = require('fs');
const path = require('path');
const { bot } = require('../lib/pluginLoader');
const { hasOwnerPrivileges } = require('./sudo');
const { loadConfig, saveConfig } = require('../lib/config');
const settings = require('../settings');

bot({
  command: ['mode'],
  description: 'Set bot to public or private mode',
  category: 'owner',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!hasOwnerPrivileges(ctx.senderId, message, sock.user?.id, ctx.sessionNumber)) {
    await sock.sendMessage(chatId, { text: 'Owner only!' });
    return;
  }

  const config = loadConfig(ctx.sessionNumber);
  const currentMode = String(config.BOT_MODE || settings.commandMode || 'public').toLowerCase();
  const action = String(args[0] || '').toLowerCase();

  if (!action) {
    await sock.sendMessage(chatId, {
      text: 'Mode: *' + currentMode + '*\nUsage: ' + ctx.effectivePrefix + 'mode public|private',
    });
    return;
  }

  if (!['public', 'private'].includes(action)) {
    await sock.sendMessage(chatId, {
      text: 'Invalid mode. Use: ' + ctx.effectivePrefix + 'mode public|private',
    });
    return;
  }

  config.BOT_MODE = action;
  saveConfig(config, ctx.sessionNumber);
  settings.commandMode = action;
  process.env.COMMAND_MODE = action;

  // Keep .env and the live configuration in sync so the startup banner,
  // command gate, and mode command all report the same value.
  const envPath = path.join(__dirname, '..', '.env');
  let envText = '';
  try { envText = fs.readFileSync(envPath, 'utf8'); } catch (_) {}
  const envLine = 'COMMAND_MODE="' + action + '"';
  if (/^\\s*(?:export\\s+)?COMMAND_MODE\\s*=.*$/m.test(envText)) {
    envText = envText.replace(/^\\s*(?:export\\s+)?COMMAND_MODE\\s*=.*$/m, envLine);
  } else {
    envText += (envText && !envText.endsWith('\\n') ? '\\n' : '') + envLine + '\\n';
  }
  fs.writeFileSync(envPath, envText, { encoding: 'utf8', mode: 0o600 });
  await sock.sendMessage(chatId, { text: 'Bot is now in *' + action + '* mode.' });
});
