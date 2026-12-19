import { generateError } from '@/helpers/errors/generateError';
import { getLidarrSettings } from '@spotify-to-plex/plex-config/functions/getLidarrSettings';
import { addOrMonitorAlbum } from '@spotify-to-plex/shared-utils/lidarr/addOrMonitorAlbum';
import { recheckMusicBrainzRelease, getMusicBrainzIds } from '@spotify-to-plex/shared-utils/lidarr/getMusicBrainzIds';
import { lookupLidarrAlbum } from '@spotify-to-plex/shared-utils/lidarr/lookupLidarrAlbum';
import { clearMissingFromMusicBrainz, clearUnmapped, touchAwaitingLidarr, touchListing, touchUnmapped, updateUnmappedAlbums } from '@spotify-to-plex/shared-utils/lidarr/unmappedAlbums';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

const router = createRouter<NextApiRequest, NextApiResponse>()
    .post(async (req, res) => {
        try {
            const { spotify_album_id, artist_name, album_name } = req.body;

            if (!spotify_album_id) {
                console.error('spotify_album_id is required');

                return res.status(400).json({
                    success: false,
                    message: 'spotify_album_id is required',
                });
            }

            // Get Lidarr settings
            const settings = await getLidarrSettings();
            if (!settings.enabled) {
                return res.status(400).json({
                    success: false,
                    message: 'Lidarr is not enabled',
                });
            }

            if (!settings.url) {
                return res.status(400).json({
                    success: false,
                    message: 'Lidarr URL is not configured',
                });
            }

            const apiKey = process.env.LIDARR_API_KEY;
            if (!apiKey) {
                return res.status(400).json({
                    success: false,
                    message: 'LIDARR_API_KEY environment variable is not set',
                });
            }

            // Step 1: Get MusicBrainz IDs (with fallback using artist/album names)
            // A manual send always asks MusicBrainz again: it is how an album just imported with Harmony gets found
            const musicBrainzIds = await getMusicBrainzIds(spotify_album_id, artist_name, album_name, { recheckMiss: true });
            if (musicBrainzIds.status === 'unavailable') {
                return res.status(503).json({
                    success: false,
                    message: 'MusicBrainz is unavailable, please try again',
                });
            }

            // Keeps the "Not in MusicBrainz" list current for albums on it; others are left off
            if (musicBrainzIds.status !== 'found') {
                updateUnmappedAlbums(list => touchUnmapped(list, spotify_album_id));

                return res.status(404).json({
                    success: false,
                    message: `No MusicBrainz mapping found for Spotify album: ${spotify_album_id}`,
                });
            }

            const { releaseGroupId } = musicBrainzIds;

            // Step 2: Lookup album in Lidarr
            const lidarrAlbum = await lookupLidarrAlbum(releaseGroupId, settings.url, apiKey);

            if (!lidarrAlbum?.artist) {
                updateUnmappedAlbums(list => touchAwaitingLidarr(list, spotify_album_id));

                return res.status(404).json({
                    success: false,
                    message: 'Album not found in Lidarr database - if it was just added to MusicBrainz, Lidarr usually picks it up within 2-3 hours',
                });
            }

            // Step 3: Add to Lidarr, or monitor the album it has, then search
            const outcome = await addOrMonitorAlbum(lidarrAlbum, musicBrainzIds, settings, apiKey);

            const { result, ok, message, listing, releaseNotListed } = outcome;

            if (releaseNotListed)
                await recheckMusicBrainzRelease(spotify_album_id);

            // A failure says nothing about Lidarr, only that MusicBrainz has the album
            if (listing)
                updateUnmappedAlbums(list => touchListing(list, spotify_album_id, listing));
            else if (ok)
                updateUnmappedAlbums(list => clearUnmapped(list, spotify_album_id));
            else
                updateUnmappedAlbums(list => clearMissingFromMusicBrainz(list, spotify_album_id));

            if (result === 'not_found') {
                return res.status(404).json({
                    success: false,
                    message,
                });
            }

            if (result === 'failed') {
                console.error('Error sending album to Lidarr:', message);

                return res.status(500).json({
                    success: false,
                    message,
                });
            }

            return res.status(200).json({
                success: ok,
                message: result === 'added' && ok ? `Successfully added "${lidarrAlbum.title}" to Lidarr` : message,
            });

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            console.error('Error in send-album:', message);

            return res.status(500).json({
                success: false,
                message,
            });
        }
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Lidarr Send Album", err);
    }
});
