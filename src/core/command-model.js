const MAX_DOCUMENT_BYTES = 16384;

export function evaluateExpression(input) {
    if (typeof input !== 'string' || input.length > 128)
        throw new TypeError('Expression must be text no longer than 128 characters');
    const source = input;
    let offset = 0;
    const skipWhitespace = () => { while (/\s/.test(source[offset] ?? '')) offset++; };
    const consume = token => {
        skipWhitespace();
        if (source.startsWith(token, offset)) { offset += token.length; return true; }
        return false;
    };
    const number = () => {
        skipWhitespace();
        const match = source.slice(offset).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
        if (!match) throw new SyntaxError(`Expected a number at position ${offset + 1}`);
        offset += match[0].length;
        const value = Number(match[0]);
        if (!Number.isFinite(value)) throw new RangeError('Expression result is not finite');
        return value;
    };
    const primary = depth => {
        if (depth > 32) throw new RangeError('Expression is nested too deeply');
        if (consume('+')) return unary(depth + 1);
        if (consume('-')) return -unary(depth + 1);
        if (consume('(')) {
            const value = sum(depth + 1);
            if (!consume(')')) throw new SyntaxError('Missing closing parenthesis');
            return value;
        }
        return number();
    };
    const power = depth => {
        const left = primary(depth);
        if (consume('^') || consume('**')) {
            const right = unary(depth + 1);
            return finite(left ** right);
        }
        return left;
    };
    const unary = depth => power(depth + 1);
    const product = depth => {
        let value = unary(depth + 1);
        while (true) {
            if (consume('*')) value *= unary(depth + 1);
            else if (consume('/')) {
                const divisor = unary(depth + 1);
                if (divisor === 0) throw new RangeError('Cannot divide by zero');
                value /= divisor;
            } else if (consume('%')) {
                const divisor = unary(depth + 1);
                if (divisor === 0) throw new RangeError('Cannot divide by zero');
                value %= divisor;
            } else break;
            value = finite(value);
        }
        return value;
    };
    const sum = depth => {
        let value = product(depth + 1);
        while (true) {
            if (consume('+')) value += product(depth + 1);
            else if (consume('-')) value -= product(depth + 1);
            else break;
            value = finite(value);
        }
        return value;
    };
    const finite = value => {
        if (!Number.isFinite(value) || Math.abs(value) > 1e15)
            throw new RangeError('Expression result is outside the supported range');
        return value;
    };
    if (!source.trim() || !/^[\d.+\-*/%^()eE\s]+$/.test(source))
        throw new SyntaxError('Expression contains an unsupported character');
    const result = finite(sum(0));
    skipWhitespace();
    if (offset !== source.length)
        throw new SyntaxError(`Unexpected input at position ${offset + 1}`);
    return Number(result.toPrecision(12));
}

export function validateCommandDocument(text) {
    if (typeof text !== 'string' || text.length > MAX_DOCUMENT_BYTES)
        return {valid: false, errors: ['Command document must be JSON no larger than 16 KiB'], value: null};
    let parsed;
    try { parsed = text ? JSON.parse(text) : {version: 1, commands: [], projects: []}; }
    catch (error) { return {valid: false, errors: [`Invalid command JSON: ${error.message}`], value: null}; }
    const errors = [];
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object' || parsed.version !== 1 ||
        Object.keys(parsed).some(key => !['version', 'commands', 'projects'].includes(key)) ||
        !Array.isArray(parsed.commands) || !Array.isArray(parsed.projects))
        return {valid: false, errors: ['Document must contain version 1, commands and projects arrays'], value: null};
    if (parsed.commands.length > 24 || parsed.projects.length > 24)
        errors.push('At most 24 user commands and 24 project shortcuts are supported');
    const names = new Set();
    const commands = [];
    for (const [index, item] of parsed.commands.entries()) {
        if (!item || Array.isArray(item) || typeof item !== 'object' ||
            Object.keys(item).some(key => !['name', 'desktopId', 'authorized'].includes(key))) {
            errors.push(`Command ${index + 1} has unsupported fields`); continue;
        }
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        const desktopId = typeof item.desktopId === 'string' ? item.desktopId.trim() : '';
        if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,47}$/u.test(name)) errors.push(`Command ${index + 1} has an invalid name`);
        if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}\.desktop$/.test(desktopId)) errors.push(`Command ${index + 1} must refer to an installed .desktop application`);
        if (item.authorized !== true) errors.push(`Command ${index + 1} requires explicit authorization`);
        const key = name.toLocaleLowerCase();
        if (names.has(key)) errors.push(`Command or project name “${name}” is duplicated`);
        names.add(key);
        commands.push({name, desktopId, authorized: item.authorized === true});
    }
    const projects = [];
    for (const [index, item] of parsed.projects.entries()) {
        if (!item || Array.isArray(item) || typeof item !== 'object' ||
            Object.keys(item).some(key => !['name', 'path'].includes(key))) {
            errors.push(`Project shortcut ${index + 1} has unsupported fields`); continue;
        }
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        const path = typeof item.path === 'string' ? item.path.trim() : '';
        if (!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,47}$/u.test(name)) errors.push(`Project shortcut ${index + 1} has an invalid name`);
        if (!path.startsWith('/') || path.includes('\0') || path.length > 4096) errors.push(`Project shortcut ${index + 1} must contain an absolute local path`);
        const key = name.toLocaleLowerCase();
        if (names.has(key)) errors.push(`Command or project name “${name}” is duplicated`);
        names.add(key);
        projects.push({name, path});
    }
    return {valid: errors.length === 0, errors,
        value: errors.length ? null : {version: 1, commands, projects}};
}
