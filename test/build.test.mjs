import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyStatic, verifyAppShell } from '../scripts/copy-static.mjs';

async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), 'mycalc-build-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'index.html'), '<html></html>');
  await writeFile(join(root, 'app.js'), 'export const value = 1;');
  return root;
}

test('precache verification fails for an omitted emitted module', async (context) => {
  const root = await fixture(context);
  await assert.rejects(verifyAppShell(root, "const APP_SHELL = ['./index.html'];"), /app.js/);
  await assert.rejects(verifyAppShell(root, 'const APP_SHELL = [];'), /index.html/);
});

test('precache verification fails for stale, duplicate and unsafe entries', async (context) => {
  const root = await fixture(context);
  for (const extra of ["'./missing.css'", "'./app.js'", "'../private'"]) {
    await assert.rejects(verifyAppShell(root, `const APP_SHELL = ['./index.html', './app.js', ${extra}];`));
  }
});

test('precache verification checks nested web modules, not only core', async (context) => {
  const root = await fixture(context);
  await mkdir(join(root, 'web'));
  await writeFile(join(root, 'web', 'locale.js'), 'export const locale = "en";');
  await assert.rejects(verifyAppShell(root, "const APP_SHELL = ['./index.html', './app.js'];"), /web\/locale.js/);
});

test('build cache identity is reproducible and changes with any shell content', async (context) => {
  const root = await fixture(context);
  const output = join(root, 'output');
  const publicDirectory = join(root, 'public');
  await mkdir(publicDirectory);
  await writeFile(join(publicDirectory, 'index.html'), '<html>first</html>');
  await writeFile(join(publicDirectory, 'sw.js'),
    "const VERSION = '__BUILD_VERSION__'; const APP_SHELL = ['./index.html', './sw.js'];");
  await copyStatic(output, publicDirectory);
  const first = await readFile(join(output, 'sw.js'), 'utf8');
  assert.doesNotMatch(first, /__BUILD_VERSION__/);
  await copyStatic(output, publicDirectory);
  assert.equal(await readFile(join(output, 'sw.js'), 'utf8'), first);
  await writeFile(join(publicDirectory, 'index.html'), '<html>second</html>');
  await copyStatic(output, publicDirectory);
  assert.notEqual(await readFile(join(output, 'sw.js'), 'utf8'), first);
});
