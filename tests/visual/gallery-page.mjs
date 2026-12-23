// Turns the pictures `gallery.spec.ts` took into one page to look through: `node tests/visual/gallery-page.mjs <folder>`.
// The pictures of a device go into one script each, so the page opens from a downloaded folder and publishes as four files.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = process.argv[2] ?? 'gallery';
const notes = readdirSync(folder).filter((name) => name.endsWith('.json'));
const shots = notes.flatMap((name) => JSON.parse(readFileSync(join(folder, name), 'utf8')));
if (!shots.length) throw new Error(`no pictures described in ${folder}`);

const states = new Map();
const pictures = {};
for (const { id, no, title, walk, device, file, full } of shots) {
  const state = states.get(id) ?? states.set(id, { no, title, walk, devices: {} }).get(id);
  state.devices[device] ??= {};
  state.devices[device][full ? 'full' : 'view'] = file;
  (pictures[device] ??= {})[file] = `data:image/jpeg;base64,${readFileSync(join(folder, file)).toString('base64')}`;
}
for (const [device, files] of Object.entries(pictures)) {
  writeFileSync(join(folder, `pictures-${device}.js`), `Object.assign((window.PICTURES ||= {}), ${JSON.stringify(files)});\n`);
}
const data = [...states.values()].sort((a, b) => a.no - b.no);
const date = new Date().toISOString().slice(0, 10);
const template = readFileSync(new URL('./gallery-page.html', import.meta.url), 'utf8');
writeFileSync(join(folder, 'index.html'), template.replace('__DATE__', date).replace('__DATA__', () => JSON.stringify(data).replaceAll('<', '\\u003c')));
rmSync(join(folder, 'img'), { recursive: true });
for (const name of notes) rmSync(join(folder, name));
console.log(`${join(folder, 'index.html')}: ${data.length} states, ${shots.length} pictures`);
