import { Box } from "@mui/material";
import type { ReactNode } from "react";

type Props = {
    readonly summary: string
    readonly children: ReactNode
}

/** Text that opens under one line. */
export default function Details({ summary, children }: Props) {
    return (
        <Box component="details" sx={{ '& summary': { width: 'fit-content', color: 'primary.main', cursor: 'pointer', fontSize: 15 } }}>
            <summary>{summary}</summary>
            {children}
        </Box>
    );
}
