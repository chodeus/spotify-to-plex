import { search as musicSearch } from "@spotify-to-plex/music-search/functions/search";
import { failedMark } from "@spotify-to-plex/music-search/utils/failedMark";
import { filterOutWords } from "@spotify-to-plex/music-search/utils/filterOutWords";
import type { Track } from "@spotify-to-plex/music-search/types/Track";
import type { SlskdMusicSearchApproach } from "../types/SlskdMusicSearchApproach";
import type { SlskdMusicSearchTrack } from "../types/SlskdMusicSearchTrack";
import type { SearchQuery } from '../types/SearchQuery';
import type { SlskdTrack } from "../types/SlskdTrack";
import { searchForTrack } from "../utils/searchForTrack";
import { slskdResultToTracks } from "../utils/slskdResultToTracks";
import { peerScore } from "../utils/peerScore";
import { getConfig } from "../session/state";

////////////////////////////////////////////
// Constants
////////////////////////////////////////////

const FORMAT_PRIORITY: Record<string, number> = {
    'flac': 1,
    'wav': 2,
    'alac': 3,
    'aiff': 4,
    'ape': 5,
    'wv': 6,
    'mp3': 10,
    'aac': 11,
    'm4a': 12,
    'ogg': 13,
    'opus': 14,
    'wma': 15,
};


////////////////////////////////////////////
// Functions
////////////////////////////////////////////
export async function newTrackSearch(approaches: SlskdMusicSearchApproach[], searchTrack: SlskdMusicSearchTrack, analyze: boolean = false) {
    const { id, artists, title, album = '', duration_ms } = searchTrack;

    const executedQueries = new Set<string>();

    const artistVariations = [...artists];
    if (artists.length > 1)
        artistVariations.push(artists.join(", "));

    const allQueries: SearchQuery[] = [];
    let finalResult: SlskdTrack[] = [];
    // A search slskd did not run might have found the track, so an empty result then says nothing
    let errored = false;

    for (const approach of approaches) {
        if (finalResult.length > 0 && !analyze)
            break;

        for (const artist of artistVariations) {
            if (!artist)
                continue;

            const searchResult = await tryApproachWithArtist(
                approach,
                { id, artist, title, album, artists, originalTitle: title, duration_ms },
                analyze,
                executedQueries
            );

            if (!searchResult)
                errored = true;

            if (!searchResult || searchResult.skipped)
                continue;

            allQueries.push(...searchResult.queries);

            if (searchResult.result.length === 0)
                continue;

            finalResult = searchResult.result;

            if (!analyze)
                break;
        }
    }

    return {
        id,
        artist: artists[0] || '',
        title,
        album: album || '',
        queries: allQueries,
        result: finalResult,
        ...failedMark(errored, finalResult, analyze)
    };
}


const plainExtension = (extension: string) => extension.toLowerCase().replace(/^\./, '');

// The order of the user's list; without a list, lossless first
function getFormatPriority(extension: string, allowed: string[]) {
    const ext = plainExtension(extension);

    return allowed.length > 0 ? allowed.indexOf(ext) : FORMAT_PRIORITY[ext] ?? 100;
}

// Copies of one recording: same parsed names and a length within a few seconds
function recordingKey(track: SlskdTrack) {
    return `${track.metadata?.artist}|${track.metadata?.title}|${Math.round((track.length ?? 0) / 3)}`.toLowerCase();
}

// Format first, then the match order; among copies of one recording, the peer most likely to deliver
function sortByFormatPreference<T extends SlskdTrack>(tracks: T[], allowed: string[]) {
    const matchOrder = new Map<string, number>();

    for (const track of tracks) {
        const key = recordingKey(track);
        if (!matchOrder.has(key))
            matchOrder.set(key, matchOrder.size);
    }

    const rank = (track: T) => matchOrder.get(recordingKey(track)) ?? 0;

    return [...tracks].sort((a, b) => {
        return getFormatPriority(a.extension, allowed) - getFormatPriority(b.extension, allowed) || rank(a) - rank(b) || peerScore(b) - peerScore(a);
    });
}

function filterByAllowedExtensions<T extends { extension: string }>(tracks: T[], allowed: string[]) {
    return allowed.length > 0 ? tracks.filter(track => allowed.includes(plainExtension(track.extension))) : tracks;
}

