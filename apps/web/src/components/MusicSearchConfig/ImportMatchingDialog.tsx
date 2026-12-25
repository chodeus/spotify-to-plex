import { errorBoundary } from '@/helpers/errors/errorBoundary';
import { importedParts } from '@/helpers/importedParts';
import { Alert, AlertTitle, Button, Dialog, DialogActions, DialogContent, TextField } from '@mui/material';
import axios from 'axios';
import { enqueueSnackbar } from 'notistack';
import { type ChangeEvent, useCallback, useState } from 'react';
import DialogHeading from '../DialogHeading';

const MONO = { fontFamily: 'Monaco, Consolas, "Courier New", monospace', fontSize: 14 };

type Props = {
    /** What the picked file holds */
    readonly text: string
    readonly onClose: () => void
    readonly onImported: () => void
}

/** Shows the matching settings of a file before they replace the saved ones. */
export default function ImportMatchingDialog({ text, onClose, onImported }: Props) {
    const [json, setJson] = useState(text);
    const [saving, setSaving] = useState(false);
    const parts = importedParts(json);
    const onJsonChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setJson(e.target.value), []);

    const onImport = useCallback(() => {
        setSaving(true);
        errorBoundary(async () => {
            await axios.post('/api/plex/music-search-config/import', JSON.parse(json));
            onImported();
            enqueueSnackbar('Matching settings imported');
            onClose();
        }, () => setSaving(false));
    }, [json, onClose, onImported]);

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogHeading onClose={onClose}>
                Import matching settings
            </DialogHeading>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {parts
                    ? <Alert severity="warning">
                        <AlertTitle>
                            This replaces your current settings
                        </AlertTitle>
                        {parts}.
                    </Alert>
                    : <Alert severity="error">
                        <AlertTitle>
                            There is nothing to import
                        </AlertTitle>
                        This is not a file that Export made.
                    </Alert>}
                <TextField multiline minRows={5} maxRows={15} value={json} onChange={onJsonChange} slotProps={{ htmlInput: { 'aria-label': 'Settings as JSON', spellCheck: false, sx: MONO } }} />
            </DialogContent>
            <DialogActions sx={{ justifyContent: 'flex-start', px: 3, pb: 2.5 }}>
                <Button variant="contained" loading={saving} disabled={!parts} onClick={onImport}>Import</Button>
                <Button onClick={onClose}>Cancel</Button>
            </DialogActions>
        </Dialog>
    );
}
