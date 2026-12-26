import { generateError } from '@/helpers/errors/generateError';
import { TrackLink } from '@spotify-to-plex/shared-types/common/track';
import { tidalIdsOf } from "@spotify-to-plex/shared-utils/cache/tidalIdsOf";
import { getStorageDir } from "@spotify-to-plex/shared-utils/utils/getStorageDir";
import { extractTrackId } from '@spotify-to-plex/shared-utils/spotify/extractTrackId';
import { spotifyLinks } from '@spotify-to-plex/shared-utils/spotify/spotifyLink';

import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const router = createRouter<NextApiRequest, NextApiResponse>()
    .post(
        async (req, res) => {

            const { type, tracks } = req.body;
            if (type !== 'spotify' && type !== 'tidal')
                throw new Error(`Invalid type: tidal or spotify expected`)

            if (typeof tracks !== 'string')
                throw new Error(`Tracks expected`)

            const trackIds = tracks.split(',')
            if (!trackIds || trackIds.length === 0)
                throw new Error(`Tracks were submitted, but had a length of zero.`)

            const getPrettyNumber = (value: number) => {
                return value.toString().padStart(2, '0')
            }

            const today = new Date()
            const timestamp = `${getPrettyNumber(today.getFullYear())}${getPrettyNumber(today.getMonth() + 1)}${getPrettyNumber(today.getDate())}_${getPrettyNumber(today.getHours())}${getPrettyNumber(today.getMinutes())}`
            const filename = `${type}_${timestamp}.txt`;

            // Set headers to prompt file download
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Content-Type', 'text/plain');

            switch (type) {
                case "tidal":
                    const path = join(getStorageDir(), 'track_links.json')

                    if (!existsSync(path))
                        throw new Error(`No Tidal links found`)

                    const trackLinks: TrackLink[] = JSON.parse(readFileSync(path, 'utf8'))
                    const tidalTracks = trackLinks
                        .filter(item => trackIds.includes(item.spotify_id))
                        .map(item => tidalIdsOf(item)[0])
                        .filter(item => !!item)



                    res.send(tidalTracks.map(id => `https://tidal.com/browse/track/${id}`).join('\n'))
                    break;

                default:
                case "spotify":
                    // A local file has no public spotify url, nor has any id that is not Spotify's
                    res.send(spotifyLinks('track', trackIds.map(id => extractTrackId(id))).join('\n'))
                    break;
            }

        }
    )

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Tidal login", err);
    },
});


