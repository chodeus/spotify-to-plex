import { search as musicSearch } from "@spotify-to-plex/music-search/functions/search";
import { failedMark } from "@spotify-to-plex/music-search/utils/failedMark";
import { filterOutWords } from "@spotify-to-plex/music-search/utils/filterOutWords";
import { Track } from "@spotify-to-plex/music-search/types/Track";
import { TidalMusicSearchApproach } from "../types/TidalMusicSearchApproach";
import { TidalMusicSearchTrack } from "../types/TidalMusicSearchTrack";
import { SearchQuery } from "../types/SearchResponse";
import { TidalTrack } from "../types/TidalTrack";
import { plainIsrc } from "../utils/plainIsrc";
import { sameRecording } from "../utils/sameRecording";
import { searchByIsrc } from "../utils/searchByIsrc";
import { searchForTrack } from "../utils/searchForTrack";
import searchResultToTracks from "../utils/searchResultToTracks";
import { addToCache, getFromCache, getConfig } from "../session/state";

export async function newTrackSearch(approaches: TidalMusicSearchApproach[], searchTrack: TidalMusicSearchTrack, analyze: boolean = false) {
    const { id, artists, title, album = '', duration_ms } = searchTrack;

    // Build artist variations (including combined artists)
    const artistVariations = [...artists];
    if (artists.length > 1) {
        artistVariations.push(artists.join(", "));
    }

    const allQueries: SearchQuery[] = [];
    let finalResult: TidalTrack[] = [];
    // A query Tidal did not answer might have found the track, so an empty result then says nothing
    let problem: unknown;

    const attempt = async (search: () => Promise<Found>) => {
        try {
            const { queries, result } = await search();
            allQueries.push(...queries);
            if (result.length > 0)
                finalResult = result;
        } catch (error) {
            problem = error;
        }
    };

    await attempt(async () => performIsrcSearch(searchTrack, analyze));

    for (const approach of approaches) {
        // For each approach, try all artist variations
        for (const artist of artistVariations) {
            // An analysis makes every search
            if (!artist || (finalResult.length > 0 && !analyze))
                continue;

            await attempt(async () => performApproachSearch(approach, { id, artist, title, album, artists, originalTitle: title, duration_ms }, analyze));
        }
    }

    const mark = failedMark(!!problem, finalResult, analyze);
    if (mark.failed)
        console.log(`Tidal did not answer every search for "${title}": ${problem instanceof Error ? problem.message : 'unknown error'}`);

    return {
        id,
        artist: artists[0] || '',
        title,
        album,
        queries: allQueries,
        result: finalResult,
        ...mark
    };
}

type Found = { queries: SearchQuery[]; result: TidalTrack[] };
type SearchParams = { id: string; artist: string; title: string; album: string; artists: string[]; originalTitle: string; duration_ms?: number };

/** The song by its ISRC. The match filters only score it for an analysis: the code already names the recording. */
async function performIsrcSearch(searchTrack: TidalMusicSearchTrack, analyze: boolean): Promise<Found> {
    const { id, artists, title, album = '', duration_ms } = searchTrack;
    const isrc = plainIsrc(searchTrack.isrc);
    if (!isrc)
        return { queries: [], result: [] };

    const copies = await searchByIsrc(searchTrack);
    const recordings = sameRecording(searchTrack, copies);
    if (!analyze)
        return { queries: [], result: recordings };

    const result = copies.map(copy => {
        // One at a time: an analysis returns ten rows at most
        const [scored] = musicSearch({ id, artist: artists[0] || '', title, album, artists, duration_ms }, searchResultToTracks([copy]), true);

        return { ...copy, matching: scored?.matching && { ...scored.matching, isMatchingApproach: recordings.includes(copy) } };
    });

    return { queries: [{ approach: 'ISRC', isrc, artist: '', title: '', album: '', result }], result: result.filter(({ matching }) => matching?.isMatchingApproach) };
}

async function performApproachSearch(approach: TidalMusicSearchApproach, searchParams: SearchParams, analyze: boolean): Promise<Found> {
    const { id, artist, title, album, artists, originalTitle, duration_ms } = searchParams;
    const config = getConfig();

    if (!config)
        throw new Error("Configuration not set. Call setConfig first.");

    const queries: SearchQuery[] = [];
    let searchResult: TidalTrack[] = [];

    const { id: approachId, trim, filtered, ignoreQuotes } = approach;
    // ignoreQuotes is the older name of removeQuotes, which wins
    const { removeQuotes = ignoreQuotes } = approach;

    // Apply text processing
    const searchArtist = filterOutWords(artist.toLowerCase(), config.musicSearchConfig!.textProcessing, filtered, trim, removeQuotes);
    const searchAlbum = filterOutWords(album.toLowerCase(), config.musicSearchConfig!.textProcessing, filtered, trim, removeQuotes);
    const searchTrack = filterOutWords(title.toLowerCase(), config.musicSearchConfig!.textProcessing, filtered, trim, removeQuotes);

    // Perform search function
    const performSearch = async (approach: string, artist: string, title: string, album: string) => {
        // By song too: the match filters compare the length and full title of the wanted one
        const cacheId = `${id}-${artist}-${title}-${album}`;
        const foundCache = getFromCache(cacheId);
        if (foundCache)
            return foundCache;

        const searchResults = await searchForTrack(artist, title);
        const musicSearchResult = musicSearch({ id, artist, title, album, artists, originalTitle, duration_ms }, searchResultToTracks(searchResults), analyze);

        const tidalTracks = musicSearchResult
            .map((item: Track) => {
                const searchResult = searchResults.find(track => track.id == item.id);
                if (!searchResult)
                    return null;

                return {
                    ...searchResult,
                    matching: item.matching
                };
            })
            .filter((item) => !!item)
            .map((item) => ({ ...item, matching: item.matching }));

        addToCache(cacheId, tidalTracks);

        const query: SearchQuery = { approach, artist, title, album };
        if (analyze)
            query.result = tidalTracks;

        queries.push(query);

        return tidalTracks;
    };

    // Find and cache result
    searchResult = await performSearch(approachId, searchArtist, searchTrack, searchAlbum);

    // Rewrite "&" to "and"
    if (searchResult.length == 0 && (searchArtist.indexOf("&") > -1 || searchTrack.indexOf("&") > -1)) {
        const altSearchArtist = searchArtist.split('&').join('and');
        const altSearchTrack = searchTrack.split('&').join('and');
        searchResult = await performSearch(approachId, altSearchArtist, altSearchTrack, searchAlbum);
    }

    return { queries, result: searchResult };
}
