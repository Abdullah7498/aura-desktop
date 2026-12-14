import {access, readFile, readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {dirname, join, resolve} from 'node:path';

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
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/\b(?:import|export)\s+(?:[^;'"\n]*?\s+from\s*)?['"](\.[^'"]+)['"]/g)) {
        const target = resolve(dirname(file), match[1]);
        try { await access(target); } catch {
            throw new Error(`${file} imports missing local module ${match[1]}`);
        }
    }
}
console.log(`Syntax and local imports OK: ${files.length} JavaScript modules`);
const css = (await readFile('stylesheet.css', 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
if (/@import\b|url\s*\(/i.test(css))
    throw new Error('Stylesheet may not import or load external resources');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
if (rules.length === 0 || css.replace(/([^{}]+)\{([^{}]*)\}/g, '').trim())
    throw new Error('Malformed Aura stylesheet blocks');
for (const [, selector, body] of rules) {
    if (!selector.trim().startsWith('.aura-')) throw new Error(`Unscoped Aura selector: ${selector.trim()}`);
    for (const declaration of body.split(';').map(value => value.trim()).filter(Boolean))
        if (!/^[a-z-]+:\s*[^;{}]+$/.test(declaration)) throw new Error(`Malformed CSS declaration: ${declaration}`);
}
console.log(`Stylesheet structure OK: ${rules.length} Aura-scoped rules`);
const shell = spawnSync('bash', ['-n', 'scripts/install.sh', 'scripts/uninstall.sh', 'scripts/rollback.sh'],
    {stdio: 'inherit'});
if (shell.error || shell.status !== 0) {
    console.error('Shell script syntax check failed.');
    process.exit(shell.status ?? 1);
}
console.log('Syntax OK: install, uninstall, and rollback scripts');
const rpmShell = spawnSync('bash', ['-n', 'scripts/package-rpm.sh'], {stdio: 'inherit'});
if (rpmShell.error || rpmShell.status !== 0) {
    console.error('RPM packaging script syntax check failed.');
    process.exit(rpmShell.status ?? 1);
}
const python = spawnSync('python3', ['-c', "import ast, pathlib; ast.parse(pathlib.Path('scripts/benchmark.py').read_text())"],
    {stdio: 'inherit'});
if (python.error || python.status !== 0) {
    console.error('Performance benchmark script syntax check failed.');
    process.exit(python.status ?? 1);
}
console.log('Syntax OK: RPM packaging and Python benchmark scripts');
