/**
 * One server for the whole run: the app is built into a temporary folder and served by the real
 * API, with a database of its own and drawn books instead of a model (backend/tests/e2e_server.py).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('..', import.meta.url));
const BACKEND = join(APP, '../backend');

export default async function setup() {
  // While writing tests: start the server by hand and give its two answers, it saves half a minute.
  if (process.env.SHELF_E2E_URL && process.env.SHELF_E2E_PHOTOS) return;
  const dist = await mkdtemp(join(tmpdir(), 'shelf-app-'));
  const server = spawn('.venv/bin/python', ['-m', 'tests.e2e_server', dist], {
    cwd: BACKEND,
    env: { ...process.env, MALLOC_ARENA_MAX: '2' }, // or it keeps a gigabyte for the photos of all those households
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const stop = async () => {
    server.stdin.end(); // it notices, and takes its database with it
    if (server.exitCode === null) await once(server, 'exit');
    await rm(dist, { recursive: true });
  };
  try {
    const [ready] = await Promise.all([firstLine(server), build(dist)]);
    const { url, photos } = JSON.parse(ready);
    process.env.SHELF_E2E_URL = url;
    process.env.SHELF_E2E_PHOTOS = photos;
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}

async function build(folder: string) {
  // Another build may be going on; this one keeps to its own folder.
  const vite = spawn('npx', ['vite', 'build', '--outDir', folder, '--emptyOutDir', '--logLevel', 'error', '--bypass-lock'], {
    cwd: APP,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: 'inherit',
  });
  const [code] = await once(vite, 'exit');
  if (code !== 0) throw new Error('The app could not be built');
}

async function firstLine(server: ChildProcess): Promise<string> {
  for await (const line of createInterface({ input: server.stdout! })) return line;
  throw new Error('The server did not start; is Postgres running?');
}
