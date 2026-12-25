import type { useIntegration } from "@/hooks/useIntegration";
import { Alert, AlertTitle, Box, Button, CircularProgress, Divider } from "@mui/material";
import type { ReactNode } from "react";
import Choice from "./Choice";
import SettingsLayout from "./layouts/SettingsLayout";

const GUIDES = 'https://github.com/chodeus/spotify-to-plex/blob/main/docs/integrations';

type Props = {
    readonly page: 'Lidarr' | 'SLSKD'
    /** What the switch that turns it on sends, and where that comes from */
    readonly sends: string
    readonly about: string
    readonly integration: Omit<ReturnType<typeof useIntegration>, 'change' | 'onField'>
    readonly onEnabledChange: ReturnType<ReturnType<typeof useIntegration>['onField']>
    /** Why the page could not ask it something, shown until a test says more */
    readonly problem?: string
    readonly children: ReactNode
}

function TestResult({ page, success, message }: { readonly page: string; readonly success: boolean; readonly message: string }) {
    return (
        <Alert severity={success ? 'success' : 'error'} sx={{ overflowWrap: 'anywhere' }}>
            <AlertTitle>{success ? `${page} answered` : `The connection to ${page} failed`}</AlertTitle>
            <div>{message}</div>
            {!success && 'Check the address and the API key, then test again.'}
        </Alert>
    );
}

/** The settings page of an app that gets what Plex misses: its key, its switch, its own fields once it is on, and the test of its address. */
export default function IntegrationForm({ page, sends, about, integration, onEnabledChange, problem, children }: Props) {
    const { settings, hasKey, failed, reload, onSave, onTest, busy, tested } = integration;
    if (!settings || hasKey === undefined)
        return (
            <SettingsLayout page={page}>
                {failed
                    ? <Alert severity="error" action={<Button color="inherit" size="small" onClick={reload}>Try again</Button>}>
                        The settings could not be read
                    </Alert>
                    : <CircularProgress sx={{ display: 'block', mx: 'auto', my: 3 }} />}
            </SettingsLayout>
        );

    const result = tested ?? (problem ? { success: false, message: problem } : undefined);
    const open = settings.enabled && hasKey;

    return (
        <SettingsLayout page={page} status={hasKey ? { kind: 'ok', text: 'API key found' } : undefined}>
            <Box component="form" onSubmit={onSave} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 2.75 }}>
                {!hasKey &&
                    <Alert severity="warning" action={<Button href={`${GUIDES}/${page.toLowerCase()}.md`} target="_blank" rel="noreferrer" color="inherit" size="small">Open GitHub</Button>}>
                        <AlertTitle>The {page} API key is missing</AlertTitle>
                        Add {page.toUpperCase()}_API_KEY to the container, then restart it. Until then you cannot turn {page} on.
                    </Alert>
                }
                <Choice name={`Send missing ${sends} to ${page}`} about={about} checked={settings.enabled} disabled={!hasKey && !settings.enabled} onChange={onEnabledChange} />
                {!!open && children}
                {!!open && !!result && <TestResult page={page} success={result.success} message={result.message} />}
                <Divider />
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    <Button type="submit" variant="contained" loading={busy === 'save'}>Save</Button>
                    {!!open && <Button onClick={onTest} loading={busy === 'test'} disabled={!settings.url}>Test connection</Button>}
                </Box>
            </Box>
        </SettingsLayout>
    );
}
