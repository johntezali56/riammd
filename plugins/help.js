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

function getHeader() {
    const currentTime = new Date().toLocaleString('en-US', {
        timeZone: settings.timezone,
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    });
    const currentDate = new Date().toLocaleString('en-US', {
        timeZone: settings.timezone,
        day: '2-digit', month: '2-digit', year: 'numeric',
    });
    const uptimeFormatted = formatTime(process.uptime());
    const botMode = settings.commandMode === 'public' ? 'public' : 'private';

    return `*╭━━〔 𝚁𝙸𝙰𝙼-𝙼𝙳 〕━━╮*\n*┃*\n*┃ 👤 Owner     : ${settings.botOwner}*\n*┃ 🌐 Mode      : ${botMode}*\n*┃ ⏰ Time      : ${currentTime}*\n*┃ 📅 Date      : ${currentDate}*\n*┃ ⚙️ Prefix    : ${settings.prefix || '.'}*\n*┃ ⏳ Uptime    : ${uptimeFormatted}*\n*┃ 🌍 Timezone  : ${settings.timezone}*\n*┃ 🔖 Version   : ${settings.version}*\n*┃*\n*╰━━━━━━━━━━━━━━━━╯`;
}

function getCatTitle(key, sock) {
    const map = {
        ai:       'help_cat_ai',
        download: 'help_cat_download',
        fun:      'help_cat_fun',
        games:    'help_cat_games',
        group:    'help_cat_group',
        general:  'help_cat_general',
        owner:    'help_cat_owner',
        photo:    'help_cat_photo',
        religion: 'help_cat_religion',
        tools:    'help_cat_tools',
        text:     'help_cat_text',
    };
    const langKey = map[key];
    const lang    = getLang(sock);
    return (langKey && lang[langKey]) ? lang[langKey] : (CATEGORY_META[key]?.title || key);
}

function buildCategoryText(key, sock) {
    const cat  = CATEGORY_META[key];
    if (!cat) return null;
    const cmds = getCommandsByCategory(key);
    if (!cmds.length) return null;

    let text = `*『 ${cat.emoji} ${getCatTitle(key, sock)} ${getLang(sock).help_menu_suffix || 'Menu'} 』*\n`;
    for (const cmd of cmds) {
        text += `*│ ⬡ ${cmd}*\n`;
    }
    text += `*╰─────────⟢*`;
    return text;
}

function getAllMenuCommands() {
    const seen = new Set();
    const commands = [];
    const prefix = settings.prefix || '.';

    for (const [cmdName, { meta }] of pluginMap) {
        if (!meta || meta.hidden) continue;

        const primary = Array.isArray(meta.command) ? meta.command[0] : meta.command;
        if (cmdName !== primary) continue;

        const menuCommands = Array.isArray(meta.menuCommands)
            ? meta.menuCommands
            : [primary];

        for (const command of menuCommands) {
            const normalized = String(command || '').toLowerCase().trim();
            if (!normalized || seen.has(normalized)) continue;
            seen.add(normalized);
            commands.push(prefix + normalized);
        }
    }

    return commands.sort((a, b) => a.localeCompare(b));
}

function buildFullMenu() {
    const commands = getAllMenuCommands();
    const commandLines = commands.map((command, index) =>
        `*┃*  ${String(index + 1).padStart(2, '0')}. ${command}`
    );

    return [
        getHeader(),
        '',
        `*╭━━〔 ⚡ COMMANDS · ${commands.length} 〕━━╮*`,
        ...commandLines,
        '*╰━━━━━━━━━━━━━━━━╯*',
        '',
        '> _Use the prefix before a command to run it._',
        '> *© 𝚁𝙸𝙰𝙼-𝙼𝙳*',
    ].join('\\n');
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

async function helpCommand(sock, chatId) {
    const fullMenu = buildFullMenu();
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
  await helpCommand(sock, chatId, message, settings.channelLink, args[0]?.toLowerCase());
});