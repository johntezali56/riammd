'use strict';

require('dotenv').config();

const pino = require('pino');
const {
    default: makeWASocket,
    Browsers,
    makeCacheableSignalKeyStore,
} = require('@whiskeysockets/baileys');

const settings = require('./settings');
const pluginLoader = require('./lib/pluginLoader');
const sessionManager = require('./lib/sessionManager');
const { patchSocket } = require('./lib/messageQueue');
const { startHealthServer, setWhatsAppStatus } = require('./lib/healthServer');

const logger = pino({ level: process.env.LOG_LEVEL || 'silent' });
let healthServer;
let shuttingDown = false;

/**
 * Build a WhatsApp socket for one saved account.
 * sessionManager calls this helper when creating or restoring a session.
 */
global.createSocket = function createSocket(version, authState) {
    return makeWASocket({
        version,
        auth: {
            creds: authState.creds,
            keys: makeCacheableSignalKeyStore(authState.keys, logger),
        },
        logger,
        browser: Browsers.ubuntu('Chrome'),
        printQRInTerminal: false,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        generateHighQualityLinkPreview: true,
    });
};

/**
 * Route incoming WhatsApp messages to the message handler in main.js.
 * Keeping this adapter here allows the connection layer to stay independent
 * from the command implementation.
 */
global.attachMessageHandler = function attachMessageHandler(socket) {
    socket.ev.on('messages.upsert', async (update) => {
        try {
            const messageHandler = require('./main').handleMessages;

            if (typeof messageHandler !== 'function') {
                throw new Error('main.js must export an async handleMessages function.');
            }

            for (const message of update.messages || []) {
                await messageHandler(socket, message, update.type);
            }
        } catch (error) {
            console.error('[Messages] Handler failed:', error.stack || error.message);
        }
    });
};

function handleProcessError(error, source) {
    console.error(`[Process] ${source}:`, error.stack || error);
}

async function start() {
    console.log(`Starting ${settings.botName || 'Queen Riam'}...`);
    setWhatsAppStatus('starting');

    healthServer = startHealthServer();

    pluginLoader.loadPlugins();

    if (process.env.ENABLE_EXTERNAL_PLUGINS === 'true') {
        await pluginLoader.loadExternalPlugins();
    }

    setWhatsAppStatus('connecting');
    await sessionManager.rehydrateSessions();

    console.log('[Startup] Initialization complete.');
}

async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log(`[Shutdown] Received ${signal}; saving session state...`);
    setWhatsAppStatus('disconnected');

    try {
        await sessionManager.flushAuthSessions();
    } catch (error) {
        handleProcessError(error, 'Session save');
    }

    if (healthServer) {
        await new Promise((resolve) => healthServer.close(resolve));
    }

    process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => handleProcessError(error, 'Unhandled rejection'));
process.on('uncaughtException', (error) => handleProcessError(error, 'Uncaught exception'));

start().catch((error) => {
    setWhatsAppStatus('error');
    handleProcessError(error, 'Startup');
    process.exitCode = 1;
});
