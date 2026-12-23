/** A value from a source's data as text, without the space around it; empty for anything but a string. */
export function text(value: unknown) {
    return typeof value === 'string' ? value.trim() : '';
}
