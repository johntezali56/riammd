// Migrated from commands/help.js

const settings    = require('../settings');
const { getLang } = require('../lib/lang');
const fs          = require('fs');
const path        = require('path');
const { isButtonModeOn } = require('../lib/buttonHelper');
const { pluginMap } = require('../lib/pluginLoader');
const { readRandomBrandImage } = require('../lib/imagePicker');

let sendButtons;
try {
    sendButtons = require('kango-wa').sendButtons;
} catch (_) {
    sendButtons = null;
}

function formatTime(seconds) {
    const days    = Math.floor(seconds / (24 * 60 * 60));
    seconds       = seconds % (24 * 60 * 60);
    const hours   = Math.floor(seconds / (60 * 60));
    seconds       = seconds % (60 * 60);
    const minutes = Math.floor(seconds / 60);
    seconds       = Math.floor(seconds % 60);

    let time = '';
    if (days    > 0) time += `${days}d `;
    if (hours   > 0) time += `${hours}h `;
    if (minutes > 0) time += `${minutes}m `;
    if (seconds > 0 || time === '') time += `${seconds}s`;

    return time.trim();
}

const CATEGORY_META = {
    ai:       { emoji: '🤖', title: 'AI'       },
    download: { emoji: '📥', title: 'Download'  },
    fun:      { emoji: '🎯', title: 'Fun'       },
    games:    { emoji: '🎮', title: 'Games'     },
    group:    { emoji: '👥', title: 'Group'     },
    general:  { emoji: '🌐', title: 'General'   },
    owner:    { emoji: '🔒', title: 'Owner'     },
    photo:    { emoji: '🎨', title: 'Photo'     },
    religion: { emoji: '✝️', title: 'Religion'  },
    tools:    { emoji: '💻', title: 'Tools'     },
    text:     { emoji: '🔤', title: 'Text Art'  },
};

const CATEGORY_ORDER = ['ai','download','fun','games','general','group','owner','photo','religion','text','tools'];

function getCommandsByCategory(categoryKey) {
    const seen  = new Set();
    const cmds  = [];
    for (const [cmdName, { meta }] of pluginMap) {
        if ((meta.category || 'general') !== categoryKey) continue;
        if (meta.hidden) continue;
        const primary = Array.isArray(meta.command) ? meta.command[0] : meta.command;
        if (cmdName !== primary) continue;
        const menuCommands = Array.isArray(meta.menuCommands)
            ? meta.menuCommands
            : [primary];
        for (const menuCommand of menuCommands) {
            const normalized = String(menuCommand || '').toLowerCase().trim();
            if (!normalized || seen.has(normalized)) continue;
            seen.add(normalized);
            cmds.push((settings.prefix || '.') + normalized);
        }
    }
    return cmds;
}

function getHeader(message) {
    const now = new Date();
    const timezone = settings.timezone || 'Africa/Nairobi';
    const currentTime = now.toLocaleString('en-US', {
        timeZone: timezone, hour: 'numeric', minute: '2-digit', hour12: true,
    });
    const sender = message?.key?.participantAlt ||
        message?.key?.participant ||
        message?.key?.remoteJidAlt ||
        message?.key?.remoteJid || '';
    const number = String(sender).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
    const greeting = number ? '@' + number : 'there';
    const commands = getAllMenuCommands();
    const { loadConfig } = require('../lib/config');
    const savedConfig = loadConfig();
    const mode = String(savedConfig.BOT_MODE || settings.commandMode || 'public').toLowerCase();

    return [
        '╭─❏ 「 𝐅𝐔𝐋𝐋 𝐌𝐄𝐍𝐔」',
        '│ Greetings, ' + greeting,
        '│',
        '│ Bot: ' + (settings.botName || 'Riam-MD'),
        '│ Total Commands: ' + commands.length,
        '│ Time: ' + currentTime,
        '│ Prefix: ' + (settings.prefix || '.'),
        '│ Mode: ' + mode,
        '│ Library: Baileys',
        '╰───────────────',
    ].join('\n');
}

