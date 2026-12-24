// Use Node's dotenv parser and a shell-free launch on Windows and Unix.
import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const keys = ['GOOGLE_MAPS_API_KEY', 'WEATHERAPI_KEY', 'AQI_API_TOKEN'];
const env = {...process.env};
for (const name of ['.env.local', '.env']) {
  try {
    const file = parseEnv(readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
    for (const key of keys) env[key] ??= file[key];
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Cannot read local configuration in ' + name);
      process.exit(1);
    }
  }
}
const missing = keys.filter(key => !env[key]?.trim());
if (missing.length) console.warn('Unavailable dashboard settings:', missing.join(', '));
const cli = fileURLToPath(new URL('../node_modules/vercel/dist/vc.js', import.meta.url));
const child = spawn(process.execPath, [cli, 'dev', '--local', '--listen', '127.0.0.1:3000'], {
  cwd: root, env, stdio: 'inherit', shell: false
});
child.on('error', () => {
  console.error('Could not launch the pinned Vercel CLI. Run npm ci first.');
  process.exitCode = 1;
});
child.on('exit', code => { process.exitCode = code ?? 1; });
