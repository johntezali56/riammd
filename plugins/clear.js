// Clear the complete current WhatsApp chat.

async function clearCommand(sock, chatId) {
    try {
        if (typeof sock.chatModify !== 'function') {
            throw new Error('This WhatsApp connection does not support chat clearing.');
        }

        // An empty range asks WhatsApp to clear the chat, rather than only
        // clearing the .clear command message.
        await sock.chatModify({ clear: true, lastMessages: [] }, chatId);

        // Keep success silent so the chat stays empty.
    } catch (error) {
        console.error('[clear] Failed to clear chat:', error);
        await sock.sendMessage(chatId, {
            text: '❌ Unable to clear this chat. ' + (error?.message || 'Unknown error'),
        });
    }
}

const { bot } = require('../lib/pluginLoader');

bot({
    command: ['clear', 'clr', 'clearchat'],
    description: 'Clear the complete current chat from the linked WhatsApp account',
    category: 'owner',
}, async (sock, chatId, message, args, query, ctx) => {
    if (!ctx?.isOwner) {
        return sock.sendMessage(chatId, { text: '❌ Owner only.' });
    }
    await clearCommand(sock, chatId);
});
