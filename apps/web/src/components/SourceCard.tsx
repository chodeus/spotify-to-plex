import { type CardStatus, SOURCE_NAMES } from "@/helpers/playlistCard";
import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Box, Typography } from "@mui/material";
import type { ReactNode } from "react";
import SourceLogo from "./SourceLogo";
import StatusLine from "./StatusLine";

type Props = {
    readonly source: Source
    readonly status?: CardStatus
    readonly about: string
    /** Beside the name */
    readonly action?: ReactNode
    readonly children: ReactNode
}

/** One service that playlists come from. */
export default function SourceCard({ source, status, about, action, children }: Props) {
    return (
        <Box component="article" sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, p: 2.5, bgcolor: '#1f1f1f', border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.75 }}>
                <SourceLogo source={source} size={40} decorative />
                <Box sx={{ flex: '1 1 200px', minWidth: 0, fontSize: 14, color: 'text.secondary' }}>
                    <Typography component="h2" sx={{ color: 'text.primary', fontSize: 20, fontWeight: 500, lineHeight: 1.25 }}>{SOURCE_NAMES[source]}</Typography>
                    {!!status && <StatusLine status={status} />}
                </Box>
                {action}
            </Box>
            <Typography sx={{ maxWidth: 700, color: 'text.secondary' }}>{about}</Typography>
            {children}
        </Box>
    );
}
