/** "Song" with the version "Radio Edit" is "Song (Radio Edit)", unless the title says it already. */
export function titleWithVersion(title: string, version = '') {
    const name = version.trim().replace(/^\((.*)\)$/, '$1');
    // A plain search would find the version "Live" in the title "Live Forever"
    const stated = ['(', '[', '- '].some(mark => title.toLowerCase().includes(mark + name.toLowerCase()));

    return !name || stated ? title : `${title} (${name})`;
}
