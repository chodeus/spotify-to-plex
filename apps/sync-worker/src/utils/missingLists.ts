import { join } from "node:path";
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { writeFileAtomic } from "@spotify-to-plex/shared-utils/utils/writeFileAtomic";
import { writeJsonFileAtomic } from "@spotify-to-plex/shared-utils/utils/writeJsonFileAtomic";
import { isLocalTrack } from "@spotify-to-plex/shared-utils/spotify/isLocalTrack";
import { isAppleMusicId, isMusicBrainzId, isSourceAlbumId, isSpotifyId } from "@spotify-to-plex/shared-utils/sources/ids";
import { spotifyLinks } from "@spotify-to-plex/shared-utils/spotify/spotifyLink";
import { LidarrAlbumData } from "@spotify-to-plex/shared-types/lidarr/LidarrAlbumData";
import { SlskdTrackData } from "@spotify-to-plex/shared-types/slskd/SlskdTrackData";
import { Track } from "@spotify-to-plex/shared-types/spotify/Track";
import { findMissingTidalAlbums } from "./findMissingTidalAlbums";
import { findMissingTidalTracks } from "./findMissingTidalTracks";
import { spotifyTrackId } from "./spotifyTrackId";

/** Spotify and Tidal hold track ids for the playlists job and album ids for the albums job. */
export type MissingLists = {
    spotify: string[];
    tidal: string[];
    lidarr: LidarrAlbumData[];
    slskd: SlskdTrackData[];
};

export function emptyMissingLists(): MissingLists {
    return { spotify: [], tidal: [], lidarr: [], slskd: [] };
}

/** What one playlist's missing tracks add to each list. */
export async function missingListsFor(tracks: Track[]): Promise<MissingLists> {
    const { lidarr, slskd } = lidarrAndSlskdEntries(tracks);
    const tidalTracks = await findMissingTidalTracks(tracks);

    return { spotify: slskd.map(track => track.spotify_id), tidal: tidalTracks.map(tidalTrack => tidalTrack.tidal_id), lidarr, slskd };
}

/** What one album with missing tracks adds to each list: the album itself, and those tracks for slskd. */
export async function missingAlbumListsFor(albumId: string, tracks: Track[]): Promise<MissingLists> {
    const { lidarr, slskd } = lidarrAndSlskdEntries(tracks, albumId);

    return { spotify: [albumId], tidal: await findMissingTidalAlbums(tracks), lidarr, slskd };
}

/** A track that came with no album, as when Spotify limits the app, under the Spotify album of its last listing; any other track as it is. */
export function underLastAlbum(track: Track, last: MissingLists[]): Track {
    if (track.album_id !== 'unknown')
        return track;

    const id = spotifyTrackId(track.id);
    const albumId = last.flatMap(({ slskd }) => slskd)
        .find(listed => listed.spotify_id === id && isSpotifyId(listed.spotify_album_id))?.spotify_album_id;
    if (!albumId)
        return track;

    const album = last.flatMap(({ lidarr }) => lidarr).find(listed => listed.spotify_album_id === albumId);

    return { ...track, album: album?.album_name ?? track.album, album_id: albumId, album_artist: album?.artist_name };
}

/** One item's lists without a hand-matched track; undefined when the item did not list it. */
export function withoutTrack(lists: MissingLists, kind: 'track' | 'album', spotifyId: string, tidalIds: string[]): MissingLists | undefined {
    const removed = lists.slskd.find(track => track.spotify_id == spotifyId);
    if (!removed)
        return;

    // A playlist can hold the same song twice
    const slskd = lists.slskd.filter(track => track.spotify_id != spotifyId);
    // An album entry goes only once none of the item's listed tracks still needs it
    if (kind == 'album')
        return slskd.length == 0 ? emptyMissingLists() : { ...lists, slskd };

    // By album id, as two albums can share a name. A track listed before the id was added has none, so no album goes
    const albumId = removed.spotify_album_id;
    const albumStillNeeded = slskd.some(track => track.spotify_album_id == albumId);

    return {
        spotify: lists.spotify.filter(id => id != spotifyId),
        tidal: lists.tidal.filter(id => !tidalIds.includes(id)),
        lidarr: albumStillNeeded ? lists.lidarr : lists.lidarr.filter(album => album.spotify_album_id != albumId),
        slskd
    };
}

const albumNames = (album: LidarrAlbumData) => `${album.artist_name}|${album.album_name}`;
// Two Spotify albums can share both names, as a band's self-titled ones do; the other sources' ids are compared by names
const listedAs = (album: LidarrAlbumData) => (isSpotifyId(album.spotify_album_id) ? album.spotify_album_id : albumNames(album));
// By its names when its id is no source's: two unrelated albums can both lack one
const albumKey = (album: LidarrAlbumData) => (isSourceAlbumId(album.spotify_album_id) ? album.spotify_album_id : albumNames(album));
// An Apple Music album has no album artist, so its listings under each track's first artist go as one here
const listingsKey = (album: LidarrAlbumData) => (isAppleMusicId(album.spotify_album_id) ? album.spotify_album_id : albumNames(album));

