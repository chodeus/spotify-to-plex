import { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';
import { generateError } from '@/helpers/errors/generateError';
import { getMatchFilters } from '@spotify-to-plex/music-search/functions/getMatchFilters';
import { updateMatchFilters } from '@spotify-to-plex/music-search/functions/updateMatchFilters';
import { matchFiltersProblem } from '@spotify-to-plex/music-search/validation/matchFiltersProblem';
import { getStorageDir } from '@spotify-to-plex/shared-utils/utils/getStorageDir';
import { MatchFilterConfig } from '@spotify-to-plex/shared-types/common/MatchFilterConfig';

const router = createRouter<NextApiRequest, NextApiResponse>()
    .get(
        async (_req, res) => {
            try {
                const storageDir = getStorageDir();
                const filters = await getMatchFilters(storageDir);

                return res.status(200).json([...filters]);
            } catch (error) {
                return res.status(500).json({
                    error: 'Failed to load match filters',
                    details: error instanceof Error ? error.message : 'Unknown error'
                });
            }
        })
    .post(
        async (req, res) => {
            try {
                const storageDir = getStorageDir();
                const newFilters = req.body as MatchFilterConfig[];

                const problem = matchFiltersProblem(newFilters);
                if (problem)
                    return res.status(400).json({ error: problem });

                await updateMatchFilters(storageDir, newFilters);

                return res.status(200).json({
                    success: true,
                    message: 'Match filters updated successfully',
                    filters: newFilters
                });
            } catch (error) {
                return res.status(500).json({
                    error: 'Failed to update match filters',
                    details: error instanceof Error ? error.message : 'Unknown error'
                });
            }
        })

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Match Filters", err);
    }
});
