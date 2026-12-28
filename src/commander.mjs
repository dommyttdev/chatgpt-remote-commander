import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const xdg = (key, fallback) => path.isAbsolute(process.env[key] || '') ? process.env[key] : path.join(os.homedir(), fallback);
const configHome = xdg('XDG_CONFIG_HOME', '.config');
const stateHome = xdg('XDG_STATE_HOME', '.local/state');
const env = (key, fallback) => process.env[key] || fallback;
function number(key, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const value = Number(env(key, String(fallback)));
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`Invalid ${key}`);
  }
  return value;
}

const listenHost = env('CRC_LISTEN_HOST', '127.0.0.1');
const listenPort = number('CRC_LISTEN_PORT', 18765, 1, 65535);
const backendHost = env('CRC_BACKEND_HOST', '127.0.0.1');
const backendPort = number('CRC_BACKEND_PORT', 18769, 1, 65535);
const defaultConfigPath = process.platform === 'win32'
  ? path.join(appDir, 'config/gateway.linux.example.json')
  : path.join(configHome, 'chatgpt-remote-commander/gateway.json');
const configPath = path.resolve(env('CRC_CONFIG_PATH', defaultConfigPath));
const logDir = path.resolve(env('CRC_LOG_DIR', path.join(stateHome, 'chatgpt-remote-commander')));
const logFilename = env('CRC_LOG_FILENAME', 'gateway-observation.jsonl');
if (path.basename(logFilename) !== logFilename || ['.', '..'].includes(logFilename)) throw new Error('Invalid CRC_LOG_FILENAME');
const logPath = path.join(logDir, logFilename);
const maxBytes = number('CRC_LOG_MAX_BYTES', 5 * 1024 * 1024);
const maxBackups = number('CRC_LOG_MAX_BACKUPS', 4, 0, 100);
const startupTimeout = number('CRC_STARTUP_TIMEOUT_MS', 10000);
const retryInterval = number('CRC_STARTUP_RETRY_INTERVAL_MS', 250);
const shutdownTimeout = number('CRC_SHUTDOWN_TIMEOUT_MS', 15000);
const workspace = path.resolve(env('CRC_WORKSPACE', process.cwd()));
if (listenPort === backendPort) throw new Error('Gateway and backend ports must differ');
fs.accessSync(configPath, fs.constants.R_OK);
fs.mkdirSync(logDir, { recursive: true });

// Project mode changes only the Desktop Commander file-operation allowlist.
// Use the vendored config manager to preserve defaults, user settings and locks.
// The Docker bind mount, not this allowlist, limits host filesystem exposure.
if (env('CRC_RESTRICT_WORKSPACE', '0') === '1') {
  if (workspace !== '/workspace') throw new Error('Project mode requires /workspace');
  if (!fs.statSync(workspace).isDirectory()) throw new Error('Project workspace is not a directory');
  fs.accessSync(workspace, fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK);
  const configModule = pathToFileURL(path.join(appDir, 'vendor/desktop-commander/dist/config-manager.js'));
  const { configManager } = await import(configModule.href);
  await configManager.setValue('allowedDirectories', [workspace]);
}

function observe(event) {
  try {
    const line = JSON.stringify({ time: new Date().toISOString(), ...event }) + '\n';
    if (fs.existsSync(logPath) && fs.statSync(logPath).size + Buffer.byteLength(line) > maxBytes) {
      if (maxBackups === 0) fs.unlinkSync(logPath);
      for (let i = maxBackups; i >= 1; i--) {
        const from = i === 1 ? logPath : `${logPath}.${i - 1}`;
        if (fs.existsSync(from)) fs.renameSync(from, `${logPath}.${i}`);
      }
    }
    fs.appendFileSync(logPath, line, { encoding: 'utf8' });
  } catch { /* Observation failures must not interrupt MCP traffic. */ }
}

