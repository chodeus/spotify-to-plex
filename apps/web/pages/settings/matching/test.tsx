import SettingsLayout from "@/components/layouts/SettingsLayout";
import TrackAnalyzer from "@/components/TrackAnalyzer";
import { ANALYZER_TRACK_ID_KEY, trackToAnalyze } from "@/helpers/analyzerHandoff";
import { errorBoundary } from "@/helpers/errors/errorBoundary";
import type { GetSpotifyTrackByIdResponse } from "@/pages/api/spotify/tracks/[id]";
import { spotifyTrackIdInText } from "@spotify-to-plex/shared-utils/spotify/spotifyLink";
import { Alert, AlertTitle, Box, Button, CircularProgress, Divider, Link as MuiLink, TextField, Typography } from "@mui/material";
import axios from "axios";
import type { NextPage } from "next";
import { type ChangeEvent, type ComponentProps, type SubmitEvent, useCallback, useEffect, useState } from "react";

const README = 'https://github.com/chodeus/spotify-to-plex/blob/main/docs/installation.md';
const PLACES = { plex: 'Plex', tidal: 'Tidal', slskd: 'SLSKD' };
type Place = keyof typeof PLACES;
const PLACE_IDS = Object.keys(PLACES) as Place[];

async function isMissing(place: Place) {
    const { data } = await axios.get<{ ok: boolean }>(`/api/${place}/valid`);

    return data.ok ? [] : place;
}

async function spotifyTrack(id: string) {
    const { data } = await axios.get<GetSpotifyTrackByIdResponse>(`/api/spotify/tracks/${encodeURIComponent(id)}`);

    return data;
}

const TestPage: NextPage = () => {
    const [text, setText] = useState('');
    const [missing, setMissing] = useState<Place[]>([]);
    const [testing, setTesting] = useState<Place>();
    const [result, setResult] = useState<ComponentProps<typeof TrackAnalyzer>>();

    useEffect(() => {
        setText(localStorage.getItem(ANALYZER_TRACK_ID_KEY) ?? '');
        errorBoundary(async () => {
            const missing = await Promise.all([isMissing('tidal'), isMissing('slskd')]);
            setMissing(missing.flat());
        });
    }, []);

    const onTextChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        // The id takes the place of its link: a link pasted after it is then the only one in the field
        const text = spotifyTrackIdInText(e.target.value) ?? e.target.value;
        setText(text);
        localStorage.setItem(ANALYZER_TRACK_ID_KEY, text.trim());
    }, []);

    const onSubmit = useCallback((e: SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        // The button that was pressed; Enter presses the first one
        const place = (e.nativeEvent.submitter as HTMLButtonElement).value as Place;
        setTesting(place);
        setResult(undefined);
        errorBoundary(async () => {
            const track = await trackToAnalyze(text.trim(), spotifyTrack);
            const { data: response } = await axios.post(`/api/${place}/analyze`, { item: track });
            setResult({ track, place: PLACES[place], response });
            setTesting(undefined);
        }, () => setTesting(undefined));
    }, [text]);

    return (
        <SettingsLayout page="Test a song" about="Shows how one song matches with your saved settings.">
            <Box component="form" onSubmit={onSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <TextField label="Spotify link or song ID" value={text} onChange={onTextChange} slotProps={{ inputLabel: { shrink: true }, htmlInput: { required: true, pattern: String.raw`.*\S.*`, spellCheck: false } }} />
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    {PLACE_IDS.map(place => (
                        <Button key={place} type="submit" name="place" value={place} variant={place === 'plex' ? 'contained' : 'outlined'} disabled={!!testing || missing.includes(place)}>
                            Test in {PLACES[place]}
                        </Button>
                    ))}
                </Box>
            </Box>
            {missing.map(place => (
                <Alert key={place} severity="info" sx={{ mt: 2 }}>
                    <AlertTitle>{PLACES[place]} is not set up</AlertTitle>
                    Add your {PLACES[place]} credentials to test there. <MuiLink href={README} target="_blank" rel="noreferrer">
                        The installation guide on GitHub shows how.
                    </MuiLink>
                </Alert>
            ))}
            {!!(testing ?? result) && <Divider sx={{ my: 2.75 }} />}
            {!!testing &&
                <Box role="status" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'text.secondary' }}>
                    <CircularProgress size={22} />
                    <Typography>Searching in {PLACES[testing]}</Typography>
                </Box>
            }
            {!!result && <TrackAnalyzer {...result} />}
        </SettingsLayout>
    );
};

export default TestPage;
