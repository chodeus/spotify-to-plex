import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { OpenInNew, Refresh, Search, Visibility, VisibilityOff } from "@mui/icons-material";
import { Alert, Box, Button, Chip, CircularProgress, FormControlLabel, IconButton, Link, Stack, Switch, Tooltip, Typography } from "@mui/material";
import type { UnmappedAlbum } from "@spotify-to-plex/shared-types/lidarr/UnmappedAlbum";
import { harmonyImportUrl, musicBrainzReleaseEditUrl, musicBrainzReleaseGroupUrl, musicBrainzSearchUrl } from "@spotify-to-plex/shared-utils/musicbrainz/importLinks";
import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GetUnmappedAlbumsResponse } from "../../pages/api/lidarr/unmapped";
import BMoment from "./BMoment";

type RetryResult = { success: boolean; message: string };

// Lidarr's metadata catches up with a new MusicBrainz entry in 2-3 hours; past this, something else is wrong
const STUCK_AFTER_MS = 24 * 60 * 60 * 1000;

type RowProps = {
    readonly album: UnmappedAlbum;
    readonly fetchedAt: number;
    readonly busy: boolean;
    readonly result?: RetryResult;
    readonly onRetry: (album: UnmappedAlbum) => void;
    readonly onDismiss: (album: UnmappedAlbum) => void;
};

