import axios from 'axios';
import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { text } from '../sources/text';

// Apple's lookup answers with a list: an album in it carries its id as a number
type Result = { collectionId?: unknown; artistName?: unknown };

/** The artist Apple names for the album itself, asked of its lookup in each storefront in turn; undefined when none has the album or answers. */
export async function getAppleMusicAlbumArtist(albumId: string, storefronts: string[]): Promise<string | undefined> {
    for (const storefront of storefronts) {
        try {
            const { data } = await axios.get<{ results?: unknown } | null>(`https://itunes.apple.com/lookup?id=${albumId}&country=${storefront}`, { timeout: 10_000 });
            const results: Result[] = Array.isArray(data?.results) ? data.results : [];
            const artist = text(results.find(result => String(result.collectionId) === albumId)?.artistName);
            if (artist)
                return artist;
        } catch (error: unknown) {
            console.log(`Apple did not say whose album ${albumId} is in its "${storefront}" storefront: ${describeHttpError(error)}`);
        }
    }

    return undefined;
}
