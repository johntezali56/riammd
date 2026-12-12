'use strict';

const isAdmin = require('../../lib/isAdmin');
const { bot } = require('../../lib/pluginLoader');
const { hasOwnerPrivileges } = require('../plugin_manage');

function mentionedUsers(message) {
  return message?.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
}

function targetFromQuery(query) {
  const number = String(query || '').trim().replace(/[^0-9]/g, '');
  return number.length >= 8 && number.length <= 15 ? number + '@s.whatsapp.net' : null;
}

async function groupGate(sock, chatId, message, ctx, requireBotAdmin = true) {
  if (!ctx?.isGroup || !String(chatId).endsWith('@g.us')) {
    await sock.sendMessage(chatId, { text: 'This command can only be used in a group.' });
    return false;
  }

  const status = await isAdmin(sock, chatId, ctx.senderId);
  const owner = hasOwnerPrivileges(ctx.senderId, message, sock.user?.id, ctx.sessionNumber);
  if (!status.isSenderAdmin && !owner) {
    await sock.sendMessage(chatId, { text: '⛔ Group admins or the bot owner only.' });
    return false;
  }
  if (requireBotAdmin && !status.isBotAdmin) {
    await sock.sendMessage(chatId, { text: '❌ Make the bot a group admin first.' });
    return false;
  }
  return true;
}

bot({
  command: ['grouplink', 'invite'],
  description: 'Get the current group invite link',
  category: 'group',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await groupGate(sock, chatId, message, ctx, true))) return;
  try {
    const code = await sock.groupInviteCode(chatId);
    await sock.sendMessage(chatId, {
      text: '🔗 *Group invite link*\nhttps://chat.whatsapp.com/' + code,
    }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not get the invite link: ' + error.message });
  }
});

bot({
  command: ['groupmeta', 'gmeta'],
  description: 'Show group metadata and administrators',
  category: 'group',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!ctx?.isGroup) return sock.sendMessage(chatId, { text: 'This command can only be used in a group.' });
  try {
    const metadata = await sock.groupMetadata(chatId);
    const participants = Array.isArray(metadata.participants) ? metadata.participants : [];
    const admins = participants.filter(p => p.admin === 'admin' || p.admin === 'superadmin');
    const adminLines = admins.map((p, i) => (i + 1) + '. @' + String(p.id || '').split('@')[0]);
    const text = [
      '╭─❏ 「 GROUP DETAILS 」',
      '│ Name: ' + (metadata.subject || 'Unknown'),
      '│ ID: ' + chatId,
      '│ Members: ' + participants.length,
      '│ Admins: ' + admins.length,
      '│',
      '│ Description:',
      String(metadata.desc || 'No description').slice(0, 1200),
      '│',
      '│ Administrator list:',
      ...(adminLines.length ? adminLines : ['None']),
      '╰──────────────────',
    ].join('\n');
    await sock.sendMessage(chatId, { text, mentions: admins.map(p => p.id) }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not read group details: ' + error.message });
  }
});

bot({
  command: ['hidetag', 'ht'],
  description: 'Mention all group members without displaying a mention list',
  category: 'group',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await groupGate(sock, chatId, message, ctx, false))) return;
  const text = String(query || '').trim();
  if (!text) return sock.sendMessage(chatId, { text: 'Usage: .hidetag <message>' });
  try {
    const metadata = await sock.groupMetadata(chatId);
    const mentions = (metadata.participants || []).map(p => p.id).filter(Boolean);
    await sock.sendMessage(chatId, { text, mentions }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not tag group members: ' + error.message });
  }
});

bot({
  command: ['add'],
  description: 'Add a member to the current group',
  category: 'group',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await groupGate(sock, chatId, message, ctx, true))) return;
  const targets = mentionedUsers(message);
  if (!targets.length) {
    const jid = targetFromQuery(query);
    if (jid) targets.push(jid);
  }
  if (!targets.length) {
    return sock.sendMessage(chatId, { text: 'Mention a member or use .add <phone number with country code>.' });
  }
  try {
    const result = await sock.groupParticipantsUpdate(chatId, targets, 'add');
    const lines = (Array.isArray(result) ? result : []).map(item =>
      (item.jid || item.phoneNumber || 'Member') + ': ' + (item.status || 'processed')
    );
    await sock.sendMessage(chatId, {
      text: '➕ *Add member request sent.*' + (lines.length ? '\n' + lines.join('\n') : ''),
    });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not add member: ' + error.message });
  }
});

