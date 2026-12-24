import { FileDownloadOutlined } from "@mui/icons-material";
import { Button } from "@mui/material";

type Props = {
    readonly type: 'spotify' | 'tidal'
    /** The songs' own ids */
    readonly ids: string[]
}

/** The songs' links on Spotify or Tidal, as a text file. */
export default function LinksDownload({ type, ids }: Props) {
    return (
        <form method="POST" action="/api/download" target="_blank">
            <input type="hidden" name="type" value={type} />
            <input type="hidden" name="tracks" value={ids} />
            <Button color="inherit" type="submit" startIcon={<FileDownloadOutlined />} sx={{ minHeight: 44 }}>{`Download ${type === 'tidal' ? 'Tidal' : 'Spotify'} links`}</Button>
        </form>
    );
}
