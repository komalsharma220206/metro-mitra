import { spawn } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function launch(name, prefix) {
  const proc = spawn(npmCmd, ['--prefix', path.join(root, prefix), 'run', 'dev'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });
  proc.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return proc;
}

const server = launch('server', 'server');
const client = launch('client', 'client');

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
