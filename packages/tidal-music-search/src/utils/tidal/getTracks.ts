import { TidalResource } from "../../types/TidalDocument";
import { TidalTrack } from "../../types/TidalTrack";
import { durationToMs } from "../durationToMs";
import { titleWithVersion } from "../titleWithVersion";
import { tidalGet } from "./tidalGet";

/** The songs with these ids (20 at most), or the copies of the recording with this ISRC. */
export async function getTracks(filter: { 'filter[id]': string[] } | { 'filter[isrc]': string }): Promise<TidalTrack[]> {
    const { data = [], included = [] } = await tidalGet('/tracks', { include: ['artists', 'albums'], ...filter });

    const linked = (track: TidalResource, kind: 'albums' | 'artists') => (track.relationships?.[kind]?.data ?? [])
        .flatMap(({ id }) => included.find(item => item.type === kind && item.id === id) ?? []);

    return data.flatMap(track => {
        const { id, attributes } = track;
        const artists = linked(track, 'artists').map(artist => ({ name: artist.attributes?.name || '', link: sharingLink(artist) }));
        const [album] = linked(track, 'albums');
        if (!attributes?.title || !artists[0] || !album)
            return [];

        return {
            id,
            title: titleWithVersion(attributes.title, attributes.version),
            plainTitle: attributes.title,
            link: sharingLink(track),
            duration_ms: durationToMs(attributes.duration),
            isrc: attributes.isrc,
            artists,
            artist: { title: artists[0].name },
            album: { id: album.id, title: album.attributes?.title || '', link: sharingLink(album) }
        };
    });
}

function sharingLink({ attributes }: TidalResource) {
    return attributes?.externalLinks?.find(({ meta }) => meta.type === 'TIDAL_SHARING')?.href ?? '';
}
