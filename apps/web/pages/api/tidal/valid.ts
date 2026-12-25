import { generateError } from '@/helpers/errors/generateError';
import type { NextApiRequest, NextApiResponse } from 'next';
import { createRouter } from 'next-connect';
const router = createRouter<NextApiRequest, NextApiResponse>()
    .get(
        async (_req, res) => {
            // The sync takes empty credentials for missing ones too
            return res.json({ ok: !!process.env.TIDAL_API_CLIENT_ID?.trim() && !!process.env.TIDAL_API_CLIENT_SECRET?.trim() })
        }
    )

export default router.handler({
    onError: (err: unknown, req: NextApiRequest, res: NextApiResponse) => {
        generateError(req, res, "Tidal login", err);
    },
});


