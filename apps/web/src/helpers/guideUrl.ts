export const SOURCE_URL = 'https://github.com/chodeus/spotify-to-plex';

/** A page of the guide on GitHub: "integrations/lidarr", or "matching#fine-tune" for a part of one. */
export function guideUrl(page: string) {
    const [path, part] = page.split('#');

    return `${SOURCE_URL}/blob/main/docs/${path}.md${part ? `#${part}` : ''}`;
}
