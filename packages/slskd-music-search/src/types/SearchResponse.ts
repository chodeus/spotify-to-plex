import { SearchQuery } from './SearchQuery';
import type { SlskdTrack } from "./SlskdTrack";


export type SearchResponse = {
    id: string;
    artist: string;
    title: string;
    album: string;
    albumId?: string;
    queries?: SearchQuery[];
    result: SlskdTrack[];
    // A search failed and nothing was found, so the empty result does not mean that nobody shares the track
    // In an analysis: a request failed, whatever the others found
    failed?: boolean;
};
