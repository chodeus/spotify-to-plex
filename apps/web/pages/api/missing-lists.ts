import { generateError } from '@/helpers/errors/generateError';
import { getStorageDir } from '@spotify-to-plex/shared-utils/utils/getStorageDir';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type MissingList = { title: string; content: string };

const LISTS = [
    ['Songs: Spotify links', 'missing_tracks_spotify.txt'],
    ['Songs: Tidal links', 'missing_tracks_tidal.txt'],
    ['Albums: Spotify links', 'missing_albums_spotify.txt'],
    ['Albums: Tidal links', 'missing_albums_tidal.txt'],
    ['Songs for Lidarr (JSON)', 'missing_tracks_lidarr.json'],
    ['Albums for Lidarr (JSON)', 'missing_albums_lidarr.json'],
    ['Songs for SLSKD (JSON)', 'missing_tracks_slskd.json'],
    ['Albums for SLSKD (JSON)', 'missing_albums_slskd.json']
] as const;

/** The list as the sync wrote it, JSON in lines; empty without a file or without entries. */
function readList(fileName: string) {
    const path = join(getStorageDir(), fileName);
    if (!existsSync(path))
        return '';

    const content = readFileSync(path, 'utf8').trim();
    if (!fileName.endsWith('.json') || content === '')
        return content;

    const entries: unknown = JSON.parse(content);

    return Array.isArray(entries) && entries.length === 0 ? '' : JSON.stringify(entries, null, 2);
}

const router = createRouter<NextApiRequest, NextApiResponse<MissingList[]>>()
    .get((_req, res) => {
        res.status(200).json(LISTS.map(([title, fileName]) => ({ title, content: readList(fileName) })));
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Lists of missing music", err);
    }
});
