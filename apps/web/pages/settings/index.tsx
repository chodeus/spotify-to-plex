import LidarrSettings from "@/components/LidarrSettings";
import PlexConnectionDialog from "@/components/PlexConnectionDialog";
import SlskdSettings from "@/components/SlskdSettings";
import MainLayout from "@/layouts/MainLayout";
import { Button, Paper, Typography } from '@mui/material';
import { NextPage } from "next";
import Link from "next/link";
import { useCallback, useState } from "react";

const boxStyle = { p: 2, mb: 2, bgcolor: 'action.hover' };

const Page: NextPage = () => {

    const [plexDialogOpen, setPlexDialogOpen] = useState(false);

    const onPlexServerClick = useCallback(() => {
        setPlexDialogOpen(true);
    }, []);

    const onPlexDialogClose = useCallback(() => {
        setPlexDialogOpen(false);
    }, []);

    return (
        <MainLayout title="Settings">
            <Paper elevation={0} sx={boxStyle}>
                <Typography variant="h6">Plex server</Typography>
                <Typography variant="body2" sx={{ mb: 2 }}>
                    The Plex server your playlists are made on.
                </Typography>
                <Button onClick={onPlexServerClick}>
                    Change the Plex server
                </Button>
            </Paper>
            <Paper elevation={0} sx={boxStyle}>
                <Typography variant="h6">Matching</Typography>
                <Typography variant="body2" sx={{ mb: 2 }}>
                    How a song from a playlist is matched with your Plex library.
                </Typography>
                <Button component={Link} href="/settings/matching">Matching settings</Button>
            </Paper>
            <Paper elevation={0} sx={boxStyle}>
                <LidarrSettings />
            </Paper>
            <Paper elevation={0} sx={boxStyle}>
                <SlskdSettings />
            </Paper>
            {!!plexDialogOpen && <PlexConnectionDialog onClose={onPlexDialogClose} />}
        </MainLayout>
    );
};

export default Page;
