import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('release metadata, package version, UUID and product identity agree', () => {
    const packageInfo = JSON.parse(read('package.json'));
    const metadata = JSON.parse(read('metadata.json'));
    assert.equal(packageInfo.version, metadata['version-name']);
    assert.equal(packageInfo.version, '0.1.0-alpha');
    assert.equal(metadata.name, 'Aura Desktop');
    assert.equal(metadata.uuid, 'aura-desktop@auradesktop.local');
    assert.equal(metadata['settings-schema'], 'org.gnome.shell.extensions.aura-desktop');
    assert.deepEqual(metadata['shell-version'], ['51']);
    assert.match(read('README.md'), /Elegance without limits\./);
    for (const script of ['scripts/install.sh', 'scripts/uninstall.sh', 'scripts/rollback.sh'])
        assert.match(read(script), /uuid='aura-desktop@auradesktop\.local'/);
});