/** Of the albums listed under the same names, only those with a Spotify id when one has it: a pin to Spotify's edition goes by that id. An album under a Spotify or Apple Music id takes the MusicBrainz release another listing of its names goes by. What one listing of an Apple Music id meets this way holds for the id's every listing. */
function preferSpotifyIds(albums: LidarrAlbumData[]) {
    // The first id of each pair of names: where two Spotify albums share them, the other source's release is of one only
    const spotifyNames = new Map<string, string>();

    for (const album of albums.filter(({ spotify_album_id }) => isSpotifyId(spotify_album_id)))
        spotifyNames.set(albumNames(album), spotifyNames.get(albumNames(album)) ?? album.spotify_album_id);

    const releaseNames = new Map(albums.filter(album => isMusicBrainzId(album.spotify_album_id)).map((album): [string, string] => [albumNames(album), album.spotify_album_id]));
    const underSpotifyId = new Set(albums.filter(album => spotifyNames.has(albumNames(album))).map(listingsKey));
    const releases = new Map(albums.flatMap((album): [string, string][] => {
        const release = releaseNames.get(albumNames(album));

        return release ? [[listingsKey(album), release]] : [];
    }));

    return albums.filter(album => isSpotifyId(album.spotify_album_id) || !underSpotifyId.has(listingsKey(album))).map(album => {
        const { spotify_album_id: id } = album;
        const takesRelease = !isMusicBrainzId(id) && (spotifyNames.get(albumNames(album)) ?? id) === id;
        const release = takesRelease && releases.get(listingsKey(album));

        return release ? { ...album, musicbrainz_release_id: release } : album;
    });
}

/** Several lists of albums as one, each album once. */
export function mergeAlbums(albums: LidarrAlbumData[]) {
    // Then by its id: with no album artist, an album is listed under each track's first artist
    return unique(unique(preferSpotifyIds(albums), listedAs), albumKey);
}

/** Every item's lists as one, each entry once, at its first listing. */
export function mergeMissingLists(lists: MissingLists[]): MissingLists {
    return {
        spotify: unique(lists.flatMap(list => list.spotify), id => id),
        tidal: unique(lists.flatMap(list => list.tidal), id => id),
        lidarr: mergeAlbums(lists.flatMap(list => list.lidarr)),
        slskd: unique(lists.flatMap(list => list.slskd), track => track.spotify_id)
    };
}

/** Replaces one job's missing files (missing_tracks_* or missing_albums_*), which the Lidarr and slskd jobs read. */
export function writeMissingLists(kind: 'track' | 'album', lists: MissingLists) {
    const path = (list: string) => join(getStorageDir(), `missing_${kind}s_${list}`);

    writeFileAtomic(path('spotify.txt'), spotifyLinks(kind, lists.spotify).join('\n'))
    writeFileAtomic(path('tidal.txt'), lists.tidal.map(id => `https://tidal.com/browse/${kind}/${id}`).join('\n'))
    writeJsonFileAtomic(path('lidarr.json'), lists.lidarr, 2)
    writeJsonFileAtomic(path('slskd.json'), lists.slskd, 2)
}

function lidarrAndSlskdEntries(tracks: Track[], albumId?: string) {
    const lidarr: LidarrAlbumData[] = [];
    const slskd: SlskdTrackData[] = [];

    for (const track of tracks) {
        const artist = track.artists[0] || 'Unknown Artist';
        const album = track.album || 'Unknown Album';

        // The album's own artist, whole: playlist and scraped track artists are split on commas, so a
        // band named "Above, Below" would be looked up in MusicBrainz as "Above" and never found
        const albumArtist = track.album_artist?.trim() || artist;

        if (track.album_id === 'unknown')
            console.log(`⚠️  Skipping track with unknown album_id: ${track.title} by ${track.artists[0]}`);
        else
            lidarr.push({ artist_name: albumArtist, album_name: album, spotify_album_id: albumId ?? track.album_id });

        // A local file has no spotify id to export - splitting its uri would yield the artist name
        const id = track.id && !isLocalTrack(track.id) ? spotifyTrackId(track.id) : undefined;
        if (id)
            slskd.push({ spotify_id: id, artist_name: artist, track_name: track.title || 'Unknown Track', album_name: album, spotify_album_id: albumId ?? track.album_id, duration_ms: track.duration_ms });
    }

    return { lidarr, slskd };
}

function unique<T>(items: T[], keyOf: (item: T) => string) {
    const seen = new Set<string>();

    return items.filter(item => {
        const key = keyOf(item);
        if (seen.has(key))
            return false;

        seen.add(key);

        return true;
    });
}
