import { confirm } from '@/components/ConfirmProvider/ConfirmProvider';
import { errorBoundary } from '@/helpers/errors/errorBoundary';
import { DEFAULT_MATCH_FILTERS, STRICT_MATCH_FILTERS } from '@spotify-to-plex/music-search/config/default-config';
import { Alert, Box, Typography } from '@mui/material';
import axios from 'axios';
import { enqueueSnackbar } from 'notistack';
import { useCallback, useEffect, useState } from 'react';
import MatchFilterSetCard, { type MatchFilterSet } from './MatchFilterSetCard';

const URL = '/api/plex/music-search-config/match-filters';
const SETS: MatchFilterSet[] = [
    {
        name: 'Standard',
        rules: DEFAULT_MATCH_FILTERS,
        about: 'Compares artist, title and album. Fuller playlists, but sometimes a remix or a live version in place of the song.',
        goodFor: 'For when nothing downloads your missing songs.'
    },
    {
        name: 'Strict',
        rules: STRICT_MATCH_FILTERS,
        about: 'Also compares length and version: the right version or none, so playlists can be shorter at first.',
        goodFor: 'Recommended when Lidarr or SLSKD downloads your missing songs.'
    }
];

const same = (rules: unknown, set: string[]) => JSON.stringify(rules) === JSON.stringify(set);

/** The two ready-made lists of match filters, with a button for each. */
export default function MatchFilterSets() {
    const [rules, setRules] = useState<unknown>();
    const [failed, setFailed] = useState(false);
    const [saving, setSaving] = useState('');
    const known = SETS.some(set => same(rules, set.rules));

    useEffect(() => {
        const controller = new AbortController();
        errorBoundary(async () => {
            const { data } = await axios.get<unknown>(URL, { signal: controller.signal });
            setRules(data);
        }, () => setFailed(!controller.signal.aborted), true);

        return () => controller.abort();
    }, []);

    const onUse = useCallback(({ name, rules: chosen }: MatchFilterSet) => {
        errorBoundary(async () => {
            if (!known)
                await confirm({ title: `Use the ${name} match filters?`, content: 'They replace the match filters you have now. Export first to keep those.', confirmationText: `Use ${name}` });

            setSaving(name);
            await axios.post(URL, chosen);
            setRules(chosen);
            setFailed(false);
            setSaving('');
            enqueueSnackbar(`The next sync uses the ${name} match filters`);
        }, () => setSaving(''));
    }, [known]);

    return (
        <Box component="section" aria-labelledby="match-filter-sets" sx={{ mb: 2.75 }}>
            <Typography id="match-filter-sets" component="h3" sx={{ mb: 1.25, fontSize: 17, fontWeight: 500 }}>
                Standard or Strict match filters
            </Typography>
            {!!failed && <Alert severity="error" sx={{ mb: 1.25 }}>
                Your match filters could not be loaded, so this page cannot tell which ones you use.
            </Alert>}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 1.25 }}>
                {SETS.map(set => (
                    <MatchFilterSetCard key={set.name} set={set} inUse={same(rules, set.rules)} saving={saving === set.name} disabled={(rules === undefined && !failed) || !!saving} onUse={onUse} />
                ))}
            </Box>
            {rules !== undefined && !known && <Typography sx={{ mt: 1.25, fontSize: 14, color: 'text.secondary' }}>
                You use your own match filters now.
            </Typography>}
        </Box>
    );
}
