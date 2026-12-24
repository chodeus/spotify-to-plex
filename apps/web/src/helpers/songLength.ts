/** A song's length as minutes and seconds: "4:55". */
export function songLength(ms: number) {
    const seconds = Math.floor(ms / 1000);

    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
