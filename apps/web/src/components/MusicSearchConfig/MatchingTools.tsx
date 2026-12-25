import { confirm } from '@/components/ConfirmProvider/ConfirmProvider';
import { errorBoundary } from '@/helpers/errors/errorBoundary';
import { FileDownloadOutlined, FileUploadOutlined, Undo } from '@mui/icons-material';
import { Box, Button } from '@mui/material';
import axios from 'axios';
import { enqueueSnackbar } from 'notistack';
import { type ChangeEvent, useCallback, useState } from 'react';
import ImportMatchingDialog from './ImportMatchingDialog';

const API = '/api/plex/music-search-config';

async function readPart(part: string) {
    const { data } = await axios.get<unknown>(`${API}/${part}`);

    return data;
}

type Props = {
    /** The saved settings are other ones now */
    readonly onReplaced: () => void
}

/** Saves all matching settings to a file, loads such a file, and goes back to the defaults. */
export default function MatchingTools({ onReplaced }: Props) {
    const [imported, setImported] = useState<string>();
    const onImportClose = useCallback(() => setImported(undefined), []);

    const onExport = useCallback(() => {
        errorBoundary(async () => {
            const [matchFilters, textProcessing, searchApproaches] = await Promise.all(['match-filters', 'text-processing', 'search-approaches'].map(readPart));
            const exportedAt = new Date().toISOString();
            const url = URL.createObjectURL(new Blob([JSON.stringify({ matchFilters, textProcessing, searchApproaches, exportedAt, version: '2.0.0' }, null, 2)], { type: 'application/json' }));
            const link = Object.assign(document.createElement('a'), { href: url, download: `music-search-config-${exportedAt.slice(0, 10)}.json` });
            link.click();
            // Safari reads the file only some time after the click
            setTimeout(() => URL.revokeObjectURL(url), 40_000);
        });
    }, []);

    const onFile = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        // Else the same file, corrected, could not be picked again
        e.target.value = '';
        errorBoundary(async () => setImported(await file?.text()));
    }, []);

    const onReset = useCallback(() => {
        errorBoundary(async () => {
            await confirm({ title: 'Reset all matching settings?', content: 'Text processing, search approaches and match filters go back to the defaults. Your own are lost: export them first to keep them.', confirmationText: 'Reset' });
            await axios.post(`${API}/reset`);
            onReplaced();
            enqueueSnackbar('The matching settings are the defaults again');
        });
    }, [onReplaced]);

    return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Button startIcon={<FileDownloadOutlined />} onClick={onExport}>Export</Button>
            <Button component="label" startIcon={<FileUploadOutlined />}>
                Import
                <input type="file" accept=".json,application/json" hidden onChange={onFile} />
            </Button>
            <Button color="error" startIcon={<Undo />} onClick={onReset}>
                Reset all to defaults
            </Button>
            {imported !== undefined && <ImportMatchingDialog text={imported} onClose={onImportClose} onImported={onReplaced} />}
        </Box>
    );
}
