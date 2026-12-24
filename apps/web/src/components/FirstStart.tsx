import { usePlexServer } from "@/hooks/usePlexServer";
import type { GetSettingsResponse } from "@/pages/api/settings";
import { Box, Typography } from "@mui/material";
import type { ReactNode } from "react";
import PlexServerForm from "./PlexServerForm";
import PlexSignIn from "./PlexSignIn";

function Step({ title, children }: { readonly title: string; readonly children: ReactNode }) {
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, pt: { xs: 4, md: 8 } }}>
            <img src="/img/logo.png" alt="" width={120} height={120} />
            <Typography variant="h1" sx={{ textAlign: 'center' }}>{title}</Typography>
            {children}
        </Box>
    );
}

function SignIn() {
    return (
        <Step title="Playlists to Plex">
            <Typography sx={{ color: 'text.secondary', fontSize: 16 }}>
                Sign in to Plex to start.
            </Typography>
            <PlexSignIn />
        </Step>
    );
}

type Props = {
    readonly settings: GetSettingsResponse
    readonly onSaved: (settings: GetSettingsResponse) => void
}

function PickServer({ settings, onSaved }: Props) {
    const plex = usePlexServer(settings, onSaved);

    return (
        <Step title="Pick your Plex server">
            <Box sx={{ width: 1, maxWidth: 460 }}><PlexServerForm plex={plex} /></Box>
        </Step>
    );
}

/** What comes before anything else works: the sign-in to Plex, then its server. */
export default function FirstStart({ settings, onSaved }: Props) {
    return settings.loggedin ? <PickServer settings={settings} onSaved={onSaved} /> : <SignIn />;
}