bot({
  command: ['approve'],
  description: 'Approve a pending group join request',
  category: 'group',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await groupGate(sock, chatId, message, ctx, true))) return;
  const targets = mentionedUsers(message);
  if (!targets.length) {
    const jid = targetFromQuery(query);
    if (jid) targets.push(jid);
  }
  if (!targets.length) {
    return sock.sendMessage(chatId, { text: 'Mention the requester or use .approve <phone number>.' });
  }
  if (typeof sock.groupRequestParticipantsUpdate !== 'function') {
    return sock.sendMessage(chatId, { text: '❌ This Baileys version does not expose group join-request approval.' });
  }
  try {
    const result = await sock.groupRequestParticipantsUpdate(chatId, targets, 'approve');
    const lines = (Array.isArray(result) ? result : []).map(item =>
      (item.jid || item.phoneNumber || 'Member') + ': ' + (item.status || 'processed')
    );
    await sock.sendMessage(chatId, {
      text: '✅ *Join request processed.*' + (lines.length ? '\n' + lines.join('\n') : ''),
    });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not approve request: ' + error.message });
  }
});


async function pendingRequests(sock, chatId) {
  if (typeof sock.groupRequestParticipantsList !== 'function') {
    throw new Error('This Baileys version does not expose group join-request listing.');
  }
  const list = await sock.groupRequestParticipantsList(chatId);
  return Array.isArray(list) ? list : [];
}

bot({
  command: ['requests', 'joinrequests'],
  description: 'List pending group join requests',
  category: 'group',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!(await groupGate(sock, chatId, message, ctx, true))) return;
  try {
    const list = await pendingRequests(sock, chatId);
    if (!list.length) return sock.sendMessage(chatId, { text: 'There are no pending join requests.' });
    const lines = list.slice(0, 40).map((item, index) => {
      const jid = item.jid || item.id || item.phoneNumber || '';
      return (index + 1) + '. @' + String(jid).split('@')[0];
    });
    await sock.sendMessage(chatId, {
      text: '📨 *PENDING JOIN REQUESTS*\n\n' + lines.join('\n') +
        (list.length > 40 ? '\n\nShowing 40 of ' + list.length + '.' : '') +
        '\n\nUse .approve <number> or .reject <number>.',
      mentions: list.slice(0, 40).map(item => item.jid || item.id).filter(Boolean),
    }, { quoted: message });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not list requests: ' + error.message });
  }
});

async function processJoinRequests(sock, chatId, message, query, ctx, action, all) {
  if (!(await groupGate(sock, chatId, message, ctx, true))) return;
  if (typeof sock.groupRequestParticipantsUpdate !== 'function') {
    return sock.sendMessage(chatId, { text: '❌ This Baileys version does not expose join-request management.' });
  }
  let targets = mentionedUsers(message);
  if (!targets.length && !all) {
    const jid = targetFromQuery(query);
    if (jid) targets = [jid];
  }
  try {
    if (all) {
      const pending = await pendingRequests(sock, chatId);
      targets = pending.map(item => item.jid || item.id).filter(Boolean).slice(0, 100);
    }
    if (!targets.length) {
      return sock.sendMessage(chatId, { text: all ? 'There are no pending requests.' : 'Mention the requester or provide their phone number.' });
    }
    const result = await sock.groupRequestParticipantsUpdate(chatId, targets, action);
    const verb = action === 'approve' ? 'approved' : 'rejected';
    await sock.sendMessage(chatId, {
      text: '✅ *Join requests ' + verb + ':* ' + targets.length +
        (Array.isArray(result) ? '\n' + result.map(item => (item.jid || item.phoneNumber || 'Member') + ': ' + (item.status || verb)).join('\n') : ''),
    });
  } catch (error) {
    await sock.sendMessage(chatId, { text: '❌ Could not process join requests: ' + error.message });
  }
}

bot({
  command: ['approve-all'],
  description: 'Approve all pending group join requests',
  category: 'group',
}, async (sock, chatId, message, args, query, ctx) => {
  await processJoinRequests(sock, chatId, message, query, ctx, 'approve', true);
});

bot({
  command: ['reject', 'reject-all'],
  description: 'Reject one or all pending group join requests',
  category: 'group',
}, async (sock, chatId, message, args, query, ctx) => {
  await processJoinRequests(sock, chatId, message, query, ctx, 'reject', ctx.command === 'reject-all');
});
