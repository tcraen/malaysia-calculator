import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