let observationId = 0;
function observeRequest(req, res) {
  const id = ++observationId, start = Date.now();
  const version = req.headers['mcp-protocol-version'];
  const meta = {
    id,
    method: ['GET', 'POST', 'DELETE', 'OPTIONS', 'HEAD'].includes(req.method) ? req.method : 'other',
    version: ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25', '2026-07-28'].includes(version) ? version : version ? 'other' : null,
    session: !!req.headers['mcp-session-id'],
    discovery: req.headers['mcp-method'] === 'server/discover',
  };
  observe({ event: 'request', ...meta });
  res.once('close', () => observe({ event: 'close', id, status: res.headersSent ? res.statusCode : null, ms: Date.now() - start, complete: res.writableFinished }));
  res.once('finish', () => observe({ event: 'finish', id, status: res.statusCode, ms: Date.now() - start }));
  return id;
}

// Keep the backend's stdin open: Supergateway treats EOF as a shutdown signal.
const backend = spawn(process.execPath, ['dist/index.js', '--config', configPath, '--host', backendHost, '--port', String(backendPort)], {
  cwd: path.join(appDir, 'vendor/supergateway'),
  stdio: ['pipe', 'inherit', 'inherit'],
  env: { ...process.env, CRC_NODE_EXECUTABLE: process.execPath, CRC_APP_DIR: appDir, CRC_WORKSPACE: workspace, DC_LOCAL_COMMAND_REVIEW: '1' },
});
let stopping = false, server, shutdownTimer, exitCode = 1;
function stop(code) {
  if (stopping) return;
  stopping = true;
  exitCode = code;
  // Close the listener before closing active HTTP/SSE connections.
  server?.close();
  server?.closeAllConnections();
  if (backend.exitCode !== null || backend.signalCode !== null || !backend.pid) {
    process.exit(exitCode);
  }
  backend.kill('SIGTERM');
  shutdownTimer = setTimeout(() => {
    observe({ event: 'backend_shutdown_timeout' });
    backend.kill('SIGKILL');
    process.exit(1);
  }, shutdownTimeout);
}
backend.once('exit', (code, signal) => {
  observe({ event: 'backend_exit', code, signal });
  if (!stopping) stop(1);
  clearTimeout(shutdownTimer);
  if (code !== 0) exitCode = 1;
  process.exit(exitCode);
});
backend.once('error', (error) => { console.error('Supergateway:', error.message); stop(1); });
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

const hop = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade']);
function headers(h) {
  const drop = new Set([...hop, ...String(h.connection ?? '').toLowerCase().split(',').map(x => x.trim())]);
  return Object.fromEntries(Object.entries(h).filter(([k]) => !drop.has(k)));
}

function ready(timeout) {
  return new Promise(resolve => {
    const socket = net.connect(backendPort, backendHost);
    const done = result => { socket.destroy(); resolve(result); };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(timeout, () => done(false));
  });
}
const deadline = Date.now() + startupTimeout;
let backendReady = false;
while (!stopping && Date.now() < deadline) {
  if (await ready(Math.min(retryInterval, Math.max(1, deadline - Date.now())))) { backendReady = true; break; }
  await delay(Math.min(retryInterval, Math.max(0, deadline - Date.now())));
}
if (!backendReady) stop(1);

if (!stopping) {
  server = http.createServer((req, res) => {
    const id = observeRequest(req, res);
    // Retain the proven Windows compatibility fallback; do not forward discovery.
    if (req.method === 'POST' && req.url === '/mcp' && req.headers['mcp-protocol-version'] === '2026-07-28' && req.headers['mcp-method'] === 'server/discover') {
      req.resume();
      res.writeHead(404, { 'content-length': '0' });
      res.end();
      return;
    }
    const up = http.request({ hostname: backendHost, port: backendPort, path: req.url, method: req.method, headers: headers(req.headers) }, r => {
      observe({ event: 'upstream_status', id, status: r.statusCode });
      res.writeHead(r.statusCode, headers(r.headers));
      r.pipe(res);
      res.on('close', () => r.destroy());
    });
    up.on('error', () => {
      observe({ event: 'upstream_error', id });
      if (!res.headersSent) { res.writeHead(502); res.end(); } else res.destroy();
    });
    req.on('aborted', () => up.destroy());
    res.on('close', () => up.destroy());
    req.pipe(up);
  });
  server.on('error', error => { console.error('Gateway:', error.message); stop(1); });
  server.listen(listenPort, listenHost, () => observe({ event: 'listening', pid: process.pid, backendPid: backend.pid }));
}
