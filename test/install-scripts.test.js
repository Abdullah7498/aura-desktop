import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {access, mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const uuid = 'aura-desktop@auradesktop.local';
const glibAvailable = spawnSync('glib-compile-schemas', ['--version'], {stdio: 'ignore'}).status === 0;

test('user installation, replacement backup, uninstall, and rollback are reversible',
    {skip: !glibAvailable && 'glib-compile-schemas is unavailable'}, async t => {
        const root = await mkdtemp(join(tmpdir(), 'aura-install-test-'));
        t.after(() => rm(root, {recursive: true, force: true}));
        const data = join(root, 'data');
        const source = join(root, 'package');
        const fakeBin = join(root, 'bin');
        await mkdir(join(source, 'schemas'), {recursive: true});
        await mkdir(join(source, 'src', 'core'), {recursive: true});
        await mkdir(fakeBin);
        await writeFile(join(source, 'metadata.json'), JSON.stringify({uuid}, null, 2));
        await writeFile(join(source, 'extension.js'), 'new version');
        await writeFile(join(source, 'prefs.js'), 'preferences');
        await writeFile(join(source, 'stylesheet.css'), '.aura-test {}');
        await writeFile(join(source, 'src', 'core', 'runtime.js'), 'runtime');
        await writeFile(join(source, 'schemas', 'org.gnome.shell.extensions.aura-desktop.gschema.xml'),
            `<?xml version="1.0" encoding="UTF-8"?><schemalist><schema id="org.gnome.shell.extensions.aura-desktop" path="/org/gnome/shell/extensions/aura-desktop/"><key name="enabled" type="b"><default>true</default></key></schema></schemalist>`);
        await writeFile(join(fakeBin, 'gnome-extensions'), '#!/bin/sh\nexit 0\n', {mode: 0o755});
        const env = {...process.env, XDG_DATA_HOME: data,
            PATH: `${fakeBin}:${process.env.PATH}`};
        const run = (script, args = []) => {
            const result = spawnSync('bash', [script, ...args], {env, encoding: 'utf8'});
            assert.equal(result.status, 0, result.stderr || result.stdout);
            return result.stdout;
        };
        const target = join(data, 'gnome-shell', 'extensions', uuid);
        await writeFile(join(root, 'invalid.zip'), 'not an Aura directory');
        const invalidZip = spawnSync('bash', ['scripts/install.sh', join(root, 'invalid.zip')], {env, encoding: 'utf8'});
        assert.notEqual(invalidZip.status, 0);
        run('scripts/install.sh', [source]);
        assert.equal(await readFile(join(target, 'extension.js'), 'utf8'), 'new version');
        await rm(join(source, 'prefs.js'));
        const incompleteInstall = spawnSync('bash', ['scripts/install.sh', source], {env, encoding: 'utf8'});
        assert.notEqual(incompleteInstall.status, 0);
        assert.equal(await readFile(join(target, 'extension.js'), 'utf8'), 'new version');
        await writeFile(join(source, 'prefs.js'), 'preferences');
        await symlink('/etc/passwd', join(source, 'external-link'));
        const unsafeInstall = spawnSync('bash', ['scripts/install.sh', source], {env, encoding: 'utf8'});
        assert.notEqual(unsafeInstall.status, 0);
        assert.equal(await readFile(join(target, 'extension.js'), 'utf8'), 'new version');
        await rm(join(source, 'external-link'));
        await writeFile(join(fakeBin, 'gnome-extensions'), '#!/bin/sh\nexit 1\n', {mode: 0o755});
        const blockedUninstall = spawnSync('bash', ['scripts/uninstall.sh'], {env, encoding: 'utf8'});
        assert.notEqual(blockedUninstall.status, 0);
        assert.equal(await readFile(join(target, 'extension.js'), 'utf8'), 'new version',
            'uninstall preserves the active files when disabling the extension fails');
        await writeFile(join(fakeBin, 'gnome-extensions'), '#!/bin/sh\nexit 0\n', {mode: 0o755});
        await writeFile(join(target, 'extension.js'), 'previous version');
        const realMv = spawnSync('which', ['mv'], {encoding: 'utf8'}).stdout.trim();
        await writeFile(join(fakeBin, 'mv'), `#!/bin/sh\ncount_file="$XDG_DATA_HOME/mv-count"\ncount=$(cat "$count_file" 2>/dev/null || echo 0)\ncount=$((count + 1))\nprintf '%s' "$count" > "$count_file"\nif [ "$count" = "$AURA_TEST_FAIL_MV_AT" ]; then exit 91; fi\nexec "$AURA_TEST_REAL_MV" "$@"\n`, {mode: 0o755});
        await rm(join(data, 'mv-count'), {force: true});
        const failedReplacement = spawnSync('bash', ['scripts/install.sh', source], {env: {...env,
            AURA_TEST_REAL_MV: realMv, AURA_TEST_FAIL_MV_AT: '2'}, encoding: 'utf8'});
        assert.notEqual(failedReplacement.status, 0);
        assert.equal(await readFile(join(target, 'extension.js'), 'utf8'), 'previous version',
            'failed replacement restores the prior installation');
        await rm(join(fakeBin, 'mv'));
        const installOutput = run('scripts/install.sh', [source]);
        const previousBackup = installOutput.match(/Previous installation backed up to: (.+)/)?.[1];
        assert.ok(previousBackup);
        assert.equal(await readFile(join(previousBackup, 'extension.js'), 'utf8'), 'previous version');
        const uninstallOutput = run('scripts/uninstall.sh');
        const uninstalledBackup = uninstallOutput.match(/moved the installation to: (.+)/)?.[1];
        assert.ok(uninstalledBackup);
        await assert.rejects(access(target));
        await rm(join(previousBackup, 'prefs.js'));
        const incompleteRollback = spawnSync('bash', ['scripts/rollback.sh', previousBackup], {env, encoding: 'utf8'});
        assert.notEqual(incompleteRollback.status, 0);
        await writeFile(join(previousBackup, 'prefs.js'), 'preferences');
        await symlink('/nonexistent/aura-target', target);
        for (const [script, args] of [['scripts/install.sh', [source]],
            ['scripts/rollback.sh', [previousBackup]], ['scripts/uninstall.sh', []]]) {
            const unsafeTarget = spawnSync('bash', [script, ...args], {env, encoding: 'utf8'});
            assert.notEqual(unsafeTarget.status, 0, `${script} should reject a symlink target`);
        }
        await rm(target);
        run('scripts/rollback.sh', [previousBackup]);
        assert.equal(await readFile(join(target, 'extension.js'), 'utf8'), 'previous version');
        await rm(join(data, 'mv-count'), {force: true});
        await writeFile(join(fakeBin, 'mv'), `#!/bin/sh\ncount_file="$XDG_DATA_HOME/mv-count"\ncount=$(cat "$count_file" 2>/dev/null || echo 0)\ncount=$((count + 1))\nprintf '%s' "$count" > "$count_file"\nif [ "$count" = "$AURA_TEST_FAIL_MV_AT" ]; then exit 91; fi\nexec "$AURA_TEST_REAL_MV" "$@"\n`, {mode: 0o755});
        const failedRollback = spawnSync('bash', ['scripts/rollback.sh', uninstalledBackup], {env: {...env,
            AURA_TEST_REAL_MV: realMv, AURA_TEST_FAIL_MV_AT: '2'}, encoding: 'utf8'});
        assert.notEqual(failedRollback.status, 0);
        assert.equal(await readFile(join(target, 'extension.js'), 'utf8'), 'previous version',
            'failed rollback restores the installation it displaced');
        assert.equal(await readFile(join(uninstalledBackup, 'extension.js'), 'utf8'), 'new version');
        await symlink('/etc/passwd', join(uninstalledBackup, 'external-link'));
        const unsafeRollback = spawnSync('bash', ['scripts/rollback.sh', uninstalledBackup], {env, encoding: 'utf8'});
        assert.notEqual(unsafeRollback.status, 0);
        assert.equal(await readFile(join(target, 'extension.js'), 'utf8'), 'previous version');
    });
