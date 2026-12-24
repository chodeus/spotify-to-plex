import { useIntegration } from "@/hooks/useIntegration";
import type { SlskdSettings as Settings } from "@spotify-to-plex/plex-config/types/SlskdSettings";
import { Box, TextField } from "@mui/material";
import { useCallback } from "react";
import Choice from "./Choice";
import FileTypes from "./FileTypes";
import IntegrationForm from "./IntegrationForm";

const shrink = { shrink: true };

const NUMBERS = [
    { field: 'download_attempts', label: 'Download attempts', about: 'How many files to try.' },
    { field: 'search_timeout', label: 'Search time (seconds)', about: 'How long to wait for results.' },
    { field: 'max_results', label: 'Most results', about: 'For each search approach.' }
] as const;

/** Where missing songs go, and which files SLSKD may fetch. */
export default function SlskdSettings() {
    const slskd = useIntegration<Settings>('slskd');
    const { settings, change, onField } = slskd;
    const onTypesChange = useCallback((types: string[]) => change({ allowed_extensions: types }), [change]);

    return (
        <IntegrationForm page="SLSKD" sends="songs" about="Downloads songs that Plex does not have from Soulseek." integration={slskd} onEnabledChange={onField('enabled')}>
            {!!settings && <>
                <TextField
                    label="SLSKD address"
                    type="url"
                    placeholder="http://192.168.1.100:5030"
                    value={settings.url}
                    onChange={onField('url')}
                    slotProps={{ inputLabel: shrink, htmlInput: { required: true } }}
                    sx={{ maxWidth: 460 }} />
                <FileTypes types={settings.allowed_extensions} onChange={onTypesChange} />
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 2.5 }}>
                    {NUMBERS.map(({ field, label, about }) => (
                        <TextField
                            key={field}
                            type="number"
                            label={label}
                            helperText={about}
                            value={Number.isNaN(settings[field]) ? '' : settings[field]}
                            onChange={onField(field)}
                            slotProps={{ inputLabel: shrink, htmlInput: { required: true, min: 1, step: 1 } }} />
                    ))}
                </Box>
                <Choice name="Run with the nightly sync" about="Sync now runs it too. When this is off, start it with Run under Sync." checked={settings.auto_sync} onChange={onField('auto_sync')} />
            </>}
        </IntegrationForm>
    );
}
