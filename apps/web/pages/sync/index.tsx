import SyncTrigger from "@/components/SyncTrigger";
import MainLayout from "@/layouts/MainLayout";
import { Box, Button, Paper } from '@mui/material';
import { NextPage } from "next";
import Link from "next/link";

const Page: NextPage = () => {
    return (
        <MainLayout title="Sync">
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                <Button component={Link} href="/sync/logs">Logs</Button>
                <Button component={Link} href="/sync/musicbrainz">Not in MusicBrainz</Button>
            </Box>
            <Paper elevation={0} sx={{ p: 2, bgcolor: 'action.hover' }}>
                <SyncTrigger  />
            </Paper>
        </MainLayout>
    );
};

export default Page;
