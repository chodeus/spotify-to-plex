import BSnackbarProvider from "@/components/BSnackbarProvider";
import ConfirmProvider from "@/components/ConfirmProvider/ConfirmProvider";
import TopBar from "@/components/TopBar";
import { Box, Typography } from "@mui/material";
import Head from "next/head";
import type { ReactNode } from "react";

import ErrorProvider from "../components/ErrorProvider/ErrorProvider";

type MainLayoutProps = {
    readonly children: ReactNode
    /** The browser tab's name, and the page's heading unless heading is false */
    readonly title: string
    readonly intro?: ReactNode
    readonly heading?: boolean
    /** False on the first start: before Plex is connected no other page works */
    readonly bar?: boolean
}

export default function MainLayout(props: MainLayoutProps) {
    const { children, title, intro, heading = true, bar = true } = props;

    return (
        <>
            <Head>
                <title>{`${title} - Playlists to Plex`}</title>
            </Head>
            <ErrorProvider  />
            <BSnackbarProvider  />
            <ConfirmProvider  />
            {!!bar && <TopBar />}
            <Box component="main" sx={{ maxWidth: 1200, mx: 'auto', px: { xs: 2, md: 3 }, pt: { xs: 2, md: 3.5 }, pb: { xs: 12, md: 5 }, overflowWrap: 'anywhere' }}>
                {!!heading && <Typography variant="h1">{title}</Typography>}
                {!!intro && <Typography variant="body1" sx={{ mt: 0.75, maxWidth: 680, color: 'text.secondary' }}>{intro}</Typography>}
                <Box sx={{ mt: heading ? 3 : 0 }}>{children}</Box>
            </Box>
        </>
    );
}
