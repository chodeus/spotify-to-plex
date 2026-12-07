import { generateError } from '@/helpers/errors/generateError';
import { describeHttpError } from '@spotify-to-plex/http-client/describeHttpError';
import { Track } from '@spotify-to-plex/shared-types/spotify/Track';
import { getMusicSearchConfig } from "@spotify-to-plex/music-search/functions/getMusicSearchConfig";
import { matchAlbumTracks } from 'cronjob/matchAlbumTracks';
import { matchPlaylistTracks } from 'cronjob/matchPlaylistTracks';
import type { RecheckMode } from 'cronjob/matchPlaylistTracks';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';
import { getSettings } from '@spotify-to-plex/plex-config/functions/getSettings';

// Large playlists ship thousands of tracks in one request/response (issue #94)
export const config = {
    api: {
        bodyParser: {
            sizeLimit: '8mb',
        },
        responseLimit: false,
    },
}

const router = createRouter<NextApiRequest, NextApiResponse>()
    .post(
        async (req, res) => {
            try {
                const searchItems: Track[] = req.body.items;
                const { type = 'spotify-playlist', fast = false, album, refresh } = req.body;
                // A fast search tries one approach: on a plain load it must not replace a link the sync's full search made
                let recheckMode: RecheckMode = fast ? 'none' : 'due';
                if (refresh === true)
                    recheckMode = 'all';

                if (!Array.isArray(searchItems) || searchItems.length === 0)
                    return res.status(400).json({ msg: "No items given" });

                const settings = await getSettings();
                if (!settings.token || !settings.uri)
                    return res.status(400).json({ msg: "Plex not configured" });

                //////////////////////////////////////
                // Load music search configuration and search
                //////////////////////////////////////
                const musicSearchConfig = await getMusicSearchConfig();
                if (!musicSearchConfig)
                    return res.status(400).json({ msg: "Music search config not found" });

                // Get search approaches from config or use explicit defaults
                let {searchApproaches} = musicSearchConfig;
                if(!searchApproaches || searchApproaches.length === 0)
                    return res.status(400).json({ msg: "Search approaches not found" });

                const [firstApproach] = searchApproaches
                if(fast && firstApproach)
                    searchApproaches = [firstApproach];

                const plexConfig = {
                    uri: settings.uri,
                    token: settings.token,
                    musicSearchConfig,
                    searchApproaches
                };

                if (type !== "spotify-album") {
                    const { answered } = await matchPlaylistTracks(plexConfig, searchItems, recheckMode)

                    return res.status(200).json(answered);
                }

                const { result, add, unanswered } = await matchAlbumTracks(plexConfig, searchItems)
                // Saved, it would empty the album's link or put the search's match where a hand pick or ISRC match belongs
                if (unanswered)
                    throw new Error('Plex did not answer for the album, a hand pick or an ISRC match')

                add(result, 'plex', album ? { id: album } : undefined)

                res.status(200).json(result);
            } catch (error) {
                console.error(`Error searching Plex tracks: ${describeHttpError(error)}`);
                res.status(500).json({ error: 'Failed to search tracks' });
            }
        })


export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Songs", err);
    }
});
