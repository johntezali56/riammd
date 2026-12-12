'use strict';

const fs = require('fs');
const path = require('path');
const { bot, getPlugins, installPlugin, removePlugin } = require('../lib/pluginLoader');
const { hasOwnerPrivileges } = require('./plugin_manage');

const ROOT = path.join(__dirname, '..');
const CUSTOM_DIR = path.join(ROOT, 'plugins');

function ownerOnly(sock, message, ctx) {
  return hasOwnerPrivileges(ctx.senderId, message, sock.user?.id, ctx.sessionNumber);
}

function safeName(value) {
  return String(value || '').toLowerCase().replace(/\.js$/i, '').replace(/[^a-z0-9_-]/g, '').slice(0, 40);
}

function getQuotedText(message) {
  const content = message?.message || {};
  const extended = content.extendedTextMessage?.contextInfo?.quotedMessage;
  const image = content.imageMessage?.contextInfo?.quotedMessage;
  const video = content.videoMessage?.contextInfo?.quotedMessage;
  const quoted = extended || image || video || {};
  return quoted.conversation ||
    quoted.extendedTextMessage?.text ||
    quoted.imageMessage?.caption ||
    quoted.videoMessage?.caption ||
    quoted.documentMessage?.caption ||
    '';
}

bot({
  command: ['getcmd'],
  description: 'Show or export the source of a loaded command',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!ownerOnly(sock, message, ctx)) {
    return sock.sendMessage(chatId, { text: '❌ Developer access only.' });
  }

  const plugins = getPlugins().filter(item => item.file && !item.hidden);
  const name = safeName(query);
  if (!name) {
    const names = [...new Set(plugins.map(item => item.command))].sort();
    return sock.sendMessage(chatId, {
      text: '*RIAM COMMAND FILES*\n\n' + names.map(item => '• ' + item).join('\n') +
        '\n\nUsage: .getcmd <command>',
    });
  }

  const entry = plugins.find(item => item.command === name);
  if (!entry || !entry.file) {
    return sock.sendMessage(chatId, { text: '❌ Command not found: ' + name });
  }

  try {
    const source = fs.readFileSync(entry.file, 'utf8');
    await sock.sendMessage(chatId, {
      document: Buffer.from(source, 'utf8'),
      fileName: path.basename(entry.file),
      mimetype: 'application/javascript',
      caption: '📄 *' + name + '*\nFile: ' + path.relative(ROOT, entry.file) +
        '\nSize: ' + source.length + ' characters',
    });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not read command: ' + error.message });
  }
});

bot({
  command: ['addcmd'],
  description: 'Install a developer plugin from supplied CommonJS source',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!ownerOnly(sock, message, ctx)) {
    return sock.sendMessage(chatId, { text: '❌ Developer access only.' });
  }

  const match = String(query || '').match(/^([a-z0-9_-]{1,40})\s+([\s\S]+)$/i);
  if (!match) {
    return sock.sendMessage(chatId, {
      text: 'Usage: .addcmd <name> <plugin source>\n\nSource must register a command with bot({...}, handler).',
    });
  }

  const name = safeName(match[1]);
  const source = match[2].trim();
  if (!name || !source || !/\bbot\s*\(/.test(source)) {
    return sock.sendMessage(chatId, { text: '❌ Invalid plugin source. A bot({...}, handler) registration is required.' });
  }

  const target = path.join(CUSTOM_DIR, 'custom_' + name + '.js');
  if (fs.existsSync(target)) {
    return sock.sendMessage(chatId, { text: '❌ A custom plugin named ' + name + ' already exists. Use .delcmd first.' });
  }

  try {
    // Syntax-check before saving or loading the supplied source.
    new Function('require', 'module', '__filename', '__dirname', source);
    fs.writeFileSync(target, source + '\n', { encoding: 'utf8', flag: 'wx' });
    const commands = installPlugin(target);
    if (!commands.length) {
      fs.unlinkSync(target);
      return sock.sendMessage(chatId, { text: '❌ No new command was registered. File was removed.' });
    }
    await sock.sendMessage(chatId, {
      text: '✅ *Plugin installed:* ' + name + '\nCommands: ' + commands.map(c => '.' + c).join(', '),
    });
  } catch (error) {
    try { if (fs.existsSync(target)) fs.unlinkSync(target); } catch {}
    await sock.sendMessage(chatId, { text: '❌ Plugin was not installed: ' + error.message });
  }
});

bot({
  command: ['delcmd'],
  description: 'Remove an externally installed developer plugin',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!ownerOnly(sock, message, ctx)) {
    return sock.sendMessage(chatId, { text: '❌ Developer access only.' });
  }

  const name = safeName(query);
  if (!name) return sock.sendMessage(chatId, { text: 'Usage: .delcmd <plugin command>' });

  const entry = getPlugins().find(item => item.command === name);
  if (!entry || !entry.file || !entry.file.startsWith(path.join(CUSTOM_DIR, 'custom_'))) {
    return sock.sendMessage(chatId, { text: '❌ Only custom_ plugins created with .addcmd can be deleted here.' });
  }

  const removed = removePlugin(name);
  if (removed) {
    try { fs.unlinkSync(entry.file); } catch (error) {
      return sock.sendMessage(chatId, { text: '⚠️ Command unregistered, but file deletion failed: ' + error.message });
    }
  }
  return sock.sendMessage(chatId, {
    text: removed ? '✅ Custom plugin removed: ' + name : '❌ Plugin could not be removed.',
  });
});

bot({
  command: ['carbon', 'cw'],
  description: 'Render quoted code as a Carbon image',
  category: 'developer',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!ownerOnly(sock, message, ctx)) {
    return sock.sendMessage(chatId, { text: '❌ Developer access only.' });
  }

  const code = getQuotedText(message) || query;
  if (!code.trim()) {
    return sock.sendMessage(chatId, { text: 'Reply to a code message or use .carbon <code>.' });
  }

  try {
    const response = await fetch('https://carbonara.solopov.dev/api/cook', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code, backgroundColor: '#1F816D' }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error('Carbon API returned HTTP ' + response.status);
    const image = Buffer.from(await response.arrayBuffer());
    await sock.sendMessage(chatId, {
      image,
      caption: 'Code image generated by Riam-MD.',
    });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Carbon failed: ' + error.message });
  }
});
