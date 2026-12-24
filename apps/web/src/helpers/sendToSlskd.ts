import type { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import type { SearchResponse } from '@spotify-to-plex/slskd-music-search/types/SearchResponse';
import axios from 'axios';
import { getErrorMessage } from './errors/getErrorMessage';

/** What came of sending a song to SLSKD. */
export type SlskdOutcome = { readonly sent: boolean; readonly title: string; readonly text: string; readonly details?: readonly string[] };

// How many users are offered to SLSKD: when one cannot send, it asks the next
const SOURCES = 10;

const counted = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;

function searchesTried(queries: { approach: string }[] = []) {
    const names = [...new Set(queries.map(({ approach }) => approach))].join(', ');

    return `${counted(queries.length, 'search', 'searches')} tried${names && ` (${names})`}.`;
}

/** Searches SLSKD for the song and queues the best file. undefined: stopped while it searched. */
export async function sendToSlskd(track: Track, signal: AbortSignal): Promise<SlskdOutcome | undefined> {
    const { id, artists, title, album, duration_ms } = track;

    try {
        const { data: [answer] } = await axios.post<SearchResponse[]>('/api/slskd/search', { items: [{ id, artists, title, album, duration_ms }] }, { signal });
        const files = answer?.result ?? [];
        if (files.length === 0 && answer?.failed)
            return { sent: false, title: 'Not sent to SLSKD', text: 'SLSKD did not answer every search. Try again in a moment.' };

        if (files.length === 0)
            return { sent: false, title: 'No match found on SLSKD', text: searchesTried(answer?.queries) };

        // Not stopped any more: SLSKD may already have the files when the request ends
        const { data } = await axios.post<{ file: { filename: string; username: string } }>('/api/slskd/queue', {
            files: files.slice(0, SOURCES).map(({ username, filename, size, bitRate, bitDepth, extension }) => ({ username, filename, size, bitRate, bitDepth, extension })),
            track: { title, artist: artists[0] || 'Unknown Artist', album }
        });
        const { filename, username } = data.file;

        return {
            sent: true,
            title: 'Sent to SLSKD',
            // A shared file is named with its whole path
            text: `${filename.split(/[/\\]/).at(-1)}, from user ${username}`,
            details: [`File: ${filename}`, `${counted(files.length, 'file', 'files')} matched. ${searchesTried(answer?.queries)}`]
        };
    } catch (error) {
        return axios.isCancel(error) ? undefined : { sent: false, title: 'Not sent to SLSKD', text: getErrorMessage(error) };
    }
}
