import { generateError } from '@/helpers/errors/generateError';
import { listedUnmapped, readUnmappedAlbums, setUnmappedDismissed, updateUnmappedAlbums } from '@spotify-to-plex/shared-utils/lidarr/unmappedAlbums';
import { isSourceAlbumId } from '@spotify-to-plex/shared-utils/sources/ids';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

// Retrying an album goes through /api/lidarr/send-album, which keeps this list current
const router = createRouter<NextApiRequest, NextApiResponse>()
    .get((_req, res) => {
        res.status(200).json(Object.values(readUnmappedAlbums()).sort((a, b) => b.first_seen - a.first_seen));
    })
    .patch((req, res) => {
        const { spotify_album_id, dismissed } = req.body ?? {};
        if (!isSourceAlbumId(spotify_album_id) || typeof dismissed !== 'boolean')
            return res.status(400).json({ message: 'spotify_album_id (the id of an album on the list) and dismissed are required' });

        const list = updateUnmappedAlbums(current => setUnmappedDismissed(current, spotify_album_id, dismissed));
        const album = listedUnmapped(list, spotify_album_id);
        if (!album)
            return res.status(404).json({ message: 'Album is not on the list' });

        res.status(200).json(album);
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Unmapped Albums", err);
    }
});
