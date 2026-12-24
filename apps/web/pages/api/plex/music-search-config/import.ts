import { generateError } from '@/helpers/errors/generateError';
import { updateMatchFilters } from '@spotify-to-plex/music-search/functions/updateMatchFilters';
import { updateSearchApproaches } from '@spotify-to-plex/music-search/functions/updateSearchApproaches';
import { updateTextProcessing } from '@spotify-to-plex/music-search/functions/updateTextProcessing';
import { matchFiltersProblem } from '@spotify-to-plex/music-search/validation/matchFiltersProblem';
import { validateSearchApproaches } from '@spotify-to-plex/music-search/validation/validateSearchApproaches';
import { validateTextProcessing } from '@spotify-to-plex/music-search/validation/validateTextProcessing';
import { getStorageDir } from '@spotify-to-plex/shared-utils/utils/getStorageDir';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';

/** Saves the parts of the matching settings that an exported file holds: all of them, or none when one is not valid. */
const router = createRouter<NextApiRequest, NextApiResponse>()
    .post(async (req, res) => {
        const { matchFilters, textProcessing, searchApproaches } = req.body ?? {};
        if (!matchFilters && !textProcessing && !searchApproaches)
            throw new Error('There are no matching settings in this file');

        const problem = matchFilters && matchFiltersProblem(matchFilters);
        if (problem)
            throw new Error(`Match filters: ${problem}`);

        if (textProcessing && !validateTextProcessing(textProcessing))
            throw new Error('The text processing in this file is not valid');

        if (searchApproaches && !validateSearchApproaches(searchApproaches))
            throw new Error('The search approaches in this file are not valid');

        const dir = getStorageDir();
        await Promise.all([
            matchFilters && updateMatchFilters(dir, matchFilters),
            textProcessing && updateTextProcessing(dir, textProcessing),
            searchApproaches && updateSearchApproaches(dir, searchApproaches)
        ]);

        return res.status(200).json({ ok: true });
    });

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Matching settings", err);
    }
});
