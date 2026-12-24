import LatestResults from "@/components/LatestResults";
import SyncParts from "@/components/SyncParts";
import MainLayout from "@/layouts/MainLayout";
import { Box, Button } from "@mui/material";
import type { NextPage } from "next";
import Link from "next/link";

const Page: NextPage = () => (
    <MainLayout title="Sync" intro="Automatic syncs run each night. Press “Sync now” to run them all now, or run one part here.">
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 3 }}>
            <Box sx={{ flex: '1 1 560px', minWidth: 0 }}><SyncParts /></Box>
            <Box sx={{ flex: '1 1 400px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <LatestResults />
                <Button component={Link} href="/sync/musicbrainz" sx={{ alignSelf: 'flex-start' }}>Not in MusicBrainz</Button>
            </Box>
        </Box>
    </MainLayout>
);

export default Page;
