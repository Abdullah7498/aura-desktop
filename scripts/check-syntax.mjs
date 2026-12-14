import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

async function walk(directory) {
    const entries = await readdir(directory, {withFileTypes: true});
    const files = [];
    for (const entry of entries) {
        const path = join(directory, entry.name);
        if (entry.isDirectory())
            files.push(...await walk(path));
        else if (/\.(mjs|js)$/.test(entry.name))
            files.push(path);
    }
    return files;
}

const files = [...await walk('src'), 'extension.js', 'prefs.js'];
for (const file of files) {
    const result = spawnSync(process.execPath, ['--check', file], {stdio: 'inherit'});
    if (result.status !== 0)
        process.exit(result.status ?? 1);
}
console.log(`Syntax OK: ${files.length} JavaScript modules`);
const shell = spawnSync('bash', ['-n', 'scripts/install.sh', 'scripts/uninstall.sh', 'scripts/rollback.sh'],
    {stdio: 'inherit'});
if (shell.error || shell.status !== 0) {
    console.error('Shell script syntax check failed.');
    process.exit(shell.status ?? 1);
}
console.log('Syntax OK: install, uninstall, and rollback scripts');
