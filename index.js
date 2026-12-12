'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');

const enginePath = path.join(__dirname, 'engine.js');
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30000;
const STABLE_UPTIME_MS = 60000;

let child = null;
let stopping = false;
let restartTimer = null;
let restartCount = 0;
let childStartedAt = 0;

function startEngine() {
  if (stopping || child) return;

  childStartedAt = Date.now();
  console.log('[supervisor] Starting Riam-MD engine...');

  child = spawn(process.execPath, [enginePath], {
    cwd: __dirname,
    env: process.env,
    stdio: 'inherit',
    windowsHide: true
  });

  child.on('error', (error) => {
    console.error('[supervisor] Engine process error:', error);
  });

  child.on('exit', (code, signal) => {
    child = null;

    if (stopping) return;

    const uptime = Date.now() - childStartedAt;
    if (uptime >= STABLE_UPTIME_MS) restartCount = 0;

    const delay = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * (2 ** Math.min(restartCount, 5)));
    restartCount += 1;

    console.log(
      '[supervisor] Engine exited (code: ' + code +
      ', signal: ' + (signal || 'none') +
      '). Restarting in ' + delay + 'ms.'
    );

    restartTimer = setTimeout(() => {
      restartTimer = null;
      startEngine();
    }, delay);
  });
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
