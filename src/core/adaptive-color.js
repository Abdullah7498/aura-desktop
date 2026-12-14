/** Deterministic accent estimate from a small, already-scaled RGB sample. */
export function extractAccentFromPixels(pixels, width, height, rowstride, channels) {
    if (!pixels || !Number.isInteger(width) || !Number.isInteger(height) || channels < 3)
        return null;
    let red = 0;
    let green = 0;
    let blue = 0;
    let total = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const index = y * rowstride + x * channels;
            const r = pixels[index];
            const g = pixels[index + 1];
            const b = pixels[index + 2];
            if (channels > 3 && pixels[index + 3] < 200)
                continue;
            const maximum = Math.max(r, g, b);
            const minimum = Math.min(r, g, b);
            if (maximum < 32 || maximum > 248)
                continue;
            const saturation = (maximum - minimum) / Math.max(1, maximum);
            const weight = Math.max(0.08, saturation) * (1 - Math.abs(maximum - 150) / 300);
            red += r * weight;
            green += g * weight;
            blue += b * weight;
            total += weight;
        }
    }
    if (total === 0)
        return null;
    const hex = value => Math.round(value / total).toString(16).padStart(2, '0');
    return `#${hex(red)}${hex(green)}${hex(blue)}`;
}
