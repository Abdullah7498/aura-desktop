import {cp, mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

const uuid = 'aura-desktop@auradesktop.local';
const output = `dist/${uuid}`;
const archive = `dist/${uuid}.zip`;
const marker = 'Aura Desktop user installation bundle. Do not edit generated bundle files.\n';
await mkdir('dist', {recursive: true});
const temporary = join('dist', `.aura-build-${process.pid}`);
const staged = `${temporary}/${uuid}`;
const stagedZip = `${uuid}.zip`;
try {
    await mkdir(staged, {recursive: true});
    for (const path of ['metadata.json', 'extension.js', 'prefs.js', 'stylesheet.css', 'src', 'schemas', 'assets'])
        await cp(path, `${staged}/${path}`, {recursive: true});
    await writeFile(`${staged}/INSTALL_INFO`, marker);
    const zip = spawnSync('zip', ['-qr', stagedZip, uuid], {cwd: temporary, stdio: 'inherit'});
    if (zip.error || zip.status !== 0)
        throw zip.error ?? new Error('zip failed; the zip utility is required to package Aura Desktop');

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
