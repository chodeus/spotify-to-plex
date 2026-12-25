/** Milliseconds of an ISO 8601 length such as PT2M58S; nothing when there is none. */
export function durationToMs(duration = '') {
    const [, hours = 0, minutes = 0, seconds = 0] = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(duration) ?? [];

    return Math.round(((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000) || undefined;
}
