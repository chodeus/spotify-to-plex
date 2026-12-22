import { Alert, Box, Button, Card, CardContent, Divider, TextField, Typography } from "@mui/material"
import { NextPage } from "next"
import MusicSearchConfigLayout from "@/components/layouts/MusicSearchConfigLayout"
import TrackAnalyzer from "@/components/TrackAnalyzer"
import { useState, useRef, ElementRef, useEffect, useCallback } from "react"
import { errorBoundary } from "@/helpers/errors/errorBoundary"
import axios from "axios"
import { spotifyTrackIdInText } from "@spotify-to-plex/shared-utils/spotify/spotifyLink"
import { ANALYZER_TRACK_ID_KEY } from "@/helpers/analyzerHandoff"

// Text that names no track is taken as the id itself
const extractSpotifyId = (input: string) => spotifyTrackIdInText(input) ?? input.trim();

const TestConfigPage: NextPage = () => {
    const [spotifyId, setSpotifyId] = useState('');

    const trackAnalyzerRef = useRef<ElementRef<typeof TrackAnalyzer>>(null);

    const [loading, setLoading] = useState(true)
    const [canUseTidal, setCanUseTidal] = useState(false)
    const [canUseSlskd, setCanUseSlskd] = useState(false)
    useEffect(() => {

        errorBoundary(async () => {
            // Check Tidal availability
            const tidalValidResult = await axios.get<{ ok: boolean }>('/api/tidal/valid')
            if (tidalValidResult.data.ok) {
                setCanUseTidal(true)
            }

            // Check SLSKD availability
            const slskdValidResult = await axios.get<{ ok: boolean }>('/api/slskd/valid')
            if (slskdValidResult.data.ok) {
                setCanUseSlskd(true)
            }

            setLoading(false)
        }, () => {
            setLoading(false)
        })

    }, [])


    useEffect(() => {
        const savedId = localStorage.getItem(ANALYZER_TRACK_ID_KEY);
        if (savedId) {
            setSpotifyId(savedId);
        }
    }, []);

    // Save Spotify ID to localStorage whenever it changes
    const handleIdChange = (value: string) => {
        setSpotifyId(value);
        if (value.trim()) {
            localStorage.setItem(ANALYZER_TRACK_ID_KEY, value.trim());
        } else {
            localStorage.removeItem(ANALYZER_TRACK_ID_KEY);
        }
    };

    const handleAnalyzePlex = useCallback(() => {
        if (!spotifyId.trim()) return;

        trackAnalyzerRef.current?.analyze(spotifyId.trim(), 'plex');
    }, [spotifyId]);

    const handleAnalyzeTidal = useCallback(() => {
        if (!spotifyId.trim()) return;

        trackAnalyzerRef.current?.analyze(spotifyId.trim(), 'tidal');
    }, [spotifyId]);

    const handleAnalyzeSlskd = useCallback(() => {
        if (!spotifyId.trim()) return;

        trackAnalyzerRef.current?.analyze(spotifyId.trim(), 'slskd');
    }, [spotifyId]);

    const handleInputChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const { value } = event.target;
        const trackId = extractSpotifyId(value);
        handleIdChange(trackId);
    }, []);

    return (
        <MusicSearchConfigLayout activeTab="test" title="Test Configuration">
            <Card>
                <CardContent>
                    <Box sx={{ p: 3 }}>
                        <Typography variant="h5" sx={{ mb: 3 }}>
                            Track Analysis Testing
                        </Typography>

                        <Typography variant="body2" sx={{ mb: 3, color: 'text.secondary' }}>
                            Enter a Spotify track ID, URL, or URI to analyze how it matches with your Plex library using your current search configuration.
                        </Typography>

                        <TextField fullWidth value={spotifyId} onChange={handleInputChange} placeholder="e.g., 4uLU6hMCjMI75M1A2tKUQC or https://open.spotify.com/track/..." />
                        <Box
                            sx={{
                                pt: 1,
                                display: 'flex',
                                gap: 1,
                                flexWrap: 'wrap'
                            }}>
                            <Button variant="contained" onClick={handleAnalyzePlex} disabled={!spotifyId.trim()}>
                                Analyze Track in Plex
                            </Button>
                            <Button disabled={!spotifyId.trim() || !canUseTidal} variant="contained" onClick={handleAnalyzeTidal}>
                                Analyze Track in Tidal
                            </Button>
                            <Button disabled={!spotifyId.trim() || !canUseSlskd} variant="contained" onClick={handleAnalyzeSlskd}>
                                Analyze Track in SLSKD
                            </Button>
                        </Box>
                        {!loading && (!canUseTidal || !canUseSlskd) ? (
                            <Alert severity="info" sx={{ mt: 2 }}>
                                {canUseTidal || canUseSlskd ? null : 'You have not configured Tidal or SLSKD credentials.'}
                                {!canUseTidal && canUseSlskd ? 'Tidal credentials not configured.' : null}
                                {canUseTidal && !canUseSlskd ? 'SLSKD credentials not configured.' : null}
                                {' '}Visit the project documentation for configuration instructions.
                            </Alert>
                        ) : null}

                        <Divider sx={{ my: 2 }} />
                        <TrackAnalyzer ref={trackAnalyzerRef} />
                    </Box>
                </CardContent>
            </Card>
        </MusicSearchConfigLayout>
    );
}

export default TestConfigPage