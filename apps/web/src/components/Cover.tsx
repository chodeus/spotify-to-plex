import { QueueMusic } from "@mui/icons-material";
import { Box } from "@mui/material";

type Size = number | { xs: number; md: number };

type Props = {
    readonly src?: string
    readonly size: Size
}

/** A playlist's or album's picture, or a mark in its place. */
export default function Cover({ src, size }: Props) {
    const frame = { width: size, height: size, flex: 'none', borderRadius: 1 };
    if (src)
        return <Box component="img" src={src} alt="" sx={{ ...frame, objectFit: 'cover' }} />;

    return <Box sx={{ ...frame, display: 'grid', placeItems: 'center', bgcolor: '#2b2b2b', color: 'text.secondary' }}><QueueMusic /></Box>;
}
