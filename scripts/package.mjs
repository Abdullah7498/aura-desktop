import {cp, lstat, mkdir, readFile, readdir, rename, rm, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

const uuid = 'aura-desktop@auradesktop.local';
const output = `dist/${uuid}`;
const archive = `dist/${uuid}.zip`;
const marker = 'Aura Desktop user installation bundle. Do not edit generated bundle files.\n';
async function checkBundleTree(root, relative = '') {
    for (const entry of await readdir(join(root, relative), {withFileTypes: true})) {
        const path = join(relative, entry.name);
        const stats = await lstat(join(root, path));
        if (stats.isSymbolicLink() || (!stats.isDirectory() && !stats.isFile()))
            throw new Error(`Bundle contains an unsafe file type: ${path}`);
        if (stats.isDirectory()) {
            if (!['src', 'schemas', 'assets'].some(prefix => path === prefix || path.startsWith(`${prefix}/`)))
                throw new Error(`Bundle contains an unexpected directory: ${path}`);
            await checkBundleTree(root, path);
        } else if (!((path.startsWith('src/') && path.endsWith('.js')) ||
            (path.startsWith('assets/') && path.endsWith('.svg')) ||
            path === 'schemas/org.gnome.shell.extensions.aura-desktop.gschema.xml' ||
            ['metadata.json', 'extension.js', 'prefs.js', 'stylesheet.css', 'INSTALL_INFO'].includes(path))) {
            throw new Error(`Bundle contains an unexpected file: ${path}`);
        }
    }
}
await mkdir('dist', {recursive: true});
const temporary = join('dist', `.aura-build-${process.pid}`);
const staged = `${temporary}/${uuid}`;
const stagedZip = `${uuid}.zip`;
try {
    await mkdir(staged, {recursive: true});
    for (const path of ['metadata.json', 'extension.js', 'prefs.js', 'stylesheet.css', 'src', 'schemas', 'assets'])
        await cp(path, `${staged}/${path}`, {recursive: true});
    await writeFile(`${staged}/INSTALL_INFO`, marker);
    await checkBundleTree(staged);
    const zip = spawnSync('zip', ['-qr', stagedZip, uuid], {cwd: temporary, stdio: 'inherit'});
    if (zip.error) throw new Error('zip is required to package Aura Desktop', {cause: zip.error});
    if (zip.status !== 0) throw new Error('zip failed while packaging Aura Desktop');

    try {
        const existing = await readFile(`${output}/INSTALL_INFO`, 'utf8');
        if (existing !== marker)
            throw new Error(`${output} already exists and is not an Aura generated bundle; refusing to overwrite it`);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
    try {
        await readFile(archive);
        const existingMarker = spawnSync('unzip', ['-p', archive, `${uuid}/INSTALL_INFO`], {encoding: 'utf8'});
        if (existingMarker.error || existingMarker.status !== 0 || existingMarker.stdout !== marker)
            throw new Error(`${archive} exists and is not an Aura generated archive; refusing to overwrite it`);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
    await rm(output, {recursive: true, force: true});
    await rename(staged, output);
    await rename(join(temporary, stagedZip), archive);
    console.log(`Created ${output} and ${archive}`);
} finally {
    await rm(temporary, {recursive: true, force: true});
}
