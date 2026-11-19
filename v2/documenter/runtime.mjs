import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { planTool, inside } from './commands.mjs';

export function runtimeEnv(binding, root, canvasHome, { workshop = false } = {}) {
  return { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: canvasHome ?? binding.home, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8',
    INIT_CWD: root, ARTIFACT_TYPST: binding.typst, ARTIFACT_D2: binding.d2,
    ...(binding.browser ? { ARTIFACT_BROWSER: binding.browser } : {}),
    HOST: '127.0.0.1', PORT: '3000', EXPRESS_SERVER_URL: 'http://127.0.0.1:3000',
    EXCALIDRAW_EXPORT_DIR: workshop ? path.join(root, 'artifact-studio') : root, EXCALIDRAW_NO_AUTOSTART: '1',
    NODE_DISABLE_COLORS: '1', NO_COLOR: '1', DOTENV_CONFIG_PATH: '/dev/null' };
}

export function run(command, args, { cwd, env, stdin, signal, timeout = 180000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true, shell: false });
    let stdout = '', stderr = '', settled = false, failure;
    const kill = () => { if (child.exitCode === null && child.signalCode === null) { try { process.kill(-child.pid, 'SIGTERM'); } catch {} } };
    const abort = () => { failure = new Error('Publication operation interrupted'); kill(); };
    const timer = setTimeout(() => { failure = new Error('Publication operation timed out'); kill(); }, timeout);
    const hard = setTimeout(() => { if (!settled) { try { process.kill(-child.pid, 'SIGKILL'); } catch {} } }, timeout + 5000);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    child.stdout.on('data', data => { stdout += data; if (stdout.length > 8 * 1024 * 1024) { failure = new Error('Publication output limit exceeded'); kill(); } });
    child.stderr.on('data', data => { stderr += data; if (stderr.length > 1024 * 1024) stderr = stderr.slice(-1024 * 1024); });
    const finish = (error, value) => { if (settled) return; settled = true; clearTimeout(timer); clearTimeout(hard); signal?.removeEventListener('abort', abort); error ? reject(error) : resolve(value); };
    child.on('error', error => finish(error));
    child.on('close', code => finish(failure ?? (code === 0 ? undefined : new Error((stderr || stdout || 'Local publication runtime failed').slice(-8000))), stdout.trim()));
    child.stdin.on('error', () => {});
    child.stdin.end(stdin);
  });
}

export async function portAvailable(port) {
  const server = net.createServer();
  try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); }); }
  catch { throw new Error('Canvas port occupied; no existing service was attached, stopped or modified'); }
  finally { if (server.listening) await new Promise(resolve => server.close(resolve)); }
}

export function createRuntime(binding, root, stateDir, { workshop = false } = {}) {
  assert(path.isAbsolute(root) && path.isAbsolute(stateDir));
  let canvas;
  const canvasHome = path.join(stateDir, 'canvas-home');
  const env = () => runtimeEnv(binding, root, canvasHome, { workshop });
  async function health() {
    const response = await fetch('http://127.0.0.1:3000/health', { signal: AbortSignal.timeout(1000), redirect: 'error' });
    return response.json();
  }
  async function owned() {
    assert(canvas && canvas.exitCode === null && canvas.signalCode === null, 'Start the canvas owned by this profile first; no automatic attach/start');
    const value = await health();
    assert(value.pid === canvas.pid && value.service === 'mcp-excalidraw-canvas', 'Canvas identity/owner differs; no operation issued');
    return value;
  }
  async function stop() {
    const child = canvas;
    if (!child || child.exitCode !== null || child.signalCode !== null) { canvas = undefined; return JSON.stringify({ stopped: false, reason: 'No owned running canvas' }); }
    await owned();
    const exit = new Promise(resolve => child.once('exit', resolve));
    child.kill('SIGTERM');
    await Promise.race([exit, new Promise(resolve => setTimeout(resolve, 5000))]);
    assert(child.exitCode !== null || child.signalCode !== null, 'Owned canvas did not stop; not signaling any other pid');
    canvas = undefined;
    return JSON.stringify({ stopped: true });
  }
  return {
    async execute(name, input, signal) {
      const plan = planTool(name, input, root, { workshop });
      if (plan.engine !== 'canvas') {
        if (name === 'artifact-render') {
          const spec = JSON.parse(fs.readFileSync(plan.argv[1], 'utf8'));
          const output = plan.argv[plan.argv.indexOf('--output') + 1];
          for (const asset of spec.assets ?? []) inside(root, path.resolve(path.dirname(output), asset.path));
        }
        const entry = plan.engine === 'fonts' ? path.join(binding.studio, 'scripts/check-fonts.ts') : path.join(binding.studio, 'src/cli/index.ts');
        return run(binding.node, [binding.tsx, '--tsconfig', path.join(binding.studio, 'tsconfig.json'), entry, ...plan.argv], { cwd: root, env: runtimeEnv(binding, root, undefined, { workshop }), signal });
      }
      if (plan.action === 'start') {
        if (canvas && canvas.exitCode === null && canvas.signalCode === null) { await owned(); return JSON.stringify({ url: 'http://127.0.0.1:3000', owned: true, alreadyRunning: true }); }
        await portAvailable(3000);
        fs.mkdirSync(canvasHome, { recursive: true, mode: 0o700 });
        if (workshop) fs.mkdirSync(path.join(root, 'artifact-studio'), { recursive: true });
        canvas = spawn(binding.node, [binding.canvasServer], { cwd: canvasHome, env: env(), stdio: ['ignore', 'ignore', 'ignore'] });
        canvas.on('error', () => {});
        const deadline = Date.now() + 10000;
        while (Date.now() < deadline) {
          if (canvas.exitCode !== null || canvas.signalCode !== null) throw new Error('Owned canvas startup failed; no other service attached');
          try { await owned(); return JSON.stringify({ url: 'http://127.0.0.1:3000', owned: true }); } catch { await new Promise(resolve => setTimeout(resolve, 150)); }
        }
        canvas.kill('SIGTERM'); throw new Error('Owned canvas startup timed out');
      }
      if (plan.action === 'stop') return stop();
      if (plan.action === 'status' && !canvas) return JSON.stringify({ running: false, owned: false, note: 'No existing service was attached' });
      await owned();
       for (let index = 0; index < plan.argv.length; index++) if (plan.argv[index] === '--out') fs.mkdirSync(path.dirname(inside(root, plan.argv[index + 1], { output: workshop })), { recursive: true });
      return run(binding.node, [binding.canvas, ...plan.argv], { cwd: canvasHome, env: env(), stdin: plan.stdin, signal, timeout: 45000 });
    },
    async close() { if (canvas && canvas.exitCode === null && canvas.signalCode === null) await stop(); },
  };
}
