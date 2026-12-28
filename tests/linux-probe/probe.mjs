import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const app = '/opt/crc';
const dc = path.join(app, 'vendor/desktop-commander');
const workspace = process.env.CRC_WORKSPACE;
const requireDc = createRequire(path.join(dc, 'package.json'));
let failed = false;
async function check(name, fn) {
  try { await fn(); console.log(`PASS ${name}`); }
  catch (error) { failed = true; console.error(`FAIL ${name}: ${error.message}`); }
}

await check('Linux non-root runtime; bundled Node not in PATH', async () => {
  assert.equal(process.platform, 'linux');
  assert.notEqual(process.getuid(), 0);
  assert.equal(process.execPath, '/opt/crc/node/bin/node');
  assert.equal(spawnSync('node', ['--version']).error?.code, 'ENOENT');
  assert.equal(spawnSync('ps', ['-e'], { stdio: 'ignore' }).status, 0);
  console.log(`Node ${process.version}; uid=${process.getuid()}`);
});
await check('sharp native module', async () => {
  const png = await requireDc('sharp')({ create: { width: 1, height: 1, channels: 3, background: 'white' } }).png().toBuffer();
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
});
await check('vendored ripgrep binary', async () => {
  const { rgPath } = requireDc('@vscode/ripgrep');
  const result = spawnSync(rgPath, ['--version'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.error?.message || result.stderr);
  console.log(result.stdout.split('\n')[0]);
});

const client = new Client({ name: 'crc-linux-probe', version: '0.0.1' });
let directConnected = false;
try {
  await check('Desktop Commander stdio initialize and tools/list', async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [path.join(dc, 'dist/index.js')],
      cwd: workspace,
      env: { ...process.env, DC_LOCAL_COMMAND_REVIEW: '1' },
      stderr: 'inherit',
    });
    await client.connect(transport, { timeout: 30000 });
    const { tools } = await client.listTools();
    assert(tools.some(tool => tool.name === 'write_pdf'));
    directConnected = true;
    console.log(`${tools.length} tools`);
  });
  if (directConnected) {
    await check('Desktop Commander node:local uses bundled executable', async () => {
      const start = await client.callTool({ name: 'start_process', arguments: { command: 'node:local', timeout_ms: 8000 } });
      assert(!start.isError, JSON.stringify(start.content));
      const pid = start.structuredContent?.pid ?? Number(start.content[0]?.text?.match(/PID (-\d+)/)?.[1]);
      assert(Number.isInteger(pid) && pid < 0, 'No virtual Node session returned');
      try {
        const result = await client.callTool({ name: 'interact_with_process', arguments: { pid, input: 'console.log(process.execPath)', timeout_ms: 8000 } });
        assert(!result.isError, JSON.stringify(result.content));
        assert(JSON.stringify(result.content).includes(process.execPath), 'Unexpected Node executable');
      } finally {
        await client.callTool({ name: 'force_terminate', arguments: { pid } });
      }
    });
    await check('PDF generation using OSS browser discovery/download', async () => {
      const file = path.join(workspace, 'crc-probe.pdf');
      const result = await client.callTool({ name: 'write_pdf', arguments: { path: file, content: '# CRC Linux probe\n\nPDF smoke test.' } }, undefined, { timeout: 240000 });
      assert(!result.isError, JSON.stringify(result.content));
      assert.equal((await fs.readFile(file)).subarray(0, 5).toString(), '%PDF-');
    });
    await check('downloaded Chrome shared libraries', async () => {
      const cache = path.join(os.homedir(), '.claude-server-commander/puppeteer-cache/chrome');
      const versions = await fs.readdir(cache);
      const binaries = [];
      for (const version of versions) {
        const binary = path.join(cache, version, 'chrome-linux64/chrome');
        if (await fs.stat(binary).catch(() => null)) binaries.push(binary);
      }
      assert(binaries.length > 0, 'No completed OSS Chrome download located');
      for (const binary of binaries) {
        const result = spawnSync('ldd', [binary], { encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
        const missing = result.stdout.split('\n').filter(line => line.includes('not found'));
        assert.equal(missing.length, 0, missing.join('\n'));
        console.log(`Chrome: ${path.basename(path.dirname(path.dirname(binary)))}; no missing ldd entries`);
      }
    });
  }
} finally {
  await client.close();
}

const listenPort = Number(process.env.CRC_LISTEN_PORT || 18765);
const url = new URL(`http://127.0.0.1:${listenPort}/mcp`);
const proxy = spawn(path.join(app, 'scripts/crc'), [], {
  stdio: 'inherit',
  env: { ...process.env, CRC_RESTRICT_WORKSPACE: '1' },
});
const exited = new Promise(resolve => {
  proxy.once('exit', (code, signal) => resolve({ code, signal }));
  proxy.once('error', error => resolve({ error }));
});
let httpClient;
try {
  await check('Linux proxy and legacy discovery fallback', async () => {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'server/discover' },
        signal: AbortSignal.timeout(1000),
      }).catch(() => null);
      if (response) {
        assert.equal(response.status, 404);
        assert.equal(await response.text(), '');
        return;
      }
      await delay(250);
    }
    assert.fail('Proxy did not start');
  });
  await check('Project mode restricts file operations without removing defaults', async () => {
    const file = path.join(os.homedir(), '.claude-server-commander/config.json');
    const config = JSON.parse(await fs.readFile(file, 'utf8'));
    assert.deepEqual(config.allowedDirectories, ['/workspace']);
    assert(config.blockedCommands.includes('netsh'));
  });
  await check('Supergateway stateful MCP through proxy', async () => {
    httpClient = new Client({ name: 'crc-linux-probe', version: '0.0.1' });
    await httpClient.connect(new StreamableHTTPClientTransport(url), { timeout: 30000 });
    const { tools } = await httpClient.listTools();
    assert(tools.some(tool => tool.name === 'start_process'));
    console.log(`${tools.length} tools through HTTP`);
  });
} finally {
  await httpClient?.close();
  await check('SIGTERM graceful proxy/backend shutdown', async () => {
    assert(proxy.kill('SIGTERM'), 'Proxy already stopped');
    const result = await Promise.race([exited, delay(20000, { timeout: true }, { ref: false })]);
    assert.equal(result.code, 0, JSON.stringify(result));
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) }).catch(() => null);
    assert.equal(response, null, 'Listener still responds after shutdown');
  });
  if (proxy.exitCode === null && proxy.signalCode === null) proxy.kill('SIGKILL');
}
process.exitCode = failed ? 1 : 0;
