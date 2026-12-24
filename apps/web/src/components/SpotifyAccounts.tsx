import { usePolled } from "@/hooks/usePolled";
import type { GetSpotifyUserResponse } from "@/pages/api/spotify/users";
import { Add } from "@mui/icons-material";
import { Alert, Box, Button, CircularProgress, Divider, Typography } from "@mui/material";
import { Fragment } from "react";
import SpotifyAccount from "./SpotifyAccount";

/** The connected Spotify accounts, and the button that connects one. */
export default function SpotifyAccounts({ onAdded }: { readonly onAdded: () => void }) {
    const { data: users, failed, reload } = usePolled<GetSpotifyUserResponse[]>('/api/spotify/users');

    // A later read that fails must leave the list, and a window open on it
    if (!users)
        return failed ?
            <Alert severity="error" action={<Button color="inherit" size="small" onClick={reload}>Try again</Button>}>
                The connected accounts could not be read
            </Alert> :
            <CircularProgress sx={{ mx: 'auto' }} />;

    return (
        <>
            {users.map(user => (
                <Fragment key={user.id}>
                    <Divider />
                    <SpotifyAccount user={user} onChanged={reload} onAdded={onAdded} />
                </Fragment>
            ))}
            <Divider />
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 20px' }}>
                <Button component="a" href="/api/spotify/login" startIcon={<Add />}>{users.length > 0 ? 'Connect another account' : 'Connect an account'}</Button>
                {users.length > 0 && <Typography variant="body2" sx={{ flex: '1 1 320px', color: 'text.secondary' }}>
                    Sign out of spotify.com first. Otherwise Spotify connects the same account again.
                </Typography>}
            </Box>
        </>
    );
}
