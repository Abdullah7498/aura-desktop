const APP_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}\.desktop$/;
const BUILTIN_PROFILES = [
    {name: 'Work', workspaces: ['Planning', 'Communication', 'Reference'],
        groups: [{name: 'Communication', apps: ['org.gnome.Calendar.desktop', 'org.gnome.Evolution.desktop']}],
        rules: [{appId: 'org.gnome.Calendar.desktop', workspace: 2}, {appId: 'org.gnome.Evolution.desktop', workspace: 2}]},
    {name: 'Personal', workspaces: ['Home', 'Media'], groups: [], rules: []},
    {name: 'Developer', workspaces: ['Editor', 'Terminal', 'Review'],
        groups: [{name: 'Development', apps: ['org.gnome.TextEditor.desktop', 'org.gnome.Terminal.desktop']}],
        rules: [{appId: 'org.gnome.Terminal.desktop', workspace: 2}]},
];

export const DEFAULT_SPACES_DOCUMENT = JSON.stringify({version: 1, profiles: BUILTIN_PROFILES});

export function validateSpacesDocument(text) {
    if (typeof text !== 'string' || text.length > 32768)
        return {valid: false, errors: ['Spaces profiles must be JSON no larger than 32 KiB'], value: null};
    let parsed;
    try { parsed = text ? JSON.parse(text) : JSON.parse(DEFAULT_SPACES_DOCUMENT); }
    catch (error) { return {valid: false, errors: [`Invalid Spaces JSON: ${error.message}`], value: null}; }
    const errors = [];
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object' || parsed.version !== 1 ||
        Object.keys(parsed).some(key => !['version', 'profiles'].includes(key)) || !Array.isArray(parsed.profiles))
        return {valid: false, errors: ['Spaces document must contain version 1 and profiles'], value: null};
    if (parsed.profiles.length < 1 || parsed.profiles.length > 12)
        errors.push('Spaces document must contain 1 to 12 profiles');
    const names = new Set();
    const profiles = [];
    for (const [index, profile] of parsed.profiles.entries()) {
        if (!profile || Array.isArray(profile) || typeof profile !== 'object' ||
            Object.keys(profile).some(key => !['name', 'workspaces', 'groups', 'rules'].includes(key))) {
            errors.push(`Profile ${index + 1} has unsupported fields`); continue;
        }
        const name = typeof profile.name === 'string' ? profile.name.trim() : '';
        if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,31}$/u.test(name)) errors.push(`Profile ${index + 1} has an invalid name`);
        if (names.has(name.toLocaleLowerCase())) errors.push(`Profile name “${name}” is duplicated`);
        names.add(name.toLocaleLowerCase());
        if (!Array.isArray(profile.workspaces) || profile.workspaces.length < 1 || profile.workspaces.length > 16 ||
            profile.workspaces.some(label => typeof label !== 'string' || label.length > 32))
            errors.push(`${name} must define 1 to 16 workspace names`);
        if (!Array.isArray(profile.groups) || profile.groups.length > 16)
            errors.push(`${name} must define no more than 16 application groups`);
        const groupNames = new Set();
        const groups = [];
        for (const group of Array.isArray(profile.groups) ? profile.groups : []) {
            if (!group || Array.isArray(group) || typeof group !== 'object' ||
                Object.keys(group).some(key => !['name', 'apps'].includes(key))) {
                errors.push(`${name} contains a malformed application group`); continue;
            }
            const groupName = typeof group.name === 'string' ? group.name.trim() : '';
            if (!groupName || groupName.length > 40 || groupNames.has(groupName.toLowerCase()))
                errors.push(`${name} contains an invalid or duplicated group name`);
            groupNames.add(groupName.toLowerCase());
            if (!Array.isArray(group.apps) || group.apps.length > 32 || group.apps.some(id => typeof id !== 'string' || !APP_ID.test(id)))
                errors.push(`${name}/${groupName} contains an invalid desktop application ID`);
            groups.push({name: groupName, apps: Array.isArray(group.apps) ? [...new Set(group.apps)] : []});
        }
        if (!Array.isArray(profile.rules) || profile.rules.length > 64)
            errors.push(`${name} must define no more than 64 application placement rules`);
        const rules = [];
        const appIds = new Set();
        for (const rule of Array.isArray(profile.rules) ? profile.rules : []) {
            if (!rule || Array.isArray(rule) || typeof rule !== 'object' ||
                Object.keys(rule).some(key => !['appId', 'workspace'].includes(key))) {
                errors.push(`${name} contains a malformed placement rule`); continue;
            }
            if (typeof rule.appId !== 'string' || !APP_ID.test(rule.appId)) errors.push(`${name} contains an invalid placement app ID`);
            if (!Number.isInteger(rule.workspace) || rule.workspace < 1 || rule.workspace > (profile.workspaces?.length ?? 0))
                errors.push(`${name} placement workspace is outside its workspace list`);
            if (appIds.has(rule.appId)) errors.push(`${name} repeats a placement rule for ${rule.appId}`);
            appIds.add(rule.appId);
            rules.push({appId: rule.appId, workspace: rule.workspace});
        }
        profiles.push({name, workspaces: [...(profile.workspaces ?? [])], groups, rules});
    }
    return {valid: errors.length === 0, errors, value: errors.length ? null : {version: 1, profiles}};
}

export function findSpacesProfile(documentText, name) {
    const result = validateSpacesDocument(documentText);
    if (!result.valid) throw new TypeError(result.errors.join('; '));
    return result.value.profiles.find(profile => profile.name.toLocaleLowerCase() === String(name).toLocaleLowerCase()) ?? null;
}

export function saveSpacesProfile(text, profile) {
    const current = validateSpacesDocument(text);
    if (!current.valid) throw new TypeError(current.errors.join('; '));
    const key = String(profile?.name ?? '').toLocaleLowerCase();
    const profiles = [...current.value.profiles];
    const index = profiles.findIndex(item => item.name.toLocaleLowerCase() === key);
    if (index >= 0) profiles[index] = profile;
    else profiles.push(profile);
    const candidate = JSON.stringify({version: 1, profiles});
    const validated = validateSpacesDocument(candidate);
    if (!validated.valid) throw new TypeError(validated.errors.join('; '));
    return JSON.stringify(validated.value);
}
