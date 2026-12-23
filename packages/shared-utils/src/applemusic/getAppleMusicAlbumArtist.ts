import axios from 'axios';
import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { text } from '../sources/text';

// Apple's lookup answers with a list: an album in it carries its id as a number
type Result = { collectionId?: unknown; artistName?: unknown };

/** The artist Apple names for the album itself, asked of its lookup in each storefront in turn. `answered` is false when none names it and one did not answer: that one may have the album. */
export async function getAppleMusicAlbumArtist(albumId: string, storefronts: string[]): Promise<{ artist?: string; answered: boolean }> {
    let answered = true;

    for (const storefront of storefronts) {
        try {
            const { data } = await axios.get<{ results?: unknown } | null>(`https://itunes.apple.com/lookup?id=${albumId}&country=${storefront}`, { timeout: 10_000 });
            if (!Array.isArray(data?.results))
                throw new TypeError('its answer has no list of results');

            const results: Result[] = data.results;
            const artist = text(results.find(result => String(result.collectionId) === albumId)?.artistName);
            if (artist)
                return { artist, answered: true };
        } catch (error: unknown) {
            answered = false;
            console.log(`Apple did not say whose album ${albumId} is in its "${storefront}" storefront: ${describeHttpError(error)}`);
        }
    }

    return { answered };
}
