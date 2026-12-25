import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { albumsOf } from "@/helpers/lidarrAlbums";
import { songCount } from "@/helpers/playlistSongs";
import { songEntries } from "@/helpers/songEntries";
import { sortByTidal } from "@/helpers/tidalLinks";
import { useSlskdSends } from "@/hooks/useSlskdSends";
import { useTidalLinks } from "@/hooks/useTidalLinks";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import type { GetSpotifyAlbum } from "@spotify-to-plex/shared-types/spotify/GetSpotifyAlbum";
import type { GetSpotifyPlaylist } from "@spotify-to-plex/shared-types/spotify/GetSpotifyPlaylist";
import type { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import { sourceOfLoaded } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Close } from "@mui/icons-material";
import { Box, Button, Dialog, DialogContent } from "@mui/material";
import axios from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import DialogHeading from "./DialogHeading";
import LidarrAlbumsDialog from "./LidarrAlbumsDialog";
import LinksDownload from "./LinksDownload";
import Message from "./Message";
import MissingSong from "./MissingSong";
import Pager from "./Pager";
import TidalMessages from "./TidalMessages";

const PAGE = 10;

/** Whether an integration is switched on; off until that is known. */
function useEnabled(integration: 'lidarr' | 'slskd') {
    const [enabled, setEnabled] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        errorBoundary(async () => {
            const { data } = await axios.get<{ enabled: boolean }>(`/api/${integration}/settings`, { signal: controller.signal });
            setEnabled(data.enabled);
        });

        return () => controller.abort();
    }, [integration]);

    return enabled;
}

type Props = {
    readonly tracks: Track[]
    readonly playlist: GetSpotifyAlbum | GetSpotifyPlaylist
    readonly onPick: (track: Track, song: PlexTrack) => void
    readonly onClose: () => void
}

/** The songs that were not found in Plex: match them by hand, send them for download, or take their links along. */
export default function MissingSongsDialog({ tracks, playlist, onPick, onClose }: Props) {
    const source = sourceOfLoaded(playlist);
    const songs = useMemo(() => songEntries(tracks), [tracks]);
    const ids = useMemo(() => tracks.map(({ id }) => id), [tracks]);
    const [wanted, setWanted] = useState(1);
    const pages = Math.ceil(songs.length / PAGE);
    // A song matched by hand leaves the list, and can take the last page with it
    const page = Math.min(wanted, pages);
    const shown = useMemo(() => songs.slice((page - 1) * PAGE, page * PAGE), [page, songs]);

    const lidarr = useEnabled('lidarr');
    const albums = useMemo(() => albumsOf(tracks), [tracks]);
    const [choosing, setChoosing] = useState(false);
    const onChooseAlbums = useCallback(() => setChoosing(true), []);
    const onCloseAlbums = useCallback(() => setChoosing(false), []);

    const slskd = useEnabled('slskd');
    const { outcomes, sending, progress: sent, send, stop, sendAll, stopAll } = useSlskdSends(tracks);
    // Sent once is enough: SLSKD would download it again
    const toSend = useMemo(() => [...new Set(shown.map(({ track }) => track.id))].filter(id => !outcomes.get(id)?.sent && !sending.has(id)), [outcomes, sending, shown]);
    const onSendPage = useCallback(() => sendAll(toSend), [sendAll, toSend]);

    const { ready, links, progress: looked, problem, load, cancel } = useTidalLinks(playlist, tracks);
    const { linked, notThere, notAsked } = useMemo(() => sortByTidal(tracks, links), [links, tracks]);

    return (
        <>
            <Dialog open fullWidth maxWidth="md" onClose={onClose}>
                <DialogHeading onClose={onClose}>{`${songCount(tracks.length)} not found`}</DialogHeading>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, '& .MuiButton-root': { minHeight: 44 } }}>
                        {!!lidarr && albums.length > 0 && <Button variant="contained" onClick={onChooseAlbums}>{`Send ${albums.length} ${albums.length === 1 ? 'album' : 'albums'} to Lidarr`}</Button>}
                        {!!slskd && <Button color="inherit" disabled={!!sent || toSend.length === 0} onClick={onSendPage}>{pages > 1 ? 'Send this page to SLSKD' : 'Send all to SLSKD'}</Button>}
                        {!!ready && notAsked.length > 0 && <Button color="inherit" disabled={!!looked} onClick={load}>Load Tidal links</Button>}
                        {linked.length > 0 && <LinksDownload type="tidal" ids={ids} />}
                        {source === 'spotify' && <LinksDownload type="spotify" ids={ids} />}
                    </Box>
                    {!!lidarr && albums.length === 0 &&
                        <Message severity="info" title="No albums to send">
                            None of the missing songs has an album to send to Lidarr.
                        </Message>
                    }
                    <TidalMessages
                        ready={ready}
                        looked={looked}
                        problem={problem}
                        linked={linked.length}
                        notThere={notThere.length}
                        notAsked={notAsked.length}
                        onCancel={cancel} />
                    {!!sent && <Message severity="info" title={`Sending to SLSKD: ${sent.at} of ${sent.of}`} action={{ label: 'Stop', icon: <Close />, onClick: stopAll }} />}
                    <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', borderBottom: 1, borderColor: 'divider' }}>
                        {shown.map(song => <MissingSong key={song.key} track={song.track} source={source} tidal={links.get(song.track.id)} slskd={slskd ? { sending: sending.has(song.track.id), busy: !!sent, outcome: outcomes.get(song.track.id), onSend: send, onStop: stop } : undefined} onPick={onPick} />)}
                    </Box>
                    <Pager page={page} pages={pages} onPage={setWanted} label={`Songs ${(page - 1) * PAGE + 1} to ${Math.min(page * PAGE, songs.length)} of ${songs.length}`} />
                </DialogContent>
            </Dialog>
            {!!choosing && <LidarrAlbumsDialog albums={albums} onClose={onCloseAlbums} />}
        </>
    );
}