function UnmappedAlbumRow(props: RowProps) {
    const { album, fetchedAt, busy, result, onRetry, onDismiss } = props;
    const waitingOnLidarr = album.stage === 'lidarr';
    const stuck = waitingOnLidarr && fetchedAt - (album.found_in_musicbrainz ?? album.first_seen) > STUCK_AFTER_MS;
    const missingStatus = album.stage === 'release_status';
    const sharedAlbum = album.stage === 'shared_album' ? album.musicbrainz_release_group_id : undefined;
    // Already in MusicBrainz: importing again would only make a duplicate
    const harmony = album.stage && album.stage !== 'musicbrainz' ? undefined : harmonyImportUrl(album.spotify_album_id);
    const statusReleases = missingStatus ? album.releases_without_status ?? [] : [];

    const handleRetry = useCallback(() => {
        onRetry(album);
    }, [album, onRetry]);

    const handleDismiss = useCallback(() => {
        onDismiss(album);
    }, [album, onDismiss]);

    return (
        <Box sx={{ py: 1, px: 1.5, mb: 0.5, borderRadius: 1, bgcolor: 'action.hover', opacity: album.dismissed ? 0.6 : 1 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
                <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {album.artist_name} - {album.album_name}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        First seen <BMoment date={album.first_seen} format="D MMM YYYY" />
                        {!!album.found_in_musicbrainz && <> · in MusicBrainz <BMoment date={album.found_in_musicbrainz} variant="from-now" /></>}
                        {' · '}checked <BMoment date={album.last_checked} variant="from-now" />
                        {album.attempts > 1 && ` · ${album.attempts} checks`}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
                    {waitingOnLidarr && !stuck ? (
                        <Tooltip title="MusicBrainz has this album, but Lidarr's metadata server picks up new entries 2-3 hours after an import. The next sync, or a retry after that, sends it to Lidarr.">
                            <Chip size="small" color="info" label="Waiting for Lidarr" sx={{ cursor: 'help' }} />
                        </Tooltip>
                    ) : null}
                    {stuck ? (
                        <Tooltip title="MusicBrainz has had this album for over a day, but Lidarr's metadata still lacks it. Lidarr leaves out MusicBrainz releases that have no status: check that the release has one, such as Official.">
                            <Chip size="small" color="warning" label="Not reaching Lidarr" sx={{ cursor: 'help' }} />
                        </Tooltip>
                    ) : null}
                    {missingStatus ? (
                        <Tooltip title="MusicBrainz has this album, but the releases it needs have no status, and Lidarr's metadata leaves those out. Set the status (usually Official) on each one linked here; Lidarr sees it 2-3 hours later.">
                            <Chip size="small" color="warning" label="No release status" sx={{ cursor: 'help' }} />
                        </Tooltip>
                    ) : null}
                    {sharedAlbum ? (
                        <Tooltip title={`Lidarr's album is set to the release "${album.held_release ?? ''}" and holds one release per album, so this one was not searched. If the two are different recordings, such as a remix and its original, give the remix a release group of its own in MusicBrainz; otherwise set the album in Lidarr to the release you want.`}>
                            <Chip size="small" color="warning" label="Shares a Lidarr album" sx={{ cursor: 'help' }} />
                        </Tooltip>
                    ) : null}
                    {sharedAlbum ? (
                        <Button
                            size="small"
                            variant="contained"
                            component={Link}
                            href={musicBrainzReleaseGroupUrl(sharedAlbum)}
                            target="_blank"
                            rel="noopener noreferrer"
                            endIcon={<OpenInNew fontSize="small" />}
                        >
                            Open in MusicBrainz
                        </Button>
                    ) : null}
                    {statusReleases.map((releaseId, index) => (
                        <Button
                            key={releaseId}
                            size="small"
                            variant="contained"
                            component={Link}
                            href={musicBrainzReleaseEditUrl(releaseId)}
                            target="_blank"
                            rel="noopener noreferrer"
                            endIcon={<OpenInNew fontSize="small" />}
                        >
                            {statusReleases.length > 1 ? `Set status ${index + 1}` : 'Set status'}
                        </Button>
                    ))}
                    {!!harmony && (
                        <Button
                            size="small"
                            variant="contained"
                            component={Link}
                            href={harmony}
                            target="_blank"
                            rel="noopener noreferrer"
                            endIcon={<OpenInNew fontSize="small" />}
                        >
                            Import with Harmony
                        </Button>
                    )}
                    <Tooltip title="Search MusicBrainz first, in case it is already there under another name">
                        <IconButton size="small" component={Link} href={musicBrainzSearchUrl(album.artist_name, album.album_name)} target="_blank" rel="noopener noreferrer">
                            <Search fontSize="small" />
                        </IconButton>
                    </Tooltip>
                    <Tooltip title="Check MusicBrainz again and send to Lidarr if found">
                        <span>
                            <IconButton size="small" aria-label="Retry" disabled={busy} onClick={handleRetry}>
                                {busy ? <CircularProgress size={18} /> : <Refresh fontSize="small" />}
                            </IconButton>
                        </span>
                    </Tooltip>
                    <Tooltip title={album.dismissed ? 'Restore' : 'Dismiss: not importing this one'}>
                        <span>
                            <IconButton size="small" aria-label={album.dismissed ? 'Restore' : 'Dismiss'} disabled={busy} onClick={handleDismiss}>
                                {album.dismissed ? <Visibility fontSize="small" /> : <VisibilityOff fontSize="small" />}
                            </IconButton>
                        </span>
                    </Tooltip>
                </Stack>
            </Stack>
            {!!result && (
                <Chip size="small" sx={{ mt: 0.75 }} color={result.success ? 'success' : 'warning'} label={result.message} />
            )}
        </Box>
    );
}

export default function UnmappedAlbums() {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<GetUnmappedAlbumsResponse | null>(null);
    const [fetchedAt, setFetchedAt] = useState(0);
    const [showDismissed, setShowDismissed] = useState(false);
    const [busy, setBusy] = useState<Set<string>>(() => new Set());
    const [results, setResults] = useState<Map<string, RetryResult>>(() => new Map());
    const [reloading, setReloading] = useState(false);

    // Only the newest request may set the list: an older one finishing last would show the other filter
    const latestRequest = useRef(0);

    const fetchAlbums = useCallback(async () => {
        const request = ++latestRequest.current;
        await errorBoundary(async () => {
            const result = await axios.get<GetUnmappedAlbumsResponse>('/api/lidarr/unmapped', { params: showDismissed ? { all: 1 } : {} });
            if (request !== latestRequest.current)
                return;

            setData(result.data);
            setFetchedAt(Date.now());
        });
        setLoading(false);
    }, [showDismissed]);

    useEffect(() => {
        fetchAlbums();
    }, [fetchAlbums]);

    const setBusyFor = useCallback((id: string, on: boolean) => {
        setBusy(prev => {
            const next = new Set(prev);
            if (on)
                next.add(id);
            else
                next.delete(id);

            return next;
        });
    }, []);

    const retry = useCallback(async (album: UnmappedAlbum) => {
        setBusyFor(album.spotify_album_id, true);
        try {
            // send-album answers a miss with 404 and a message; show it on the row rather than as an error dialog
            const result = await axios.post<RetryResult>('/api/lidarr/send-album', {
                spotify_album_id: album.spotify_album_id,
                artist_name: album.artist_name,
                album_name: album.album_name
            }, { validateStatus: () => true });
            // The router's own error handler answers { error }, and a proxy's error page has neither
            const body = result.data as Partial<RetryResult & { error: string }> | undefined;
            const message = body?.message || body?.error || `HTTP ${result.status}`;
            setResults(prev => new Map(prev).set(album.spotify_album_id, { success: !!body?.success, message }));
            await fetchAlbums();
        } catch (e: unknown) {
            const message = e instanceof Error ? e.message : 'Request failed';
            setResults(prev => new Map(prev).set(album.spotify_album_id, { success: false, message }));
        } finally {
            setBusyFor(album.spotify_album_id, false);
        }
    }, [fetchAlbums, setBusyFor]);

    const dismiss = useCallback(async (album: UnmappedAlbum) => {
        setBusyFor(album.spotify_album_id, true);
        await errorBoundary(async () => {
            await axios.patch('/api/lidarr/unmapped', { spotify_album_id: album.spotify_album_id, dismissed: !album.dismissed });
            await fetchAlbums();
        });
        setBusyFor(album.spotify_album_id, false);
    }, [fetchAlbums, setBusyFor]);

    const onRetry = useCallback((album: UnmappedAlbum) => {
        retry(album);
    }, [retry]);

    const onDismiss = useCallback((album: UnmappedAlbum) => {
        dismiss(album);
    }, [dismiss]);

    const onReload = useCallback(() => {
        // A sync may have moved any row on since its retry: an old result would misstate it
        setResults(new Map());
        setReloading(true);
        fetchAlbums().finally(() => setReloading(false));
    }, [fetchAlbums]);

    const onToggleDismissed = useCallback((_e: unknown, checked: boolean) => {
        setShowDismissed(checked);
    }, []);

    if (loading)
        return <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress /></Box>;

    const albums = data?.albums ?? [];
    const plural = albums.length === 1 ? '' : 's';
    const hiddenCount = !showDismissed && data?.dismissed ? ` (${data.dismissed} dismissed)` : '';

    return (
        <Box>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {albums.length} album{plural}{hiddenCount}
                </Typography>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <FormControlLabel control={<Switch size="small" checked={showDismissed} onChange={onToggleDismissed} />} label={<Typography variant="body2">Show dismissed</Typography>} />
                    <Tooltip title="Reads this list again, without asking MusicBrainz or Lidarr. A row's retry button checks that album again now.">
                        <span>
                            <Button size="small" startIcon={reloading ? <CircularProgress size={16} /> : <Refresh />} disabled={reloading} onClick={onReload}>Reload</Button>
                        </span>
                    </Tooltip>
                </Stack>
            </Stack>

            {!data && (
                <Alert severity="warning">
                    The list could not be loaded. Use Reload to try again.
                </Alert>
            )}
            {!!data && albums.length === 0 && (!showDismissed && data.dismissed > 0 ? (
                <Alert severity="info">
                    No albums to show: {data.dismissed} dismissed album{data.dismissed === 1 ? ' is' : 's are'} hidden.
                </Alert>
            ) : (
                <Alert severity="success">
                    Every album the Lidarr sync looked up was found in MusicBrainz. Albums it cannot map are listed here after the next Lidarr sync.
                </Alert>
            ))}
            {albums.map(album => (
                <UnmappedAlbumRow
                    key={album.spotify_album_id}
                    album={album}
                    fetchedAt={fetchedAt}
                    busy={busy.has(album.spotify_album_id)}
                    result={results.get(album.spotify_album_id)}
                    onRetry={onRetry}
                    onDismiss={onDismiss}
                />
            ))}
        </Box>
    );
}
