// Adds "Antigravity Snowcat" to ~/Applications. Antigravity itself is not modified.
//   node shell/install.mjs            install or update
//   node shell/install.mjs --remove   remove it again
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TARGET = join(homedir(), 'Applications', 'Antigravity Snowcat.app');
const RESOURCES = join(TARGET, 'Contents', 'Resources');
const MARK = join(RESOURCES, 'snowcat');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (process.platform !== 'darwin') fail('The interface layer is macOS only for now. The themes work everywhere.');
if (existsSync(TARGET) && !existsSync(MARK)) fail(`${TARGET} exists but was not made by Snowcat, leaving it alone.`);

if (process.argv.includes('--remove')) {
  rmSync(TARGET, { recursive: true, force: true });
  console.log('Removed. Open Antigravity the usual way.');
  process.exit(0);
}
if (!existsSync('/Applications/Antigravity.app')) fail('Antigravity.app was not found in /Applications.');

// The path from PATH survives upgrades (Homebrew's real path contains the version).
const node = (process.env.PATH || '').split(':').map((dir) => join(dir, 'node')).find((file) => file.startsWith('/') && existsSync(file)) || process.execPath;
const quote = (s) => `"${s.replace(/[\\"]/g, '\\$&')}"`;
const script = readFileSync(join(HERE, 'launcher.applescript'), 'utf8')
  .replace('__NODE__', () => quote(node))
  .replace('__LAUNCH__', () => quote(join(HERE, 'launch.mjs')));

const temp = mkdtempSync(join(tmpdir(), 'snowcat-'));
try {
  const source = join(temp, 'launcher.applescript');
  writeFileSync(source, script);
  execFileSync('osacompile', ['-o', join(temp, 'check.scpt'), source]); // fail before touching the old copy
  mkdirSync(dirname(TARGET), { recursive: true });
  rmSync(TARGET, { recursive: true, force: true });
  execFileSync('osacompile', ['-o', TARGET, source]);
  rmSync(join(RESOURCES, 'Assets.car'), { force: true });
  copyFileSync(join(HERE, 'icon.icns'), join(RESOURCES, 'applet.icns'));
  writeFileSync(MARK, '');
  execFileSync('codesign', ['--force', '--sign', '-', TARGET], { stdio: 'ignore' });
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log(`Installed: ${TARGET}\nOpen it instead of Antigravity.`);
