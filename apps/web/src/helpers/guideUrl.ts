/** A page of the guide on GitHub: "integrations/lidarr", or "matching#fine-tune" for a part of one. */
export function guideUrl(page: string) {
    const [path, part] = page.split('#');

    return `https://github.com/chodeus/spotify-to-plex/blob/main/docs/${path}.md${part ? `#${part}` : ''}`;
}