async function tryApproachWithArtist(approach: SlskdMusicSearchApproach, searchParams: SearchParams, analyze: boolean, executedQueries: Set<string>) {
    try {
        return await performApproachSearch(approach, searchParams, analyze, executedQueries);
    } catch (e) {
        console.error(`[newTrackSearch] Error in approach ${approach.id}:`, e instanceof Error ? e.message : e);

        return null;
    }
}

async function performApproachSearch(approach: SlskdMusicSearchApproach, searchParams: SearchParams, analyze: boolean, executedQueries: Set<string>) {
    const { id, artist, title, album, artists, originalTitle, duration_ms } = searchParams;
    const config = getConfig();

    if (!config)
        throw new Error("Configuration not set. Call setMusicSearchConfig first.");

    if (!config.textProcessing)
        throw new Error("textProcessing not set in config");

    const queries: SearchQuery[] = [];
    let searchResult: SlskdTrack[] = [];

    const { id: approachId, trim, filtered, ignoreQuotes } = approach;
    // ignoreQuotes is the older name of removeQuotes, which wins
    const { removeQuotes = ignoreQuotes } = approach;

    const searchArtist = filterOutWords(artist.toLowerCase(), config.textProcessing, filtered, trim, removeQuotes);
    const searchAlbum = filterOutWords(album.toLowerCase(), config.textProcessing, filtered, trim, removeQuotes);
    const searchTrack = filterOutWords(title.toLowerCase(), config.textProcessing, filtered, trim, removeQuotes);

    // Query signature only uses artist + title since album is not part of the SLSKD search
    const querySignature = `${searchArtist}|${searchTrack}`.toLowerCase();

    if (executedQueries.has(querySignature)) {
        console.log(`[performSearch] Skipping duplicate query for approach ${approachId}: "${searchArtist} ${searchTrack}"`);

        return { queries: [], result: [], skipped: true };
    }

    executedQueries.add(querySignature);

    const performSearch = async (approach: string, artist: string, title: string, album: string) => {
        const searchResults = await searchForTrack(artist, title, album);
        const convertedTracks = slskdResultToTracks(searchResults);
        const musicSearchResult = musicSearch({ id, artist, title, album, artists, originalTitle, duration_ms }, convertedTracks, analyze);

        console.log(`[performSearch] approach=${approach}, analyze=${analyze}:`, {
            searchResultsCount: searchResults.length,
            convertedTracksCount: convertedTracks.length,
            musicSearchResultCount: musicSearchResult.length,
            searchResultExtensions: searchResults.slice(0, 5).map(r => r.extension),
            musicSearchIds: musicSearchResult.slice(0, 3).map(r => r.id?.slice(-50))
        });

        const slskdTracks = musicSearchResult
            .map((item: Track) => {
                const searchResult = searchResults.find(track => track.filename === item.id);
                if (!searchResult)
                    return null;

                return { ...searchResult, matching: item.matching };
            })
            .filter((item) => !!item);

        const allowed = (config.allowedExtensions ?? []).map(extension => plainExtension(extension));
        const filteredTracks = sortByFormatPreference(filterByAllowedExtensions(slskdTracks, allowed), allowed);

        console.log(`[performSearch] Post-filtering:`, {
            slskdTracksCount: slskdTracks.length,
            filteredTracksCount: filteredTracks.length,
            allowedExtensions: config.allowedExtensions
        });

        const query: SearchQuery = { approach, artist, title, album };
        if (analyze)
            query.result = filteredTracks;

        queries.push(query);

        return filteredTracks;
    };

    searchResult = await performSearch(approachId, searchArtist, searchTrack, searchAlbum);

    if (searchResult.length == 0 && (searchArtist.indexOf("&") > -1 || searchTrack.indexOf("&") > -1)) {
        const altSearchArtist = searchArtist.split('&').join('and');
        const altSearchTrack = searchTrack.split('&').join('and');
        searchResult = await performSearch(approachId, altSearchArtist, altSearchTrack, searchAlbum);
    }

    return { queries, result: searchResult, skipped: false };
}


////////////////////////////////////////////
// Types
////////////////////////////////////////////
type SearchParams = { id: string; artist: string; title: string; album: string; artists: string[]; originalTitle: string; duration_ms?: number };