function getCategoryGroups() {
    const groups = new Map();
    const seen = new Set();

    // Show one canonical command per plugin. Secondary names in
    // config.command are aliases and are intentionally not repeated in the menu.
    for (const [, registration] of pluginMap) {
        const meta = registration?.meta || {};
        if (meta.hidden) continue;

        const declared = Array.isArray(meta.command)
            ? meta.command
            : [meta.command];
        const primary = String(declared[0] || '').toLowerCase().trim();
        if (!primary || seen.has(primary)) continue;
        seen.add(primary);

        const category = String(meta.category || 'general').toLowerCase();
        if (!groups.has(category)) groups.set(category, []);
        groups.get(category).push(primary);
    }

    for (const commands of groups.values()) {
        commands.sort((a, b) => a.localeCompare(b));
    }

    return [...groups.entries()]
        .filter(([, commands]) => commands.length)
        .sort(([a], [b]) => a.localeCompare(b));
}

function getAllMenuCommands() {
    return getCategoryGroups().flatMap(([, commands]) => commands);
}

function toBoldFont(value) {
    return Array.from(String(value), character => {
        const code = character.codePointAt(0);
        if (code >= 65 && code <= 90) return String.fromCodePoint(0x1D400 + code - 65);
        if (code >= 97 && code <= 122) return String.fromCodePoint(0x1D41A + code - 97);
        if (code >= 48 && code <= 57) return String.fromCodePoint(0x1D7CE + code - 48);
        return character;
    }).join('');
}

function formatCategoryTitle(category) {
    return category
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, character => character.toUpperCase());
}

function buildFullMenu(message) {
    const groups = getCategoryGroups();
    const sections = [getHeader(message)];

    for (const [category, commands] of groups) {
        sections.push(
            [
                '╭─❏ 「 ' + toBoldFont(formatCategoryTitle(category)) + '」',
                ...commands.map(command => '│ ◆ ' + toBoldFont(command)),
                '╰───────────────',
            ].join('\n')
        );
    }

    sections.push('> Riam-MD');
    return sections.join('\n\n');
}

async function sendMenuAudio(sock, chatId) {
    const audioPath1 = path.join(__dirname, '../media/menu.mp3');
    const audioPath2 = path.join(__dirname, '../media/menu2.mp3');
    const tracks     = [audioPath1, audioPath2];
    const chosen     = tracks[Math.floor(Math.random() * tracks.length)];

    if (fs.existsSync(chosen)) {
        const audioBuffer = fs.readFileSync(chosen);
        await sock.sendMessage(chatId, {
            audio:    audioBuffer,
            mimetype: 'audio/mpeg',
            fileName: 'menu.mp3',
            ptt:      false,
        });
    }
}

async function sendWithImage(sock, chatId, text) {
    const imageBuffer = readRandomBrandImage();
    if (imageBuffer) {
        await sock.sendMessage(chatId, {
            image:       imageBuffer,
            caption:     text,
        });
    } else {
        await sock.sendMessage(chatId, {
            text,
        });
    }
}

function loadMenuImage() {
    return readRandomBrandImage();
}

async function helpCommand(sock, chatId, message) {
    const fullMenu = buildFullMenu(message);
    const menuImage = loadMenuImage();

    try {
        await sendWithImage(sock, chatId, fullMenu);
        await sendMenuAudio(sock, chatId);
    } catch (error) {
        console.error('Error in help command:', error);
        await sock.sendMessage(chatId, { text: fullMenu });
    }
}




const { bot } = require('../lib/pluginLoader');

bot({
  command: ['help', 'menu', 'bot', 'list'],
  description: 'Show command menu',
  category: 'general',
}, async (sock, chatId, message, args) => {
  await helpCommand(sock, chatId, message);
});