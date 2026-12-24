import LatestResults from "@/components/LatestResults";
import NotInMusicBrainz from "@/components/NotInMusicBrainz";
import SyncParts from "@/components/SyncParts";
import MainLayout from "@/layouts/MainLayout";
import { Box } from "@mui/material";
import type { NextPage } from "next";

const Page: NextPage = () => (
    <MainLayout title="Sync" intro="Automatic syncs run each night. Press “Sync now” to run them all now, or run one part here.">
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 3 }}>
            <Box sx={{ flex: '1 1 560px', minWidth: 0 }}><SyncParts /></Box>
            <Box sx={{ flex: '1 1 400px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <LatestResults />
                <NotInMusicBrainz />
            </Box>
        </Box>
    </MainLayout>
);

export default Page;
