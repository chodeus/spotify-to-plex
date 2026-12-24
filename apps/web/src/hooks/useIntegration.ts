import { errorBoundary } from "@/helpers/errors/errorBoundary";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { type ChangeEvent, type FormEvent, useCallback, useState } from "react";
import { usePolled } from "./usePolled";

// Read once in practice: what is typed here stays on top of it
const ONCE = { everyMs: 600_000 };

// A number field that is empty gives NaN, which its form does not let through
const valueOf = ({ type, checked, value, valueAsNumber }: HTMLInputElement) => type === 'checkbox' ? checked : type === 'number' ? valueAsNumber : value;

/** The settings of Lidarr or SLSKD with what was changed on the page, whether its API key is set, and the save and the test of them. */
export function useIntegration<T extends { enabled: boolean; url: string }>(name: 'lidarr' | 'slskd') {
    const key = usePolled<{ ok: boolean }>(`/api/${name}/valid`, ONCE);
    const saved = usePolled<T>(`/api/${name}/settings`, ONCE);
    const [changes, setChanges] = useState<Partial<T>>({});
    const [busy, setBusy] = useState<'save' | 'test'>();
    const [tested, setTested] = useState<{ success: boolean; message: string }>();
    const settings = saved.data && { ...saved.data, ...changes };
    const url = settings?.url;

    const change = useCallback((change: Partial<T>) => {
        setChanges(before => ({ ...before, ...change }));
        setTested(undefined);
    }, []);
    const onField = useCallback((field: keyof T) => ({ target }: ChangeEvent<HTMLInputElement>) => change({ [field]: valueOf(target) } as Partial<T>), [change]);

    const onSave = useCallback((e: FormEvent) => {
        e.preventDefault();
        setBusy('save');
        errorBoundary(async () => {
            await axios.put(`/api/${name}/settings`, changes);
            setBusy(undefined);
            enqueueSnackbar('Settings saved');
        }, () => setBusy(undefined));
    }, [changes, name]);

    const onTest = useCallback(() => {
        setBusy('test');
        setTested(undefined);
        errorBoundary(async () => {
            const { data } = await axios.post<{ success: boolean; message: string }>(`/api/${name}/test-connection`, { url });
            setTested(data);
            setBusy(undefined);
        }, () => setBusy(undefined));
    }, [name, url]);

    const { reload: reloadKey } = key;
    const { reload: reloadSaved } = saved;
    const reload = useCallback(() => {
        reloadKey();
        reloadSaved();
    }, [reloadKey, reloadSaved]);

    return { settings, hasKey: key.data?.ok, failed: key.failed || saved.failed, reload, change, onField, onSave, onTest, busy, tested };
}
