import { Track } from "../types/Track";
import { compareTitles } from '@spotify-to-plex/shared-utils/music/compareTitles';
import { namesGuests, removeFeaturing, withoutGuests } from '@spotify-to-plex/shared-utils/music/removeFeaturing';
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
        const passes = (item: Track) => matchFilters.some(({ filter }) => filter(item));

        return results
            .map(item => {
                // The scores its rule saw: a song that passes without its guests has the same title
                const scored = passes(item) ? item : ignoringGuests(find, item);
                if (!scored.matching)
                    return null;

                return {
                    ...scored,
                    matching: {
                        ...scored.matching,
                        isMatchingApproach: passes(scored) && !isAnotherSong(item)
                    }
                }
            })
            .filter((item) => !!item)
            .slice(0, 10);
    }

    // title:contains reads "Paper Lanterns" in "Other Paper Lanterns", which would otherwise pass another song
    const candidates = results.filter(item => !isAnotherSong(item));
    const asWritten = searchByRules(find, candidates);
    if (asWritten.wanted)
        return asWritten.tracks.map(withoutScores);

    const guestless = searchByRules(find, candidates.map(item => ignoringGuests(find, item)));
    const { tracks } = guestless.wanted || asWritten.tracks.length == 0 ? guestless : asWritten;

    return tracks.map(withoutScores);
}

const withoutScores = ({ id, title, artist, album, duration_ms }: Track): Track => ({ id, title, artist, album, duration_ms });

/** The first rule's tracks, unless a later rule finds the wanted edit. */
function searchByRules(find: Track, candidates: Track[]) {
    // "Song" passes title:match while "Song (Radio Edit)" only passes a later title:contains,
    // so the first filter with a match is kept only until one finds the wanted edit
    let fallback: Track[] = [];

    for (const { filter } of getRuntimeFilters()) {
        const result = candidates.filter(filter)
        if (result.length == 0)
            continue;

        const wanted = result.filter(item => isWantedEdit(find, item));
        const others = result.filter(item => !wanted.includes(item));
        // No edit is the wanted one without a length, but a version still tells a live take apart
        if (!find.duration_ms)
            others.sort((a, b) => Number(b.matching?.version?.match ?? false) - Number(a.matching?.version?.match ?? false));

        if (wanted.length > 0)
            return { wanted: true, tracks: [...wanted, ...others] };

        if (fallback.length == 0)
            fallback = others;
    }

    return { wanted: false, tracks: fallback };
}

/** The track with its title compared without the guests, when only one of the two songs names any there. */
function ignoringGuests(find: Track, item: Track): Track {
    // The original titles: a trimmed one has lost the guests it named, and Tidal keeps them apart
    const oneNamesGuests = namesGuests(item.originalTitle ?? item.title) !== namesGuests(find.originalTitle ?? find.title);
    if (!item.matching || !oneNamesGuests || !compareTitles(withoutGuests(item.title), withoutGuests(find.title)).match)
        return item;

    return { ...item, matching: { ...item.matching, title: { ...item.matching.title, match: true } } };
}
