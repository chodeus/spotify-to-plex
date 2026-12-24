import { Close } from "@mui/icons-material";
import { DialogTitle, IconButton } from "@mui/material";
import type { ReactNode } from "react";

type Props = {
    readonly children: ReactNode
    readonly onClose: () => void
}

/** A dialog's title, with the button that closes it. */
export default function DialogHeading({ children, onClose }: Props) {
    return (
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', overflowWrap: 'anywhere' }}>
            {children}
            <IconButton aria-label="Close" onClick={onClose}><Close /></IconButton>
        </DialogTitle>
    );
}
