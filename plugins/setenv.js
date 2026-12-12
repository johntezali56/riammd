'use strict';

const fs = require('fs');
const path = require('path');
const { bot } = require('../lib/pluginLoader');
const { loadConfig, saveConfig } = require('../lib/config');
const settings = require('../settings');

const ENV_PATH = path.join(__dirname, '..', '.env');
const ALLOWED = new Set([
  'MODE', 'COMMAND_MODE', 'PRESENCE', 'AUTOTYPE', 'AUTORECORD',
  'AUTOREAD', 'AUTO_STATUS_REACT', 'AUTO_STATUS_REPLY',
  'PREFIX', 'TIMEZONE', 'BOT_NAME', 'BOT_OWNER'
]);

function writeEnv(values) {
  let source = '';
  try { source = fs.readFileSync(ENV_PATH, 'utf8'); } catch (_) {}
  for (const [key, value] of Object.entries(values)) {
    const escaped = String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const line = key + '="' + escaped + '"';
    const pattern = new RegExp('^\\s*(?:export\\s+)?' + key + '\\s*=.*$', 'm');
    if (pattern.test(source)) source = source.replace(pattern, line);
    else source += (source && !source.endsWith('\n') ? '\n' : '') + line + '\n';
    process.env[key] = String(value);
  }
  fs.writeFileSync(ENV_PATH, source, { encoding: 'utf8', mode: 0o600 });
}

bot({
  command: ['setenv', 'envset'],
  description: 'Change supported bot environment settings',
  category: 'owner',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!ctx.isOwner) {
    await sock.sendMessage(chatId, { text: '❌ Owner only!' });
    return;
  }

  const config = loadConfig(ctx.sessionNumber);
  if (!query) {
    const mode = String(process.env.COMMAND_MODE || config.BOT_MODE || settings.commandMode || '').toLowerCase();
    const presence = String(config.AUTORECORD || '').toLowerCase() === 'true'
      ? 'recording'
      : String(config.AUTOTYPE || '').toLowerCase() === 'true' ? 'typing' : 'off';
    const prefix = process.env.PREFIX || settings.prefix || '';
    const usage = [];
    if (!mode) usage.push('.setenv MODE=private');
    if (!presence || presence === 'off') usage.push('.setenv PRESENCE=typing');
    if (!prefix) usage.push('.setenv PREFIX=!');
    await sock.sendMessage(chatId, {
      text: [
        '*RIAM SETTINGS*',
        'Mode: ' + (mode || 'NOT SET').toUpperCase(),
        'Presence: ' + presence.toUpperCase(),
        'Prefix: ' + (prefix || 'NOT SET'),
        ...(usage.length ? ['', 'Usage:', ...usage] : [])
      ].join('\\n')
    });
    return;
  }

  const match = query.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (!match) {
    await sock.sendMessage(chatId, { text: 'Use: .setenv KEY=value' });
    return;
  }

  let key = match[1].toUpperCase();
  const value = match[2].trim();
  if (key === 'MODE') key = 'COMMAND_MODE';
  if (!ALLOWED.has(key) && key !== 'COMMAND_MODE') {
    await sock.sendMessage(chatId, { text: '❌ This setting cannot be changed with .setenv.' });
    return;
  }
  if (!value || /[\r\n\0]/.test(value)) {
    await sock.sendMessage(chatId, { text: '❌ Invalid or empty value.' });
    return;
  }

  const envValues = {};
  if (key === 'COMMAND_MODE') {
    const mode = value.toLowerCase();
    if (!['public', 'private'].includes(mode)) {
      await sock.sendMessage(chatId, { text: 'Use MODE=public or MODE=private.' });
      return;
    }
    envValues.COMMAND_MODE = mode;
    config.BOT_MODE = mode;
    settings.commandMode = mode;
  } else if (key === 'PRESENCE') {
    const presence = value.toLowerCase();
    if (!['typing', 'recording', 'off'].includes(presence)) {
      await sock.sendMessage(chatId, { text: 'Use PRESENCE=typing, recording, or off.' });
      return;
    }
    envValues.AUTOTYPE = presence === 'typing' ? 'true' : 'false';
    envValues.AUTORECORD = presence === 'recording' ? 'true' : 'false';
    envValues.AUTORECORDTYPE = 'false';
    config.AUTOTYPE = envValues.AUTOTYPE;
    config.AUTORECORD = envValues.AUTORECORD;
    config.AUTORECORDTYPE = 'false';
  } else if (['AUTOTYPE', 'AUTORECORD', 'AUTOREAD', 'AUTO_STATUS_REACT', 'AUTO_STATUS_REPLY'].includes(key)) {
    const normalized = value.toLowerCase();
    if (!['true', 'false', 'on', 'off'].includes(normalized)) {
      await sock.sendMessage(chatId, { text: 'Use true/false or on/off.' });
      return;
    }
    envValues[key] = ['true', 'on'].includes(normalized) ? 'true' : 'false';
    if (key in config) config[key] = envValues[key];
  } else if (key === 'PREFIX') {
    if (value.length > 4 || /\s/.test(value)) {
      await sock.sendMessage(chatId, { text: 'Prefix must be 1–4 non-space characters.' });
      return;
    }
    envValues.PREFIX = value;
    settings.prefix = value;
    config.PREFIX = value;
  } else if (key === 'TIMEZONE') {
    try { new Intl.DateTimeFormat('en-US', { timeZone: value }); }
    catch (_) {
      await sock.sendMessage(chatId, { text: '❌ Invalid IANA timezone.' });
      return;
    }
    envValues.TIMEZONE = value;
    settings.timezone = value;
  } else if (key === 'BOT_NAME' || key === 'BOT_OWNER') {
    envValues[key] = value;
    if (key === 'BOT_NAME') settings.botName = value;
    if (key === 'BOT_OWNER') settings.botOwner = value;
  }

  try {
    writeEnv(envValues);
    saveConfig(config, ctx.sessionNumber);
    await sock.sendMessage(chatId, {
      text: '✅ Saved ' + (key === 'COMMAND_MODE' ? 'MODE' : key) + ' = ' +
        (key === 'PRESENCE' ? value.toUpperCase() : value) +
        '\nChanges are active now and persist after restart.'
    });
  } catch (error) {
    console.error('[setenv] Failed to save environment setting:', error);
    await sock.sendMessage(chatId, { text: '❌ Could not save setting: ' + error.message });
  }
});
