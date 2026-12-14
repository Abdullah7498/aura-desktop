import {readFile, readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

const uuid = 'aura-desktop@auradesktop.local';
const root = `dist/${uuid}`;
const archive = `dist/${uuid}.zip`;
async function files(directory, prefix = '') {
    const result = [];
    for (const entry of await readdir(join(directory, prefix), {withFileTypes: true})) {
        const path = join(prefix, entry.name);
        if (entry.isDirectory()) result.push(...await files(directory, path));
        else result.push(path);
    }
    return result;
}

const expected = (await files(root)).sort();
const listing = spawnSync('unzip', ['-Z1', archive], {encoding: 'utf8'});
if (listing.error) throw new Error('unzip is required to verify the extension ZIP', {cause: listing.error});
if (listing.status !== 0) throw new Error(`Cannot inspect extension ZIP: ${listing.stderr}`);
const actual = listing.stdout.split('\n').filter(path => path && !path.endsWith('/'))
    .map(path => {
        if (!path.startsWith(`${uuid}/`)) throw new Error(`Unexpected ZIP path: ${path}`);
        return path.slice(uuid.length + 1);
    }).sort();
if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error('ZIP contents differ from the generated extension directory');
for (const name of ['metadata.json', 'extension.js', 'prefs.js', 'stylesheet.css',
    'schemas/org.gnome.shell.extensions.aura-desktop.gschema.xml', 'src/core/runtime.js',
    'src/compat/shell51.js', 'src/core/theme-presets.js', 'assets/icons/aura-mark.svg']) {
    if (!actual.includes(name)) throw new Error(`Extension ZIP is missing ${name}`);
}
const metadata = JSON.parse(await readFile(`${root}/metadata.json`, 'utf8'));
if (metadata.uuid !== uuid || metadata['settings-schema'] !== 'org.gnome.shell.extensions.aura-desktop' ||
    !Array.isArray(metadata['shell-version']) || JSON.stringify(metadata['shell-version']) !== '["51"]')
    throw new Error('Package metadata does not match the Aura Desktop GNOME 51 target');
console.log(`Package verified: ${actual.length} files, UUID and Shell 51 metadata`);
