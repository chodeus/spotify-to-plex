import { errorBoundary } from "@/helpers/errors/errorBoundary";
import { getErrorMessage } from "@/helpers/errors/getErrorMessage";
import { SECTIONS, sectionOf } from "@/helpers/navigation";
import { PlayArrowOutlined, QueueMusic, Sync, Tune, WarningAmber } from "@mui/icons-material";
import { Box, Button, GlobalStyles, type SxProps, type Theme } from "@mui/material";
import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/router";
import { enqueueSnackbar } from "notistack";
import { useCallback, useEffect, useState } from "react";

const ICONS: Record<(typeof SECTIONS)[number]['label'], typeof Sync> = { Playlists: PlayArrowOutlined, Sources: QueueMusic, Sync, Settings: Tune };

const HEIGHT = 60;
const STATUS_EVERY_MS = 30_000;
const BAR = '#1b1b1b';
const FROM_MD = { xs: 'none', md: 'inline' };

// One list of links: along the top on a wide screen, fixed to the bottom on a phone
const navStyle: SxProps<Theme> = {
    display: 'flex',
    flex: 1,
    position: { xs: 'fixed', md: 'static' },
    inset: 'auto 0 0',
    zIndex: 'appBar',
    bgcolor: BAR,
    borderTopStyle: 'solid',
    borderTopWidth: { xs: 1, md: 0 },
    borderColor: 'divider'
};

const linkStyle: SxProps<Theme> = {
    display: 'flex',
    flexDirection: { xs: 'column', md: 'row' },
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0.25,
    flex: { xs: 1, md: 'none' },
    height: HEIGHT,
    px: { xs: 0, md: 1.75 },
    boxSizing: 'border-box',
    borderBlock: { md: '3px solid transparent' },
    color: 'text.secondary',
    fontSize: { xs: 13, md: 15 },
    textDecoration: 'none',
    '&[aria-current]': { color: 'primary.main', fontWeight: 500, borderBottomColor: { md: 'primary.main' } }
};

// Messages sit above the phone's bottom bar, not over it
const messagesAboveNav = (theme: Theme) => ({ [theme.breakpoints.down('md')]: { '.notistack-SnackbarContainer': { marginBottom: HEIGHT } } });

// Each page draws its own bar: starting from the last answer keeps the warning from blinking on every page change
let lastProblem: string | undefined;

export default function TopBar() {
    const { pathname } = useRouter();
    const section = sectionOf(pathname);

    const [problem, setProblem] = useState(lastProblem);
    const [starting, setStarting] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const show = (next?: string) => {
            lastProblem = next;
            setProblem(next);
        };
        const load = () => {
            errorBoundary(async () => {
                const { data } = await axios.get<{ problem?: string }>('/api/sync/status', { signal: controller.signal, timeout: STATUS_EVERY_MS / 2 });
                show(data.problem);
            }, (error: unknown) => {
                if (!axios.isCancel(error))
                    show('Sync status unknown');
            }, true);
        };

        load();
        const timer = setInterval(load, STATUS_EVERY_MS);

        return () => {
            clearInterval(timer);
            controller.abort();
        };
    }, []);

    const onSyncClick = useCallback(() => {
        setStarting(true);
        errorBoundary(async () => {
            await axios.post('/api/sync/all');
            setStarting(false);
            enqueueSnackbar('Sync started. It runs in the background.', { variant: 'success' });
        }, (error: unknown) => {
            setStarting(false);
            enqueueSnackbar(`Sync not started. ${getErrorMessage(error)}`, { variant: 'error', autoHideDuration: 8000 });
        }, true);
    }, []);

    return (
        <Box component="header" sx={{ bgcolor: BAR, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 3.5, maxWidth: 1200, minHeight: HEIGHT, mx: 'auto', px: { xs: 2, md: 3 } }}>
                <GlobalStyles styles={messagesAboveNav} />
                <Box component={Link} href="/" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, color: 'text.primary', fontSize: 17, fontWeight: 500, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                    <img src="/img/logo.png" alt="" width={34} height={34} />
                    Playlists to Plex
                </Box>
                <Box component="nav" aria-label="Main" sx={navStyle}>
                    {SECTIONS.map(({ label, path }) => {
                        const Icon = ICONS[label];

                        return (
                            <Box key={path} component={Link} href={path} aria-current={label === section.label ? 'page' : undefined} sx={linkStyle}>
                                <Icon sx={{ display: { md: 'none' }, fontSize: 22 }} />
                                {label}
                            </Box>
                        );
                    })}
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0, md: 1.75 }, ml: 'auto' }}>
                    {!!problem &&
                        <Box component={Link} href="/sync/logs" aria-label={problem} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75, minWidth: 44, minHeight: 44, color: 'error.light', fontSize: 14 }}>
                            <WarningAmber sx={{ fontSize: 18 }} />
                            <Box component="span" sx={{ display: FROM_MD }}>{problem}</Box>
                        </Box>
                    }
                    <Button aria-label="Sync now" loading={starting} onClick={onSyncClick} variant="contained" sx={{ minWidth: 44, minHeight: 44, px: { xs: 0, md: 2 } }}>
                        <Sync sx={{ fontSize: 20 }} />
                        <Box component="span" sx={{ display: FROM_MD, ml: 1 }}>Sync now</Box>
                    </Button>
                </Box>
            </Box>
        </Box>
    );
}
