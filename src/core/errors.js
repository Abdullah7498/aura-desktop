function describeError(error) {
    if (error instanceof AggregateError) {
        return {
            name: error.name,
            message: error.message,
            causes: [...error.errors].map(cause => describeError(cause)),
        };
    }
    return {
        name: error?.name ?? 'Error',
        message: error?.message ?? String(error),
        stack: error?.stack,
    };
}

/** Emit stable structured diagnostics suitable for journal capture. */
export function reportAuraError(error, context = {}) {
    const {module = 'core', phase = 'runtime', ...details} = context;
    console.error(JSON.stringify({
        component: 'aura-desktop',
        module,
        phase,
        ...details,
        error: describeError(error),
    }));
}
