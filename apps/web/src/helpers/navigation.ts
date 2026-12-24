const PLAYLISTS = { label: 'Playlists', path: '/' } as const;

export const SECTIONS = [
    PLAYLISTS,
    { label: 'Sources', path: '/sources' },
    { label: 'Sync', path: '/sync' },
    { label: 'Settings', path: '/settings' }
] as const;

/** The top bar section a page belongs to; a page under none of them, such as one playlist's, belongs to Playlists. */
export function sectionOf(pathname: string) {
    return SECTIONS.find(({ path }) => pathname === path || pathname.startsWith(`${path}/`)) ?? PLAYLISTS;
}
