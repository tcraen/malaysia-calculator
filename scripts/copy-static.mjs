import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

export async function verifyAppShell(directory, sw) {
  const shellMatch = sw.match(/const APP_SHELL = \[([^\]]*)\]/);
  const shell = shellMatch ? [...shellMatch[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]) : [];
  if (shell.length === 0 || !shell.includes('./index.html')) throw new Error('APP_SHELL must contain index.html.');
  if (new Set(shell).size !== shell.length) throw new Error('Duplicate APP_SHELL entry.');
  const emitted = [];
  async function walk(path, prefix = '.') {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const relative = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) await walk(join(path, entry.name), relative);
      else if (entry.name.endsWith('.js')) emitted.push(relative);
    }
  }
  await walk(directory);
  const missing = emitted.filter((name) => !shell.includes(name));
  if (missing.length) throw new Error(`Emitted modules missing from APP_SHELL: ${missing.join(', ')}`);
  for (const entry of shell) {
    if (!/^\.\/(?:[\w.-]+\/)*[\w.-]*$/.test(entry) || entry.split('/').includes('..')) {
      throw new Error(`Invalid APP_SHELL path: ${entry}`);
    }
    await readFile(join(directory, entry === './' ? 'index.html' : entry));
  }
  return shell;
}

export async function copyStatic(directory = 'dist', publicDirectory = 'public') {
  await mkdir(directory, { recursive: true });
  await cp(publicDirectory, directory, { recursive: true });
  const sw = await readFile(join(directory, 'sw.js'), 'utf8');
  const shell = await verifyAppShell(directory, sw);
  if (!sw.includes('__BUILD_VERSION__')) throw new Error('Service worker build version marker missing.');
  const hash = createHash('sha256').update(sw);
  for (const entry of shell.filter((entry) => entry !== './sw.js').sort()) {
    const content = await readFile(join(directory, entry === './' ? 'index.html' : entry));
    hash.update(`${entry}\0${content.length}\0`).update(content);
  }
  await writeFile(join(directory, 'sw.js'), sw.replace('__BUILD_VERSION__', hash.digest('hex').slice(0, 24)));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await copyStatic();
}
