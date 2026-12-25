import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { installSteps } from '../src/lib/install.ts';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ';
test('each browser gets its own way to install', () => {
  assert.match(installSteps('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19.0 Mobile Safari/604.1', 5).where, /iPhone/);
  assert.match(installSteps(`${MAC}Version/19.0 Safari/605.1.15`, 5).where, /iPad/);
  assert.match(installSteps(`${MAC}Version/19.0 Safari/605.1.15`, 0).steps[1], /Add to Dock/);
  assert.match(installSteps(`${MAC}Chrome/140.0 Safari/537.36`, 0).steps[0], /address bar/);
  assert.match(installSteps('Mozilla/5.0 (Linux; Android 16) Chrome/140.0 Mobile Safari/537.36', 5).where, /Android/);
  assert.match(installSteps('Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0', 0).steps[0], /Chrome, Edge or Safari/);
});

test('the manifest is linked and its icons exist', () => {
  const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  assert.equal(m.display, 'standalone');
  for (const i of m.icons) assert.ok(existsSync(`public${i.src}`), i.src);
  assert.match(readFileSync('public/index.html', 'utf8'), /rel="manifest" href="\/manifest\.webmanifest"/);
});
