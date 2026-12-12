'use strict';

const { bot } = require('../lib/pluginLoader');
const { hasOwnerPrivileges } = require('./plugin_manage');

const OWNER = 'johntezali56';
const REPOSITORY = 'riammd';
const BRANCH = 'main';
const API = 'https://api.github.com/repos/' + OWNER + '/' + REPOSITORY;

bot({
  command: ['update'],
  description: 'Update Riam-MD from its official GitHub repository',
  category: 'owner',
}, async (sock, chatId, message, args, query, ctx) => {
  if (!hasOwnerPrivileges(ctx.senderId, message, sock.user?.id, ctx.sessionNumber)) {
    await sock.sendMessage(chatId, { text: '❌ Owner only!' });
    return;
  }

  const AdmZip = require('adm-zip');
  const axios = require('axios');
  const fs = require('fs');
  const path = require('path');
  const os = require('os');
  const rootDir = path.join(__dirname, '..');
  const markerDir = path.join(rootDir, 'data');
  const markerPath = path.join(markerDir, 'last_update_commit.json');
  const tmpDir = path.join(os.tmpdir(), 'riam_update_' + Date.now());
  const zipPath = path.join(tmpDir, 'source.zip');

  try {
    await sock.sendMessage(chatId, { text: '🔍 Checking johntezali56/riammd for updates...' });

    const headers = { 'User-Agent': 'Riam-MD-Updater', Accept: 'application/vnd.github+json' };
    const [commitResponse, packageResponse] = await Promise.all([
      axios.get(API + '/commits/' + BRANCH, { headers, timeout: 15000 }),
      axios.get('https://raw.githubusercontent.com/' + OWNER + '/' + REPOSITORY + '/' + BRANCH + '/package.json', { timeout: 15000 }),
    ]);

    const latestCommit = commitResponse.data?.sha;
    const remoteVersion = packageResponse.data?.version || 'unknown';
    let installedVersion = 'unknown';
    try { installedVersion = require('../package.json').version || 'unknown'; } catch (_) {}
    try { installedVersion = require('../package.json').version || 'unknown'; } catch (_) {}
    if (!latestCommit) throw new Error('GitHub did not return the latest commit SHA.');

    let installedCommit = null;
    try {
      installedCommit = JSON.parse(fs.readFileSync(markerPath, 'utf8')).commit;
    } catch (_) {}

    if (installedCommit === latestCommit) {
      await sock.sendMessage(chatId, {
        text: '✅ *Riam-MD is already up to date!*\n\n📦 Version: *v' + remoteVersion + '*\n🔖 Commit: ' + latestCommit.slice(0, 7),
      });
      return;
    }

    await sock.sendMessage(chatId, {
      text: '🆕 *Riam-MD update found*\n\n📦 Repository: ' + OWNER + '/' + REPOSITORY +
        '\n🌿 Branch: ' + BRANCH + '\n🔖 Commit: ' + latestCommit.slice(0, 7) +
        '\n📦 Version: v' + remoteVersion + '\n\n⏬ Downloading source...',
    });

    fs.mkdirSync(tmpDir, { recursive: true });
    const download = await axios.get(
      'https://codeload.github.com/' + OWNER + '/' + REPOSITORY + '/zip/refs/heads/' + BRANCH,
      { responseType: 'arraybuffer', timeout: 120000, maxContentLength: 100 * 1024 * 1024 }
    );
    fs.writeFileSync(zipPath, Buffer.from(download.data));

    await sock.sendMessage(chatId, { text: '📦 Extracting and applying Riam-MD files...' });
    new AdmZip(zipPath).extractAllTo(tmpDir, true);

    const extracted = fs.readdirSync(tmpDir)
      .map(name => path.join(tmpDir, name))
      .find(candidate => fs.statSync(candidate).isDirectory() && fs.existsSync(path.join(candidate, 'package.json')));
    if (!extracted) throw new Error('The downloaded archive does not contain a valid Riam-MD project.');

    const SKIP_FILES = new Set(['settings.js', '.env', 'creds.json', 'package-lock.json']);
    const SKIP_DIRS = new Set(['data', 'session', 'node_modules', 'eplugins']);
    let updated = 0;
    let skipped = 0;

    function copyTree(source, destination) {
      fs.mkdirSync(destination, { recursive: true });
      for (const item of fs.readdirSync(source, { withFileTypes: true })) {
        const sourcePath = path.join(source, item.name);
        const destinationPath = path.join(destination, item.name);
        if (item.isDirectory()) {
          if (SKIP_DIRS.has(item.name)) {
            skipped++;
            continue;
          }
          copyTree(sourcePath, destinationPath);
        } else if (item.isFile()) {
          if (SKIP_FILES.has(item.name)) {
            skipped++;
            continue;
          }
          fs.copyFileSync(sourcePath, destinationPath);
          updated++;
        }
      }
    }

    copyTree(extracted, rootDir);

    fs.mkdirSync(markerDir, { recursive: true });
    fs.writeFileSync(markerPath, JSON.stringify({
      repository: OWNER + '/' + REPOSITORY,
      branch: BRANCH,
      commit: latestCommit,
      version: remoteVersion,
      updatedAt: new Date().toISOString(),
    }, null, 2));

    await sock.sendMessage(chatId, {
      text: '✅ *Riam-MD updated successfully!*\n\n📦 Version: *v' + remoteVersion +
        '*\n🔄 Version: v' + installedVersion + ' → *v' + remoteVersion + '*\n🔖 Commit: ' + latestCommit.slice(0, 7) + '\n📝 Files updated: ' + updated +
        '\n⏭️ Items preserved: ' + skipped + '\n\n🔄 Restarting bot...',
    });

    fs.rmSync(tmpDir, { recursive: true, force: true });
    // The parent supervisor restarts the engine when this process exits.
    // Close the socket without logging out, then exit cleanly.
    setTimeout(() => {
      try { sock.end(undefined); } catch (_) {}
      process.exit(0);
    }, 2500);
  } catch (error) {
    console.error('[update] GitHub update failed:', error);
    await sock.sendMessage(chatId, { text: '❌ Update failed: ' + error.message });
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  }
});
