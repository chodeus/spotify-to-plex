import type { PlexChoice, usePlexServer } from "@/hooks/usePlexServer";
import { Alert, AlertTitle, Box, Button, CircularProgress, MenuItem, TextField } from "@mui/material";
import { type ChangeEvent, useCallback, useMemo } from "react";
import PlexSignIn from "./PlexSignIn";

const keyOf = ({ id, uri }: PlexChoice) => `${id} ${uri}`;

/** Why there is no server to pick, and the sign-in, which may be an old one or of another account. */
function NoServers({ title, text, onRetry }: { readonly title: string; readonly text: string; readonly onRetry: () => void }) {
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2.75 }}>
            <Alert severity="error" sx={{ width: 1, boxSizing: 'border-box' }} action={<Button color="inherit" size="small" onClick={onRetry}>Try again</Button>}>
                <AlertTitle>{title}</AlertTitle>
                {text}
            </Alert>
            <PlexSignIn />
        </Box>
    );
}

/** Picks the connection to Plex that the app uses. */
export default function PlexServerForm({ plex }: { readonly plex: ReturnType<typeof usePlexServer> }) {
    const { servers, failed, reload, choice, onPick, onSave, saving, problem } = plex;
    // Two servers can have one address, so the server is part of what is picked
    const connections = useMemo(() => servers?.flatMap(({ id, name, connections }) => connections.map(({ uri, local }) => ({ key: keyOf({ id, uri }), id, uri, label: `${name}: ${uri} (${local ? 'local' : 'remote'})` }))), [servers]);
    const onChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        const connection = connections?.find(({ key }) => key === e.target.value);
        if (connection)
            onPick(connection);
    }, [connections, onPick]);

    // With an older list too: a save asks plex.tv for the same list
    if (failed)
        return <NoServers title="Your Plex servers could not be loaded" text="If this stays, sign in to Plex again." onRetry={reload} />;

    if (!connections)
        return <CircularProgress sx={{ display: 'block', mx: 'auto', my: 3 }} />;

    if (servers?.length === 0)
        return <NoServers title="No Plex server found" text="Your Plex account has no server. Sign in again to use another account." onRetry={reload} />;

    const value = choice.uri ? keyOf(choice) : '';

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2.75 }}>
            <TextField
                select
                fullWidth
                label="Connection"
                value={value}
                onChange={onChange}
                disabled={saving}
                helperText="Use a local connection when this app runs on the same network as Plex. A remote one may go through your public IP address, which can change."
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
                {!value && <MenuItem value="" disabled>Pick a connection</MenuItem>}
                {!!value && !connections.some(({ key }) => key === value) && <MenuItem value={value}>{choice.uri}</MenuItem>}
                {connections.map(({ key, label }) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
            </TextField>
            {!!problem && <Alert severity="error" sx={{ width: 1, boxSizing: 'border-box' }}><AlertTitle>{problem.title}</AlertTitle>{problem.text}</Alert>}
            <Button variant="contained" onClick={onSave} loading={saving} disabled={!value}>Test and save</Button>
        </Box>
    );
}
