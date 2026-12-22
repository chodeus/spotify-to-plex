import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Button } from "@mui/material";

type Props = {
    readonly source: Source
    readonly ids: string[]
}

/** The Spotify links of these track ids as a download; nothing for another source's tracks, which have none. */
export default function SpotifyLinksDownload(props: Props) {
    const { source, ids } = props;
    if (source !== 'spotify')
        return null;

    return (
        <form method="POST" action="/api/download" target="_blank" >
            <input type="hidden" name="type" value="spotify" />
            <input type="hidden" name="tracks" value={ids} />
            <Button variant="outlined" type="submit">
                Download Spotify links
            </Button>
        </form>
    );
}
