import { TidalTrack } from "./TidalTrack";

export type SearchResponse = {
    id: string;
    artist: string;
    title: string;
    album: string;
    albumId?: string;
    queries?: SearchQuery[]
    result: TidalTrack[];
    // A Tidal request failed and nothing was found, so the empty result does not mean that Tidal lacks the track
    // In an analysis: a request failed, whatever the others found
    failed?: boolean;
};

export type SearchQuery = {
    approach: string
    artist: string
    title: string
    album: string,
    /** The search was for this code, not for words */
    isrc?: string
    result?: TidalTrack[]
}