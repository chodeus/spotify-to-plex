import { songLength } from "@/helpers/songLength";
import type { GetSpotifyTrackByIdResponse } from "@/pages/api/spotify/tracks/[id]";
import type { SearchQuery, SearchResponse } from "@spotify-to-plex/plex-music-search/types/SearchResponse";
import { Alert, Box, Typography } from "@mui/material";
import { Fragment } from "react";
import MatchResultCard from "./MatchResultCard";

/** What was searched for, as "title Africa, artist TOTO"; a part that text processing left empty is not in it. */
function words(parts: Record<string, string | undefined>) {
    return Object.entries(parts)
        .flatMap(([name, text]) => text ? `${name} ${text}` : [])
        .join(', ');
}

function isRefused(file: string | undefined, allowed: string[] = []) {
    const type = file?.split('.').pop()
        ?.toLowerCase();

    return allowed.length > 0 && !allowed.some(extension => extension.toLowerCase().replace(/^\./, '') === type);
}

type Props = {
    readonly track: GetSpotifyTrackByIdResponse
    /** Where it was searched */
    readonly place: string
    /** Only Tidal has a search by ISRC, the code of one recording */
    readonly response: Omit<SearchResponse, 'queries'> & { queries?: (SearchQuery & { isrc?: string })[]; allowedExtensions?: string[] }
}

/** Every search made for a song, with what each one found. */
export default function TrackAnalyzer({ track, place, response }: Props) {
    const { title, artists, album, duration_ms } = track;
    const { queries = [], failed, allowedExtensions } = response;

    return (
        <>
            <Typography component="h3" sx={{ fontSize: 18, fontWeight: 500 }}>{title}</Typography>
            <Typography color="textSecondary" sx={{ mb: 2.5, fontSize: 15 }}>
                {`Artist: ${artists.join(', ')}.`}
                {!!album && ` Album: ${album}.`}
                {!!duration_ms && ` Length: ${songLength(duration_ms)}.`}
            </Typography>
            {(!!failed || queries.length === 0) && <Alert severity="warning" sx={{ mb: 2.5 }}>{place} did not answer every search, so a song can be missing here.</Alert>}
            {queries.map(({ approach, title, artist, album, isrc, result = [] }, index) => (
                <Fragment key={`${index}-${approach}`}>
                    {approach !== queries[index - 1]?.approach && <Typography component="h4" sx={{ mb: 1, fontWeight: 500 }}>Search approach: {approach}</Typography>}
                    <Typography variant="body2" color="textSecondary" sx={{ mb: 1.25, overflowWrap: 'anywhere' }}>
                        {`Searched for ${words({ title, artist, album, ISRC: isrc })}.${result.length > 0 ? '' : ' Nothing was found with this search.'}`}
                    </Typography>
                    <Box component="ul" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, m: 0, mb: 2.5, p: 0, listStyle: 'none' }}>
                        {result.map(song => <MatchResultCard key={song.id} song={song} refused={isRefused(song.src, allowedExtensions)} />)}
                    </Box>
                </Fragment>
            ))}
        </>
    );
}
