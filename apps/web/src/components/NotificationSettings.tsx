import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { usePolled } from "@/hooks/usePolled";
import type { GetNotificationsResponse } from "@/pages/api/notifications";
import { Box, Button, Divider, TextField } from "@mui/material";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { type ChangeEvent, type FormEvent, useCallback, useState } from "react";
import SettingsLayout from "./layouts/SettingsLayout";
import SettingsUnread from "./SettingsUnread";

const PAGE = 'Notifications';
const API = '/api/notifications';
// Every ten minutes: each read asks Discord too
const SLOWLY = { everyMs: 600_000 };

const HELP = {
    none: 'In Discord: Server Settings, Integrations, Webhooks, New Webhook, Copy Webhook URL.',
    saved: 'An address is saved. It is a secret, so it is not shown.',
    unreadable: 'The saved address was encrypted with another ENCRYPTION_KEY, so no message can be sent. Put that key back, or save the address again.',
    deleted: 'No message can be sent: the webhook may have been deleted in Discord. Make a new one there, and save its address.'
};
const STATUS = {
    none: { kind: 'off', text: 'Off' },
    saved: { kind: 'ok', text: 'On' },
    unreadable: { kind: 'error', text: 'The saved address cannot be read' },
    deleted: { kind: 'error', text: 'Discord does not know the saved address' }
} as const;

/** The Discord webhook that is told about new sync problems. Its address is a secret, so a saved one is never shown. */
export default function NotificationSettings() {
    const { data, failed, reload } = usePolled<GetNotificationsResponse>(API, SLOWLY);
    const [webhook, setWebhook] = useState('');
    const [busy, setBusy] = useState<'save' | 'test' | 'remove'>();
    const onChange = useCallback(({ target }: ChangeEvent<HTMLInputElement>) => setWebhook(target.value.trim()), []);

    const run = useCallback((what: typeof busy, request: () => Promise<unknown>, done: string) => {
        setBusy(what);
        errorBoundary(async () => {
            await request();
            setBusy(undefined);
            enqueueSnackbar(done);
        }, () => setBusy(undefined));
    }, []);
    const onSave = useCallback((e: FormEvent) => {
        e.preventDefault();
        run('save', async () => {
            await axios.put(API, { webhook });
            setWebhook('');
            reload();
        }, 'Settings saved');
    }, [reload, run, webhook]);
    const onTest = useCallback(() => run('test', async () => axios.post(API, { webhook }), 'Test sent. Look in your Discord channel'), [run, webhook]);
    const onRemove = useCallback(() => run('remove', async () => {
        await axios.delete(API);
        reload();
    }, 'Notifications are off'), [reload, run]);

    if (!data)
        return (
            <SettingsLayout page={PAGE}>
                <SettingsUnread failed={failed} onRetry={reload} />
            </SettingsLayout>
        );

    const { state } = data;
    const saved = state !== 'none';
    const usable = state === 'saved';
    const broken = saved && !usable;

    return (
        <SettingsLayout page={PAGE} status={STATUS[state]} about="A message in Discord when the nightly sync leaves something undone. You get it once for each problem, not every night.">
            <Box component="form" onSubmit={onSave} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 2.75 }}>
                <TextField
                    label={saved ? 'New Discord webhook address' : 'Discord webhook address'}
                    type="url"
                    autoComplete="off"
                    placeholder="https://discord.com/api/webhooks/..."
                    error={broken}
                    helperText={HELP[state]}
                    value={webhook}
                    onChange={onChange}
                    slotProps={{ inputLabel: { shrink: true } }} />
                <Divider />
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    <Button type="submit" variant="contained" loading={busy === 'save'} disabled={!webhook}>Save</Button>
                    <Button onClick={onTest} loading={busy === 'test'} disabled={!webhook && !usable}>Send a test</Button>
                    {!!saved && <Button onClick={onRemove} loading={busy === 'remove'}>Turn off</Button>}
                </Box>
            </Box>
        </SettingsLayout>
    );
}
