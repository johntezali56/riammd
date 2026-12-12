'use strict';

require('dotenv').config();

const path = require('path');
const readline = require('readline');
const pino = require('pino');
const chalk = require('chalk');
const NodeCache = require('node-cache');
const { Boom } = require('@hapi/boom');
const {
    default: makeWASocket,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    jidNormalizedUser,
} = require('@whiskeysockets/baileys');

const settings = require('./settings');
const mainHandler = require('./main');
const { getAuthState } = require('./lib/authState');
const { getPlugins } = require('./lib/pluginLoader');


const logger = pino({ level: process.env.LOG_LEVEL || 'silent' });
const retryCounterCache = new NodeCache();
const sessionDirectory = path.join(__dirname, 'session');

let activeSocket;
let activeSaveCredentials;
let reconnectTimer;
let shuttingDown = false;

function askForPhoneNumber(prompt) {
    const terminal = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    return new Promise((resolve) => {
        terminal.question(prompt, (answer) => {
            terminal.close();
            resolve(answer);
        });
    });
}

function normalizePhoneNumber(value) {
    return String(value || '').replace(/\D/g, '');
}

async function getPairingNumber() {
    let phoneNumber = normalizePhoneNumber(
        settings.ownerNumber || process.env.PAIRING_NUMBER
    );

    if (!phoneNumber) {
        phoneNumber = normalizePhoneNumber(
            await askForPhoneNumber(
                chalk.cyan('Enter your WhatsApp number with country code: ')
            )
        );
    }

    if (!phoneNumber) {
        throw new Error('A valid WhatsApp pairing number is required.');
    }

    return phoneNumber;
}

async function requestPairingCode(socket, phoneNumber) {
    try {
        const pairingCode = await socket.requestPairingCode(phoneNumber);
        const formattedCode =
            pairingCode?.match(/.{1,4}/g)?.join('-') || pairingCode;

        console.log(
            chalk.green.bold('\nYour pairing code: ') +
            chalk.white.bgBlue.bold(` ${formattedCode} `)
        );
        console.log(
            chalk.yellow(
                'Open WhatsApp > Linked Devices > Link a Device > Link with phone number.\n'
            )
        );
    } catch (error) {
        console.error(
            chalk.red('Could not request a pairing code:'),
            error.message
        );
    }
}

function scheduleReconnect() {
    if (shuttingDown || reconnectTimer) return;

    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        startBot().catch((error) => {
            console.error(chalk.red('Reconnect failed:'), error);
            scheduleReconnect();
        });
    }, 3000);
}

function getDisconnectStatus(error) {
    return new Boom(error).output.statusCode;
}

async function handleMessages(socket, update) {
    const messages = update.messages || [];
    const shouldViewStatus =
        settings.autoViewStatus === true ||
        process.env.AUTO_VIEW_STATUS === 'true';

    const regularMessages = [];

    for (const message of messages) {
        if (!message?.message) continue;

        const isStatusMessage =
            message.key?.remoteJid === 'status@broadcast';

        if (isStatusMessage && shouldViewStatus) {
            await socket.readMessages([message.key]);
            continue;
        }

        regularMessages.push(message);
    }

    if (regularMessages.length === 0) return;

    const filteredUpdate = {
        ...update,
        messages: regularMessages,
    };

    if (typeof mainHandler === 'function') {
        await mainHandler(socket, filteredUpdate);
    } else if (typeof mainHandler.handleMessages === 'function') {
        await mainHandler.handleMessages(socket, filteredUpdate);
    }
}

async function handleConnectionUpdate(socket, update) {
    const { connection, lastDisconnect } = update;

    if (connection === 'close') {
        const statusCode = lastDisconnect?.error
            ? getDisconnectStatus(lastDisconnect.error)
            : undefined;
        const loggedOut = statusCode === DisconnectReason.loggedOut;

        console.log(
            chalk.yellow(
                `Connection closed (code: ${statusCode ?? 'unknown'}). Reconnecting: ${!loggedOut}`
            )
        );

        if (loggedOut) {
            console.error(
                chalk.red(
                    'This WhatsApp session was logged out. Remove the session folder and restart to pair again.'
                )
            );
            return;
        }

        scheduleReconnect();
        return;
    }

    if (connection === 'open') {
        console.log(chalk.green.bold('\nRiam-md connected successfully.'));

        const botJid = jidNormalizedUser(socket.user.id);
        const plugins = getPlugins();
        const pluginCount = new Set(plugins.map((plugin) => plugin.file).filter(Boolean)).size;
        const commandCount = plugins.length;
        const uptimeSeconds = Math.floor(process.uptime());
        const uptimeHours = Math.floor(uptimeSeconds / 3600);
        const uptimeMinutes = Math.floor((uptimeSeconds % 3600) / 60);
        const uptime = uptimeHours
            ? uptimeHours + 'h ' + uptimeMinutes + 'm'
            : uptimeMinutes + 'm';
        const now = new Date();
        const time = new Intl.DateTimeFormat('en-GB', {
            timeZone: settings.timezone || 'Africa/Nairobi',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        }).format(now);
        const appVersion = require('./package.json').version || 'unknown';
        const welcomeMessage = [
            '*╭━━〔 ' + String(settings.botName || 'RIAM-MD').toUpperCase() + ' 〕━━╮*',
            '*┃*',
            '*┃ STATUS   : ONLINE ✅*',
            '*┃ BOT      : ' + String(settings.botName || 'Riam-MD'),
            '*┃ VERSION  : v' + appVersion,
            '*┃ PREFIX   : ' + String(settings.prefix || '.'),
            '*┃ MODE     : ' + String(settings.commandMode || 'public').toUpperCase(),
            '*┃ LIBRARY  : Baileys*',
            '*┣━━━━━━━━━━━━━━━━━━━━*',
            '*┃ PLUGINS  : ' + pluginCount,
            '*┃ COMMANDS : ' + commandCount,
            '*┃ UPTIME   : ' + uptime,
            '*┃ TIME     : ' + time,
            '*╰━━━━━━━━━━━━━━━━━━━━╯*',
        ].join('\\n');
        const startupImage = process.env.STARTUP_IMAGE_URL ||
            'https://raw.githubusercontent.com/johntezali56/UltraTech-MD/main/UltraCore/ultramd.jpg';

        try {
            await socket.sendMessage(botJid, {
                image: { url: startupImage },
                caption: welcomeMessage,
            });
        } catch (error) {
            console.error(
                chalk.yellow('Could not send the startup image; sending text status instead:'),
                error.message
            );
            try {
                await socket.sendMessage(botJid, { text: welcomeMessage });
            } catch (sendError) {
                console.error(
                    chalk.yellow('Could not send the online notification:'),
                    sendError.message
                );
            }
        }
    }
}

