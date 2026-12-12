// Adapted from UltraTech-MD private Developer Menu.
// Riam-MD implementation: owner-authorized system dashboard and developer command list.

const os = require('os');
const { bot } = require('../lib/pluginLoader');
const { hasOwnerPrivileges } = require('./plugin_manage');

function formatUptime(totalSeconds) {
    const seconds = Math.floor(totalSeconds);
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remaining = seconds % 60;

    return `${days}d ${hours}h ${minutes}m ${remaining}s`;
}

function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '0 MB';
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function requireOwner(sock, chatId, message, ctx) {
    const allowed = hasOwnerPrivileges(
        String(ctx?.senderId || ''),
        message,
        sock.user?.id || null,
        ctx?.sessionNumber || sock._sessionNumber || null
    );

    if (allowed) return true;

    await sock.sendMessage(chatId, {
        text: '⛔ This developer command is restricted to the bot owner.'
    });
    return false;
}

async function sendDeveloperPanel(sock, chatId, message, ctx) {
    if (!(await requireOwner(sock, chatId, message, ctx))) return;

    await sock.sendMessage(chatId, {
        react: { text: '⌛', key: message.key }
    }).catch(() => {});

    const memory = process.memoryUsage();
    const cpus = os.cpus();
    const botNumber = String(sock.user?.id || 'Unavailable').split('@')[0].split(':')[0];
    const prefix = ctx?.settings?.prefix || require('../settings').prefix || '.';

    const report = [
        '╭─❏ 「 RIAM DEVELOPER PANEL 」',
        '│ Access: OWNER',
        `│ Bot: ${botNumber}`,
        `│ Node: ${process.version}`,
        `│ Platform: ${os.platform()} ${os.arch()}`,
        `│ Uptime: ${formatUptime(process.uptime())}`,
        `│ RAM: ${formatBytes(memory.rss)} (heap ${formatBytes(memory.heapUsed)})`,
        `│ CPUs: ${cpus.length}`,
        `│ Prefix: ${prefix}`,
        `│ Host: ${os.hostname()}`,
        '╰────────────────────'
    ].join('\n');

    await sock.sendMessage(chatId, { text: report }, { quoted: message });
    await sock.sendMessage(chatId, {
        react: { text: '✅', key: message.key }
    }).catch(() => {});
}

async function sendDeveloperMenu(sock, chatId, message, ctx) {
    if (!(await requireOwner(sock, chatId, message, ctx))) return;

    const prefix = ctx?.settings?.prefix || require('../settings').prefix || '.';
    const menu = [
        '╭─❏ 「 RIAM DEVELOPER MENU 」',
        '│',
        `│ ${prefix}devpanel`,
        '│   System health and runtime information',
        '│',
        `│ ${prefix}devmenu`,
        '│   Show this developer menu',
        '│',
        `│ ${prefix}carbon / ${prefix}cw <code>`,
        '│   Render code as an image',
        `│ ${prefix}run-js <code>`,
        '│   Run JavaScript (owner only)',
        `│ ${prefix}run-py <code>`,
        '│   Run Python (requires python3)',
        `│ ${prefix}run-c / run-c++ / run-java`,
        '│   Compile and run source code',
        `│ ${prefix}encrypt <code>`,
        '│   Obfuscate JavaScript source',
        `│ ${prefix}shell <diagnostic>`,
        '│   Approved server diagnostics only',
        `│ ${prefix}getcmd <command>`,
        `│ ${prefix}getfunc <function>`,
        '│   Export command/function source',
        `│ ${prefix}addcmd / ${prefix}delcmd`,
        '│   Add or remove custom plugins',
        `│ ${prefix}setenv <KEY> <value>`,
        '│   Set approved options for next restart',
        '╰────────────────────'
    ].join('\n');

    await sock.sendMessage(chatId, { text: menu }, { quoted: message });
}

bot({
    command: ['devpanel', 'dev', 'developer', 'devinfo', 'sysinfo', 'ownerpanel', 'botstats-dev'],
    description: 'Show the owner-only developer system panel',
    category: 'owner'
}, async (sock, chatId, message, args, query, ctx) => {
    await sendDeveloperPanel(sock, chatId, message, ctx);
});

bot({
    command: ['devmenu'],
    description: 'Show the owner-only developer command menu',
    category: 'owner'
}, async (sock, chatId, message, args, query, ctx) => {
    await sendDeveloperMenu(sock, chatId, message, ctx);
});
