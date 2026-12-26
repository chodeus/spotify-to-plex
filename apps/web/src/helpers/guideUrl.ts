const REPOSITORY = 'https://github.com/chodeus/playlists-to-plex';
const COMMIT = process.env.NEXT_PUBLIC_SOURCE_COMMIT;

/** The code this app was built from, or the repository when the build was not given its commit. */
export const SOURCE_URL = COMMIT ? `${REPOSITORY}/tree/${COMMIT}` : REPOSITORY;

/** A page of the guide on GitHub: "integrations/lidarr", or "matching#fine-tune" for a part of one. */
export function guideUrl(page: string) {
    const [path, part] = page.split('#');

    return `${REPOSITORY}/blob/main/docs/${path}.md${part ? `#${part}` : ''}`;
}
