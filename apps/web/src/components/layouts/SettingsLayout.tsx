import { SOURCE_URL } from "@/helpers/guideUrl";
import type { CardStatus } from "@/helpers/playlistCard";
import MainLayout from "@/layouts/MainLayout";
import { ChevronRight, OpenInNew } from "@mui/icons-material";
import { Box, Paper, type SxProps, type Theme, Typography } from "@mui/material";
import Link from "next/link";
import type { ReactNode } from "react";
import BackLink from "../BackLink";
import StatusLine from "../StatusLine";

const PAGES = [
    { title: 'Plex server', path: '/settings/plex' },
    { title: 'Matching', path: '/settings/matching' },
    { title: 'Text processing', path: '/settings/matching/text-processing', sub: true },
    { title: 'Search approaches', path: '/settings/matching/search-approaches', sub: true },
    { title: 'Match filters', path: '/settings/matching/match-filters', sub: true },
    { title: 'Test a song', path: '/settings/matching/test', sub: true },
    { title: 'Lidarr', path: '/settings/lidarr' },
    { title: 'SLSKD', path: '/settings/slskd' },
    { title: 'Notifications', path: '/settings/notifications' }
] as const;

// Beside the page on a wide screen; on a phone a list that takes its place
const navStyle: SxProps<Theme> = {
    flex: 'none',
    width: { xs: 'auto', md: 220 },
    borderStyle: 'solid',
    borderWidth: { xs: 1, md: 0 },
    borderColor: 'divider',
    borderRadius: { xs: 2, md: 0 },
    bgcolor: { xs: '#1f1f1f', md: 'transparent' },
    '& a + a': { borderTopWidth: { xs: 1, md: 0 } }
};

const linkStyle = (sub: boolean): SxProps<Theme> => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    boxSizing: 'border-box',
    minHeight: { xs: 53, md: 44 },
    mb: { md: 0.25 },
    pl: sub ? { xs: 4.25, md: 3.75 } : { xs: 2.25, md: 1.75 },
    pr: 1.75,
    border: 0,
    borderStyle: 'solid',
    borderColor: 'divider',
    borderRadius: { md: 0.75 },
    color: { xs: 'text.primary', md: sub ? 'text.secondary' : 'text.primary' },
    fontSize: { xs: 16, md: sub ? 15 : 16 },
    textDecoration: 'none',
    '&[aria-current]': { bgcolor: { md: '#2e270f' }, color: { md: 'primary.main' } }
});

type Props = {
    /** Without a page, only the list of them */
    readonly page?: (typeof PAGES)[number]['title']
    readonly about?: ReactNode
    readonly status?: CardStatus
    /** Beside the title */
    readonly action?: ReactNode
    readonly children?: ReactNode
}

/** A page of the settings beside the list of all of them. */
export default function SettingsLayout({ page, about, status, action, children }: Props) {
    return (
        <MainLayout title={page ?? 'Settings'} heading={false}>
            {!!page && <Box sx={{ display: { md: 'none' } }}><BackLink href="/settings">Settings</BackLink></Box>}
            <Typography variant="h1" sx={{ display: page ? { xs: 'none', md: 'block' } : 'block', mb: 3 }}>Settings</Typography>
            <Box sx={{ display: { md: 'flex' }, alignItems: 'flex-start', gap: 3 }}>
                <Box component="nav" aria-label="Settings" sx={{ ...navStyle, display: page ? { xs: 'none', md: 'block' } : 'block' }}>
                    {PAGES.map(({ title, path, ...rest }) => (
                        <Box key={path} component={Link} href={path} aria-current={title === page ? 'page' : undefined} sx={linkStyle('sub' in rest)}>
                            {title}
                            <ChevronRight sx={{ display: { md: 'none' }, color: 'text.secondary' }} />
                        </Box>
                    ))}
                    <Box component="a" href={SOURCE_URL} target="_blank" rel="noreferrer" sx={linkStyle(false)}>
                        Source code
                        <OpenInNew sx={{ color: 'text.secondary', fontSize: 20 }} />
                    </Box>
                </Box>
                {!!page &&
                    <Paper variant="outlined" component="section" sx={{ flex: 1, minWidth: 0, p: { xs: 2, md: 3 } }}>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px 20px', mb: 2.75, color: 'text.secondary', fontSize: 15 }}>
                            <Typography component="h2" sx={{ color: 'text.primary', fontSize: 22, fontWeight: 500, lineHeight: 1.25 }}>{page}</Typography>
                            {!!status && <StatusLine status={status} />}
                            {action}
                            {!!about && <Box sx={{ flexBasis: '100%' }}>{about}</Box>}
                        </Box>
                        {children}
                    </Paper>
                }
            </Box>
        </MainLayout>
    );
}
