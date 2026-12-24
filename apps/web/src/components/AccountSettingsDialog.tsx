import { errorBoundary } from "@/helpers/errors/errorBoundary";
import type { GetPlexHomeUsersResponse } from "@/pages/api/plex/home-users";
import type { GetSpotifyUserResponse } from "@/pages/api/spotify/users";
import { addsRecentlyPlayed } from "@spotify-to-plex/shared-utils/spotify/addsRecentlyPlayed";
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, FormControlLabel, MenuItem, TextField, Typography } from "@mui/material";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useState } from "react";
import DialogHeading from "./DialogHeading";
import Labelled from "./Labelled";

type Props = {
    readonly user: GetSpotifyUserResponse
    readonly onClose: () => void
    readonly onSaved: (users: GetSpotifyUserResponse[]) => void
}

export default function AccountSettingsDialog({ user, onClose, onSaved }: Props) {
    const { id, name, label = '', plex_home_user: savedUser } = user;
    const [recent, setRecent] = useState(() => addsRecentlyPlayed(user));
    const [group, setGroup] = useState(label);
    // '' is the Plex owner's account
    const [plexUser, setPlexUser] = useState(savedUser?.uuid ?? '');
    const [homeUsers, setHomeUsers] = useState<GetPlexHomeUsersResponse>();
    const [failed, setFailed] = useState(false);
    const [saving, setSaving] = useState(false);

    const onRecentChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setRecent(e.target.checked), []);
    const onGroupChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setGroup(e.target.value), []);
    const onPlexUserChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setPlexUser(e.target.value), []);

    useEffect(() => {
        const controller = new AbortController();
        errorBoundary(async () => {
            const { data } = await axios.get<GetPlexHomeUsersResponse>('/api/plex/home-users', { signal: controller.signal });
            setHomeUsers(data);
        }, (error: unknown) => {
            if (!axios.isCancel(error))
                setFailed(true);
        }, true);

        return () => controller.abort();
    }, []);

    const onSubmit = useCallback((e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        errorBoundary(async () => {
            const { data } = await axios.put<GetSpotifyUserResponse[]>('/api/spotify/users', {
                id,
                sync: recent,
                recent_context: recent,
                label: group.trim(),
                // Only when changed: checking it needs plex.tv, which must not block saving the rest
                ...((savedUser?.uuid ?? '') === plexUser ? {} : { plex_home_user: plexUser || null })
            });
            enqueueSnackbar('Changes saved');
            onSaved(data);
        }, () => setSaving(false));
    }, [group, id, onSaved, plexUser, recent, savedUser]);

    const others = homeUsers?.filter(({ admin }) => !admin) ?? [];

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogHeading onClose={onClose}>{`Sync settings for ${name}`}</DialogHeading>
            <Box component="form" onSubmit={onSubmit} sx={{ display: 'contents' }}>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, overflowWrap: 'anywhere' }}>
                    <FormControlLabel control={<Checkbox checked={recent} onChange={onRecentChange} />} label={<Labelled name="Recently played" about="Each night, adds the playlists and albums that you played lately in Spotify, set to sync every day." />} />
                    <TextField label="Group for new playlists" helperText="What is added from this account goes in this group." value={group} onChange={onGroupChange} slotProps={{ inputLabel: { shrink: true } }} />
                    <Box>
                        <TextField
                            select
                            fullWidth
                            label="Plex user"
                            value={plexUser}
                            onChange={onPlexUserChange}
                            disabled={!homeUsers && !failed}
                            error={failed}
                            helperText={failed ? 'The other Plex users could not be loaded.' : undefined}
                            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
                            <MenuItem value="">Plex owner</MenuItem>
                            {!!savedUser && !others.some(({ uuid }) => uuid === savedUser.uuid) && <MenuItem value={savedUser.uuid}>{savedUser.title}</MenuItem>}
                            {others.map(({ uuid, title, pickable }) => <MenuItem key={uuid} value={uuid} disabled={!pickable}>{pickable ? title : `${title} (has a PIN)`}</MenuItem>)}
                        </TextField>
                        <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
                            Playlists from this account are made for this Plex user. If you change it, the next sync makes new copies there, and the old ones stay. Users with a PIN cannot be picked.
                        </Typography>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ justifyContent: 'flex-start', px: 3, pb: 2.5 }}>
                    <Button type="submit" variant="contained" loading={saving}>Save</Button>
                    <Button onClick={onClose}>Cancel</Button>
                </DialogActions>
            </Box>
        </Dialog>
    );
}
