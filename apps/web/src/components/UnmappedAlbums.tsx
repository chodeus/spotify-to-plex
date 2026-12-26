import { groupCounts, unmappedState, type UnmappedGroup } from "@/helpers/unmappedAlbums";
import { useUnmappedAlbums } from "@/hooks/useUnmappedAlbums";
import { Sync } from "@mui/icons-material";
import { Alert, AlertTitle, Box, Button, Checkbox, CircularProgress, FormControlLabel, Paper, Typography } from "@mui/material";
import { useCallback, useState } from "react";
import BackLink from "./BackLink";
import Details from "./Details";
import FilterChip from "./FilterChip";
import UnmappedAlbumRow from "./UnmappedAlbumRow";

const GROUPS: { group: UnmappedGroup; name: string; none: string }[] = [
    { group: 'harmony', name: 'Import with Harmony', none: 'Nothing to import with Harmony' },
    { group: 'waiting', name: 'Waiting for Lidarr', none: 'Nothing waits for Lidarr' },
    { group: 'fix', name: 'Needs a fix', none: 'Nothing needs a fix' }
];

const LABELS = [
    ['Waiting for Lidarr', 'the album is in MusicBrainz now. Lidarr sees new entries after 2 to 3 hours. The next sync, or “Check again now”, sends it.'],
    ['Loading in Lidarr', 'Lidarr has the album but is still loading its releases. The next sync, or “Check again now”, tries again, and searches it once they are loaded.'],
    ['No release status', 'Lidarr skips releases that have no status. Set it on each release (usually Official), then wait the same 2 to 3 hours.'],
    ['Shares a Lidarr album', 'Lidarr holds one release per album, and it already holds another one. If one is a remix of the other, give the remix a release group of its own in MusicBrainz. Otherwise pick the release in Lidarr.'],
    ['Not reaching Lidarr', 'in MusicBrainz for over a day, but still not in Lidarr. Check that the release has a status.'],
    ['Not loading in Lidarr', 'Lidarr has had the album for over a day, but still not its releases. Refresh the album in Lidarr, and look in its log for the reason.']
];

const plural = (count: number, one: string, more: string) => count === 1 ? one : more;

function Intro({ open, toImport }: { readonly open: number; readonly toImport: number }) {
    if (open === 0)
        return null;

    return (
        <Typography sx={{ mt: 0.75, color: 'text.secondary' }}>
            Lidarr cannot download {plural(open, 'this album', `these ${open} albums`)} yet.{toImport > 0 && ` Import ${plural(open, 'it', 'one')} with Harmony, then wait 2 to 3 hours.`}
        </Typography>
    );
}

function NothingListed({ hidden, onReveal }: { readonly hidden: number; readonly onReveal: () => void }) {
    if (hidden === 0)
        return (
            <Alert severity="info">
                <AlertTitle>
                    No albums on the list
                </AlertTitle>
                The ones that Lidarr cannot add show here after its sync.
            </Alert>
        );

    return (
        <Alert severity="info" action={<Button color="inherit" size="small" onClick={onReveal}>Show {hidden} hidden</Button>}>
            <AlertTitle>No albums to show</AlertTitle>
            {hidden} hidden {plural(hidden, 'album is', 'albums are')} not in the list.
        </Alert>
    );
}

/** The albums that Lidarr cannot add, in groups by what they wait for. */
export default function UnmappedAlbums() {
    const { list, failed, reload, busy, act, resultOf } = useUnmappedAlbums();
    const [reloading, setReloading] = useState(false);
    const [picked, setPicked] = useState<UnmappedGroup>();
    const [showHidden, setShowHidden] = useState(false);

    const onReload = useCallback(() => {
        setReloading(true);
        reload().finally(() => setReloading(false));
    }, [reload]);
    const onShowHidden = useCallback((_e: unknown, checked: boolean) => setShowHidden(checked), []);
    const onShowAll = useCallback(() => setPicked(undefined), []);
    const onRevealHidden = useCallback(() => setShowHidden(true), []);

    const { albums, at } = list ?? { albums: [], at: 0 };
    const open = albums.filter(album => !album.dismissed);
    const hidden = albums.length - open.length;
    const listed = showHidden ? albums : open;
    const counts = groupCounts(listed, at);
    const shown = listed.map(album => ({ album, state: unmappedState(album, at) })).filter(({ state }) => !picked || state.group === picked);
    const none = GROUPS.find(({ group }) => group === picked)?.none;

    return (
        <>
            <BackLink href="/sync">Sync</BackLink>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '12px 24px', mb: 2.5 }}>
                <div>
                    <Typography variant="h1">Not in MusicBrainz</Typography>
                    <Intro open={open.length} toImport={groupCounts(open, at).harmony} />
                </div>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                    {hidden > 0 && <FormControlLabel control={<Checkbox checked={showHidden} onChange={onShowHidden} />} label={`Show ${hidden} hidden`} />}
                    <Button startIcon={<Sync />} loading={reloading} loadingPosition="start" onClick={onReload}>Reload list</Button>
                </Box>
            </Box>
            {!!failed && <Alert severity="error" sx={{ mb: 2.5 }}>
                The list could not be loaded. Use “Reload list” to try again.
            </Alert>}
            {!list && !failed && <CircularProgress sx={{ display: 'block', mx: 'auto', my: 3 }} />}
            {listed.length > 0 &&
                <>
                    <Box role="group" aria-label="Show" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2.5 }}>
                        <FilterChip value={undefined} label={`All ${listed.length}`} active={!picked} onPick={setPicked} />
                        {GROUPS.map(({ group, name }) => <FilterChip key={group} value={group} label={`${name} ${counts[group]}`} active={picked === group} onPick={setPicked} />)}
                    </Box>
                    <Box sx={{ mb: 3 }}>
                        <Details summary="What the labels mean">
                            {LABELS.map(([label, text]) => <Typography key={label} variant="body2" sx={{ mt: 1, maxWidth: 680, color: 'text.secondary' }}><strong>{label}</strong>: {text}</Typography>)}
                        </Details>
                    </Box>
                </>
            }
            {!!list && listed.length === 0 && <NothingListed hidden={hidden} onReveal={onRevealHidden} />}
            {listed.length > 0 && shown.length === 0 &&
                <Alert severity="success" action={<Button color="inherit" size="small" onClick={onShowAll}>Show all</Button>}>
                    <AlertTitle>{none}</AlertTitle>
                    {listed.length} other {plural(listed.length, 'album is', 'albums are')} still in the list.
                </Alert>
            }
            {shown.length > 0 &&
                <Paper variant="outlined" component="ul" sx={{ m: 0, p: 0, listStyle: 'none', '& > li:first-of-type': { borderTop: 0 } }}>
                    {shown.map(({ album, state }) => <UnmappedAlbumRow key={album.spotify_album_id} album={album} state={state} result={resultOf(album)} busy={busy[album.spotify_album_id]} onAct={act} />)}
                </Paper>
            }
        </>
    );
}
