import { Track } from "../types/Track";
import { compareTitles } from '@spotify-to-plex/shared-utils/music/compareTitles';
import { removeFeaturing } from '@spotify-to-plex/shared-utils/music/removeFeaturing';
import { durationSimilarity } from '@spotify-to-plex/shared-utils/music/durationSimilarity';
import { compareVersions } from "../utils/compareVersions";
import { isWantedEdit } from "../utils/isWantedEdit";
import { namesAnotherSong } from "../utils/namesAnotherSong";
import { getRuntimeFilters } from "./getRuntimeFilters";
import { getState } from "./state/getState";

export function search(find: Track, options: Track[], analyze: boolean = false) {
    const matchFilters = getRuntimeFilters();
    if (matchFilters.length == 0)
        throw new Error("No match filters found");

    const noiseWords = getState().musicSearchConfig?.textProcessing?.filterOutWords ?? [];
    const isAnotherSong = (item: Track) => namesAnotherSong(find, item, noiseWords);

    const results: Track[] = options
        .map(item => {
            const hasBothDurations = !!(find.duration_ms && item.duration_ms);
            const similarity = durationSimilarity(find.duration_ms, item.duration_ms);

            const matching = {
                album: compareTitles(item.album, find.album, true),
                title: compareTitles(item.title, find.title, true),
                artistInTitle: compareTitles(item.title, find.artist),
                artistWithTitle: compareTitles(item.title, `${find.artist} ${find.title}`, true),
                artist: compareTitles(item.artist, find.artist, true),
                alternativeArtist: compareTitles(removeFeaturing(item.artist), find.artist, true),
                version: compareVersions(item.originalTitle ?? item.title, find.originalTitle ?? find.title, find.artists ?? [find.artist]),
                duration: { similarity, available: hasBothDurations, wantedKnown: !!find.duration_ms },
            };

            return {
                ...item,
                matching
            }
        })
        .sort((a, b) => {
            const aMatches = a.matching
                ? a.matching.artist.similarity + a.matching.title.similarity + a.matching.album.similarity + (a.matching.duration?.similarity ?? 0) * 0.5
                : 0;
            const bMatches = b.matching
                ? b.matching.artist.similarity + b.matching.title.similarity + b.matching.album.similarity + (b.matching.duration?.similarity ?? 0) * 0.5
                : 0;

            return bMatches - aMatches;
        })

    if (analyze) {
        return results
            .map(item => {

                const isMatchingApproach = matchFilters.some(filter => filter.filter(item)) && !isAnotherSong(item);
                if (!item.matching)
                    return null;

                return {
                    ...item,
                    matching: {
                        ...item.matching,
                        isMatchingApproach
                    }
                }
            })
            .filter((item) => !!item)
            .slice(0, 10);
    }

    // "Song" passes title:match while "Song (Radio Edit)" only passes a later title:contains,
    // so the first filter with a match is kept only until one finds the wanted edit
    let fallback: Track[] = [];
    // title:contains reads "Paper Lanterns" in "Other Paper Lanterns", which would otherwise pass another song
    const candidates = results.filter(item => !isAnotherSong(item));

    for (let i = 0; i < matchFilters.length; i++) {
        const matchFilter = matchFilters[i];
        if (!matchFilter)
            continue;

        const { reason, filter } = matchFilter;
        const result = candidates.filter(filter)
        if (result.length == 0)
            continue;

        const wanted = result.filter(item => isWantedEdit(find, item));
        const others = result.filter(item => !wanted.includes(item));
        // No edit is the wanted one without a length, but a version still tells a live take apart
        if (!find.duration_ms)
            others.sort((a, b) => Number(b.matching?.version?.match ?? false) - Number(a.matching?.version?.match ?? false));

        const tracks: Track[] = [...wanted, ...others].map(item => ({
            id: item.id,
            title: item.title,
            artist: item.artist,
            album: item.album,
            duration_ms: item.duration_ms,
            matching: analyze ? item.matching : undefined,
            reason: analyze ? reason : undefined
        }))

        if (wanted.length > 0)
            return tracks;

        if (fallback.length == 0)
            fallback = tracks;
    }

    return fallback
}