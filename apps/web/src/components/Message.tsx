import { Alert, AlertTitle, Box, Button } from "@mui/material";
import type { ReactNode } from "react";

type Props = {
    readonly severity: 'error' | 'warning' | 'info' | 'success'
    readonly title: string
    readonly children?: ReactNode
    readonly action?: {
        readonly label: string
        /** What the button says on a phone, where the title then stands alone */
        readonly short?: string
        readonly icon?: ReactNode
        readonly onClick?: () => void
        /** Opens in a new tab */
        readonly href?: string
    }
}

/** A title, the text under it, and the button for what to do about it. */
export default function Message({ severity, title, children, action }: Props) {
    const { label = '', short = '', icon, href, onClick } = action ?? {};
    const wide = short ? { display: { xs: 'none', md: 'block' } } : undefined;
    // On a phone, a button beside the whole text would leave the text too little room
    const below = !!action && !short && !!children;
    const phone = below ? { wrap: 'wrap', text: '1 1 calc(100% - 50px)', left: 4.25, gap: 0 } : { wrap: 'nowrap', text: 1, left: 'auto', gap: 2 };

    return (
        <Alert
            severity={severity}
            action={action ? <Button color="inherit" aria-label={label} startIcon={icon} onClick={onClick} {...href && { href, target: '_blank', rel: 'noopener noreferrer' }} sx={{ minHeight: 44 }}><Box component="span" sx={wide}>{label}</Box>{!!short && <Box component="span" sx={{ display: { md: 'none' } }}>{short}</Box>}</Button> : undefined}
            sx={{
                flex: { xs: '1 1 100%', md: '1 1 460px' },
                flexWrap: { xs: phone.wrap, md: 'nowrap' },
                minWidth: 0,
                boxSizing: 'border-box',
                '& .MuiAlert-message': { flex: { xs: phone.text, md: 1 }, overflowWrap: 'anywhere' },
                '& .MuiAlert-action': { ml: { xs: phone.left, md: 'auto' }, pl: { xs: phone.gap, md: 2 }, mr: { xs: 0, md: -1 } }
            }}>
            <AlertTitle sx={{ mb: children ? undefined : 0 }}>{title}</AlertTitle>
            {!!children && <Box sx={wide}>{children}</Box>}
        </Alert>
    );
}
