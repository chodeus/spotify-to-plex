import { useIntegration } from "@/hooks/useIntegration";
import { type LidarrProfile, useLidarrProfiles } from "@/hooks/useLidarrProfiles";
import type { LidarrSettings as Settings } from "@spotify-to-plex/plex-config/types/LidarrSettings";
import { Box, MenuItem, TextField, type TextFieldProps, Typography } from "@mui/material";
import { useCallback } from "react";
import Choice from "./Choice";
import IntegrationForm from "./IntegrationForm";

const shrink = { shrink: true };

const EDITION = [
    'Selects the release that Spotify has, and stops Lidarr importing any other edition. SLSKD, Deezer and Tidal often carry another edition, which Lidarr then refuses with “Album release not requested”.',
    'While this is off, an album that was pinned to Spotify’s edition earlier is freed when it is next sent, once Lidarr reports that it has no files. Another release that you picked by hand in Lidarr stays pinned.',
    'A different recording, such as a remix that MusicBrainz files under the original single, is always pinned. It is not searched while Lidarr cannot pin it.',
    'Lidarr holds one release per album. Once it is pinned, other Spotify albums of that album are not searched. What Lidarr cannot pin is listed under Not in MusicBrainz, with what to do.'
];

function ProfileField({ profiles, value, ...field }: TextFieldProps & { readonly profiles?: LidarrProfile[]; readonly value: number }) {
    return (
        <TextField select value={value} disabled={!profiles} helperText={profiles ? undefined : 'The list fills when Lidarr answers.'} slotProps={{ inputLabel: shrink }} {...field}>
            {!profiles?.some(({ id }) => id === value) && <MenuItem value={value}>{profiles ? `Profile ${value}, not in Lidarr` : `Profile ${value}`}</MenuItem>}
            {profiles?.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        </TextField>
    );
}

/** Where missing albums go, and how Lidarr takes them. */
export default function LidarrSettings() {
    const lidarr = useIntegration<Settings>('lidarr');
    const { settings, hasKey, onField, onTest } = lidarr;
    const { profiles, problem, reload } = useLidarrProfiles(settings?.enabled && hasKey ? settings.url : '');
    const onTestAll = useCallback(() => {
        onTest();
        reload();
    }, [onTest, reload]);

    return (
        <IntegrationForm page="Lidarr" sends="albums" about="Albums from your playlists that Plex does not have." integration={{ ...lidarr, onTest: onTestAll }} onEnabledChange={onField('enabled')} problem={problem}>
            {!!settings && <>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 2.5 }}>
                    <TextField label="Lidarr address" type="url" placeholder="http://192.168.1.100:8686" value={settings.url} onChange={onField('url')} slotProps={{ inputLabel: shrink, htmlInput: { required: true } }} />
                    <TextField label="Root folder" placeholder="/library/lidarr/music" helperText="The folder in Lidarr where music goes." value={settings.root_folder_path} onChange={onField('root_folder_path')} slotProps={{ inputLabel: shrink, htmlInput: { required: true } }} />
                    <ProfileField label="Quality profile" profiles={profiles?.qualityProfiles} value={settings.quality_profile_id} onChange={onField('quality_profile_id')} />
                    <ProfileField label="Metadata profile" profiles={profiles?.metadataProfiles} value={settings.metadata_profile_id} onChange={onField('metadata_profile_id')} />
                </Box>
                <Choice name="Run with the nightly sync" about="Sync now runs it too. When this is off, start it with Run under Sync." checked={settings.auto_sync} onChange={onField('auto_sync')} />
                <Box>
                    <Choice name="Only accept Spotify's edition" about="Leave this off unless your downloads come from the same source as Spotify's edition." checked={!!settings.pin_spotify_release} onChange={onField('pin_spotify_release')} />
                    <Box component="details" sx={{ pl: 4, '& summary': { width: 'fit-content', color: 'primary.main', cursor: 'pointer', fontSize: 15 } }}>
                        <summary>How this works</summary>
                        {EDITION.map(text => <Typography key={text} variant="body2" color="textSecondary" sx={{ mt: 1 }}>{text}</Typography>)}
                    </Box>
                </Box>
            </>}
        </IntegrationForm>
    );
}
