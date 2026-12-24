import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { changedSettings, intervalProblem, type ItemSettings, sharedSettings, typed } from "@/helpers/itemSettings";
import { PLEX_TARGETS } from "@spotify-to-plex/shared-types/spotify/PlexTargets";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import { Close } from "@mui/icons-material";
import { Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, IconButton, Radio, RadioGroup, TextField, Typography } from "@mui/material";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { type ChangeEvent, type FormEvent, type MouseEvent, useCallback, useMemo, useState } from "react";

type Props = {
    readonly items: SavedItem[]
    readonly labels: string[]
    readonly onClose: () => void
    readonly onSaved: () => void
}

const KINDS: Record<SavedItem['type'], string> = { 'spotify-playlist': 'Playlist', 'spotify-album': 'Album', 'plex-media': 'Plex item' };
const DIFFERS = 'Differs between them';
const TARGETS: Record<NonNullable<ItemSettings['plex_target']>, { name: string; about?: string }> = {
    playlist: { name: 'Playlist' },
    collection: { name: 'Collection', about: 'Belongs to the music library, not to one Plex user. Lists its songs by title.' },
    both: { name: 'Playlist and collection' }
};

function Labelled({ name, about }: { readonly name: string; readonly about?: string }) {
    return (
        <>
            {name}
            {!!about && <Typography variant="body2" color="textSecondary">{about}</Typography>}
        </>
    );
}

type SyncFieldsProps = {
    readonly settings: ItemSettings
    readonly before: ItemSettings
    readonly playlists: boolean
    readonly daysProblem?: string
    readonly change: (changed: ItemSettings) => void
}

function SyncFields({ settings, before, playlists, daysProblem, change }: SyncFieldsProps) {
    const onSyncChange = useCallback((e: ChangeEvent<HTMLInputElement>) => change({ sync: e.target.checked }), [change]);
    const onDaysChange = useCallback((e: ChangeEvent<HTMLInputElement>) => change({ sync_interval: typed(before.sync_interval, e.target.value) }), [before, change]);
    const onTargetChange = useCallback((e: ChangeEvent<HTMLInputElement>) => change({ plex_target: PLEX_TARGETS.find(target => target === e.target.value) }), [change]);

    return (
        <>
            <Divider />
            <FormControlLabel control={<Checkbox checked={!!settings.sync} indeterminate={settings.sync===undefined} onChange={onSyncChange} />} label={<Labelled name="Keep it in sync" about={playlists ? 'Reads the playlist again and changes the one in Plex.' : 'Reads it again and looks for its songs in Plex.'} />} />
            {settings.sync !== false &&
                <TextField
                    label="Every how many days?"
                    placeholder={settings.sync_interval === undefined ? DIFFERS : undefined}
                    error={!!daysProblem}
                    helperText={daysProblem}
                    value={settings.sync_interval ?? ''}
                    onChange={onDaysChange}
                    slotProps={{ htmlInput: { inputMode: 'numeric' }, inputLabel: { shrink: true } }}
                    sx={{ maxWidth: 240 }} />
            }
            {settings.sync !== false && !!playlists &&
                <Box>
                    <Typography id="plex-target">Create in Plex as</Typography>
                    <RadioGroup aria-labelledby="plex-target" value={settings.plex_target ?? ''} onChange={onTargetChange}>
                        {PLEX_TARGETS.map(target => <FormControlLabel key={target} value={target} control={<Radio />} label={<Labelled {...TARGETS[target]} />} />)}
                    </RadioGroup>
                </Box>
            }
        </>
    );
}

export default function ItemSettingsDialog(props: Props) {
    const { items, labels, onClose, onSaved } = props;
    // Read once, as the dialog opens: a reload of the list behind it must not undo an edit
    const [before] = useState(() => sharedSettings(items));
    const [settings, setSettings] = useState(before);
    const [saving, setSaving] = useState(false);
    const [first] = items;
    const single = items.length === 1 ? first : undefined;
    const changes = useMemo(() => changedSettings(before, settings), [before, settings]);
    const daysProblem = intervalProblem(changes.sync_interval);
    // No sync reads a Plex item, and the albums sync makes nothing in Plex
    const syncable = items.every(item => item.type !== 'plex-media');
    const playlists = items.every(item => item.type === 'spotify-playlist');
    const mixed = !syncable && items.some(item => item.type !== 'plex-media');

    const change = useCallback((changed: ItemSettings) => setSettings(current => ({ ...current, ...changed })), []);
    const onLabelChange = useCallback((e: ChangeEvent<HTMLInputElement>) => change({ label: typed(before.label, e.target.value) }), [before, change]);
    const onLabelClick = useCallback((e: MouseEvent<HTMLElement>) => change({ label: e.currentTarget.dataset.label }), [change]);

    const onSubmit = useCallback((e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        errorBoundary(async () => {
            await axios.put('/api/saved-items', { ids: items.map(item => item.id), ...changes });
            enqueueSnackbar('Changes saved');
            onSaved();
        }, () => setSaving(false));
    }, [changes, items, onSaved]);

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                {single ? `${KINDS[single.type]} settings` : `Settings for ${items.length} items`}
                <IconButton aria-label="Close" onClick={onClose}><Close /></IconButton>
            </DialogTitle>
            <Box component="form" noValidate onSubmit={onSubmit} sx={{ display: 'contents' }}>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, overflowWrap: 'anywhere' }}>
                    <Typography color="textSecondary">{single ? `For ${single.title}.` : `A change applies to all ${items.length}. What you leave alone stays as it is on each.`}</Typography>
                    <TextField label="Group" placeholder={settings.label === undefined ? DIFFERS : 'No group'} helperText="Shown together on the Playlists page. Home Assistant (MQTT) only gets items that have a group." value={settings.label ?? ''} onChange={onLabelChange} slotProps={{ inputLabel: { shrink: true } }} />
                    {(labels.length > 0 || before.label === undefined) &&
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                            {before.label === undefined && <Chip variant="outlined" data-label="" onClick={onLabelClick} label="No group" />}
                            {labels.map(label => <Chip key={label} variant="outlined" data-label={label} onClick={onLabelClick} label={label} />)}
                        </Box>
                    }
                    {!!mixed && <Typography color="textSecondary">
                        To change the sync, leave the Plex items out of the selection.
                    </Typography>}
                    {!!syncable && <SyncFields settings={settings} before={before} playlists={playlists} daysProblem={daysProblem} change={change} />}
                </DialogContent>
                <DialogActions sx={{ justifyContent: 'flex-start', px: 3, pb: 2.5 }}>
                    <Button type="submit" variant="contained" loading={saving} disabled={!!daysProblem}>Save</Button>
                    <Button onClick={onClose}>Cancel</Button>
                </DialogActions>
            </Box>
        </Dialog>
    );
}
