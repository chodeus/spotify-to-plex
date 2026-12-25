import { PlexTrack } from "./PlexTrack";

export type SearchResponse = {
    id: string;
    artist: string;
    title: string;
    album: string;
    duration_ms?: number;
    queries?: SearchQuery[]
    result: PlexTrack[];
    matched_by?: 'isrc';
    // A Plex or MusicBrainz request failed and nothing was found, so the empty result says nothing about the library
    // In an analysis: a request failed, whatever the others found
    failed?: boolean;
};

export type SearchQuery = {
    approach: string
    artist: string
    title: string
    album: string,
    result?: PlexTrack[]
}