function registerSocketEvents(socket, saveCredentials) {
    socket.ev.on('creds.update', saveCredentials);

    socket.ev.on('connection.update', (update) => {
        handleConnectionUpdate(socket, update).catch((error) => {
            console.error(chalk.red('Connection handler failed:'), error);
        });
    });

    socket.ev.on('messages.upsert', (update) => {
        const incoming = Array.isArray(update?.messages) ? update.messages : [];
        console.log(
            chalk.cyan(
                `[messages] Received ${incoming.length} message(s), type: ${update?.type || 'unknown'}`
            )
        );
        for (const message of incoming) {
            const key = message?.key || {};
            const messageType = message?.message
                ? Object.keys(message.message).find((name) => name !== 'messageContextInfo') || 'unknown'
                : 'empty';
            console.log(
                `[messages] item fromMe=${Boolean(key.fromMe)} remoteJid=${key.remoteJid || 'missing'} content=${messageType}`
            );
        }

        handleMessages(socket, update).catch((error) => {
            console.error(chalk.red('[messages] Handler failed:'), error);
        });
    });

    socket.ev.on('call', async (callEvents) => {
        const antiCallEnabled =
            settings.antiCall === true ||
            process.env.ANTI_CALL === 'true';

        if (!antiCallEnabled) return;

        for (const call of callEvents) {
            if (call.status !== 'offer') continue;

            try {
                await socket.rejectCall(call.id, call.from);
                await socket.sendMessage(call.from, {
                    text: 'Calls are disabled for this bot.',
                });
            } catch (error) {
                console.error(chalk.red('Could not reject a call:'), error);
            }
        }
    });

    socket.ev.on('group-participants.update', async (update) => {
        const groupHandler = mainHandler.handleGroupParticipantUpdate;

        if (typeof groupHandler !== 'function') return;

        try {
            await groupHandler(socket, update);
        } catch (error) {
            console.error(
                chalk.red('Group participant handler failed:'),
                error
            );
        }
    });
}

async function startBot() {
    if (shuttingDown) return;

    const { state, saveCreds } = await getAuthState(sessionDirectory);
    const { version } = await fetchLatestBaileysVersion();

    const socket = makeWASocket({
        version,
        logger,
        printQRInTerminal: false,
        browser: ['Ubuntu', 'Chrome', '20.0.04'],
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger),
        },
        msgRetryCounterCache: retryCounterCache,
        generateHighQualityLinkPreview: true,
    });

    activeSocket = socket;
    activeSaveCredentials = saveCreds;
    registerSocketEvents(socket, saveCreds);

    if (!state.creds.registered) {
        const phoneNumber = await getPairingNumber();

        setTimeout(() => {
            if (!shuttingDown && activeSocket === socket) {
                requestPairingCode(socket, phoneNumber);
            }
        }, 3000);
    }
}

async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log(chalk.yellow(`\nReceived ${signal}. Shutting down...`));

    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    // Persist the latest Baileys credentials before the host terminates Node.
    // This prevents a shutdown/restart from racing an in-flight creds.update write.
    if (typeof activeSaveCredentials === 'function') {
        try {
            await activeSaveCredentials();
            console.log(chalk.green('[authState] Session credentials saved before shutdown.'));
        } catch (error) {
            console.error(chalk.red('[authState] Could not flush session credentials:'), error);
        }
    }

    if (activeSocket) {
        try {
            activeSocket.end(undefined);
        } catch (error) {
            console.error('Error closing WhatsApp connection:', error);
        }
    }

    // Give the socket close handler and filesystem writes a moment to settle.
    await new Promise((resolve) => setTimeout(resolve, 500));
    process.exit(0);
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

startBot().catch((error) => {
    console.error(chalk.red('Fatal startup error:'), error);
    process.exitCode = 1;
});
