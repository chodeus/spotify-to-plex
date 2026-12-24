import { ChevronLeft } from "@mui/icons-material";
import { Link as MuiLink } from "@mui/material";
import Link from "next/link";

type Props = {
    readonly href: string
    readonly children: string
}

/** The way back to the page above this one. */
export default function BackLink({ href, children }: Props) {
    return (
        <MuiLink component={Link} href={href} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, minHeight: 32, mb: 2, fontSize: 15 }}>
            <ChevronLeft sx={{ fontSize: 20 }} />
            {children}
        </MuiLink>
    );
}
