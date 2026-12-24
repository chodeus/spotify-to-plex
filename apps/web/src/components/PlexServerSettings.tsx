import type { CardStatus } from "@/helpers/playlistCard";
import { usePlexServer } from "@/hooks/usePlexServer";
import { usePolled } from "@/hooks/usePolled";
import type { GetSettingsResponse } from "@/pages/api/settings";
import { Alert, Button } from "@mui/material";
import Link from "next/link";
import SettingsLayout from "./layouts/SettingsLayout";
import PlexServerForm from "./PlexServerForm";

function statusOf({ uri }: GetSettingsResponse, { health, name }: ReturnType<typeof usePlexServer>): CardStatus | undefined {
    if (!health)
        return uri ? { kind: 'running', text: 'Checking the connection' } : undefined;

    return health === 'ok' ? { kind: 'ok', text: name ? `Connected to ${name}` : 'Connected' } : undefined;
}

function SignedIn({ settings, onSaved }: { readonly settings: GetSettingsResponse; readonly onSaved: () => void }) {
    const plex = usePlexServer(settings, onSaved);

    return <SettingsLayout page="Plex server" status={statusOf(settings, plex)}><PlexServerForm plex={plex} /></SettingsLayout>;
}

/** The Plex server that playlists are made on. */
export default function PlexServerSettings() {
    const { data: settings, failed, reload } = usePolled<GetSettingsResponse>('/api/settings');
    if (settings?.loggedin)
        return <SignedIn settings={settings} onSaved={reload} />;

    return (
        <SettingsLayout page="Plex server">
            {!!settings && <Alert severity="warning" action={<Button component={Link} href="/" color="inherit" size="small">Sign in</Button>}>
                You are not signed in to Plex
            </Alert>}
            {!settings && !!failed && <Alert severity="error" action={<Button color="inherit" size="small" onClick={reload}>Try again</Button>}>
                The settings could not be read
            </Alert>}
        </SettingsLayout>
    );
}
