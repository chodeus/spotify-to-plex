import { confirm } from '@/components/ConfirmProvider/ConfirmProvider';
import axios from 'axios';
import { enqueueSnackbar } from 'notistack';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { errorBoundary } from '../helpers/errors/errorBoundary';

/** One part of the matching settings as it is on the page: read when it opens, changed there, then saved or read again. */
export function useConfigEditor<T>(part: 'match-filters' | 'search-approaches' | 'text-processing') {
    const url = `/api/plex/music-search-config/${part}`;
    const [state, setState] = useState<{ saved?: T; value?: T; failed?: boolean }>({});
    const { saved, value, failed } = state;
    const [saving, setSaving] = useState(false);

    /** before: what the page shows as the read starts; a change made during it stays */
    const load = useCallback((before?: T) => {
        errorBoundary(async () => {
            const { data } = await axios.get<T>(url);
            setState(({ value }) => ({ saved: data, value: value === before ? data : value }));
        }, () => setState(state => ({ ...state, failed: true })), true);
    }, [url]);
    useEffect(() => load(), [load]);

    /** Without a value: what is typed has none, so it cannot be saved */
    const change = useCallback((value?: T) => setState(state => ({ ...state, value })), []);

    const onSave = useCallback((e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        errorBoundary(async () => {
            await axios.post(url, value);
            setState(state => ({ ...state, saved: value, failed: false }));
            setSaving(false);
            enqueueSnackbar('Settings saved');
        }, () => setSaving(false));
    }, [url, value]);

    const onReload = useCallback(() => {
        errorBoundary(async () => {
            if (JSON.stringify(value) !== JSON.stringify(saved))
                await confirm({ title: 'Reload the saved settings?', content: 'What you changed here since the last save is lost.', confirmationText: 'Reload' });

            load(value);
        });
    }, [load, saved, value]);

    return { value, loaded: saved !== undefined, failed, change, onSave, saving, onReload };
}
