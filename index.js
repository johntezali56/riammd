'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const enginePath = path.join(__dirname, 'engine.js');
const packagePath = path.join(__dirname, 'package.json');
const dependencyMarker = path.join(__dirname, '.deps-hash');
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30000;
const STABLE_UPTIME_MS = 60000;

let child = null;
let stopping = false;
let restartTimer = null;
let restartCount = 0;
let childStartedAt = 0;
let starting = false;

function getPackageHash() {
  const packageData = fs.readFileSync(packagePath);
  return crypto.createHash('sha256').update(packageData).digest('hex');
}

function runNpmInstall() {
  return new Promise((resolve, reject) => {
    console.log('[deploy] Installing dependencies...');
    const npm = spawn('npm', ['install', '--no-audit', '--no-fund', '--maxsockets=1'], {
      cwd: __dirname,
      env: process.env,
      stdio: 'inherit',
      windowsHide: true
    });

    npm.once('error', reject);
    npm.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error('npm install failed (code: ' + code + ', signal: ' + (signal || 'none') + ')'));
    });
  });
}

async function ensureDependencies() {
  if (!fs.existsSync(packagePath)) throw new Error('package.json was not found.');

  const currentHash = getPackageHash();
  let installedHash = '';

  try {
    installedHash = fs.readFileSync(dependencyMarker, 'utf8').trim();
  } catch (_) {}

  if (fs.existsSync(path.join(__dirname, 'node_modules')) && installedHash === currentHash) {
    console.log('[deploy] Dependencies unchanged; skipping installation.');
    return;
  }

  await runNpmInstall();
  fs.writeFileSync(dependencyMarker, currentHash + '\n');
  console.log('[deploy] Dependencies are ready.');
}

async function startEngine() {
  if (stopping || child || starting) return;
  starting = true;

  try {
    await ensureDependencies();
  } catch (error) {
    starting = false;
    console.error('[deploy] Dependency setup failed:', error.message);
    scheduleRestart();
    return;
  }

  if (stopping) {
    starting = false;
    return;
  }

  childStartedAt = Date.now();
  console.log('[supervisor] Starting Riam-MD engine...');

  child = spawn(process.execPath, [enginePath], {
    cwd: __dirname,
    env: process.env,
    stdio: 'inherit',
    windowsHide: true
  });
  starting = false;

  child.on('error', (error) => {
    console.error('[supervisor] Engine process error:', error);
  });

  child.on('exit', (code, signal) => {
    child = null;

    if (stopping) return;

    const uptime = Date.now() - childStartedAt;
    if (uptime >= STABLE_UPTIME_MS) restartCount = 0;

    console.log(
      '[supervisor] Engine exited (code: ' + code +
      ', signal: ' + (signal || 'none') +
      ').'
    );
    scheduleRestart();
  });
}

function scheduleRestart() {
  if (stopping || restartTimer) return;

  const delay = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * (2 ** Math.min(restartCount, 5)));
  restartCount += 1;

  console.log('[supervisor] Restarting in ' + delay + 'ms.');
  restartTimer = setTimeout(() => {
    restartTimer = null;
    startEngine();
  }, delay);
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;

  console.log('[supervisor] Received ' + signal + '; stopping Riam-MD.');
  if (restartTimer) {
    clearTimeout(restartTimer);
    restartTimer = null;
  }

  if (!child) {
    process.exit(0);
    return;
  }

  const runningChild = child;
  const forceTimer = setTimeout(() => {
    try { runningChild.kill('SIGKILL'); } catch (_) {}
  }, 8000);
  forceTimer.unref();

  runningChild.once('exit', () => {
    clearTimeout(forceTimer);
    process.exit(0);
  });

  try {
    runningChild.kill('SIGTERM');
  } catch (_) {
    clearTimeout(forceTimer);
    process.exit(0);
  }
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

startEngine();
