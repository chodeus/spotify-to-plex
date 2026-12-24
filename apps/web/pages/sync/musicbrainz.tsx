import UnmappedAlbums from "@/components/UnmappedAlbums";
import MainLayout from "@/layouts/MainLayout";
import { Paper, Typography } from '@mui/material';
import { NextPage } from "next";

const Page: NextPage = () => {
    return (
        <MainLayout title="Not in MusicBrainz">
            <Paper elevation={0} sx={{ p: 2, bgcolor: 'action.hover' }}>
                <Typography variant="body1" sx={{ mb: 2, maxWidth: 680 }}>
                    Missing albums Lidarr cannot add because MusicBrainz has no entry for them. Import one with Harmony,
                    then give it 2-3 hours: Lidarr only sees a new MusicBrainz entry once its metadata server picks it up.
                    Until then the album shows as waiting for Lidarr; the next sync, or a retry, sends it.
                    An album marked &quot;No release status&quot; is in MusicBrainz, but Lidarr skips releases with no
                    status: set it on each release, then allow the same 2-3 hours. One marked &quot;Shares a Lidarr album&quot; was not
                    searched because Lidarr's album holds another of its releases, and Lidarr holds one per album: if one is a remix
                    of the other, give the remix a release group of its own in MusicBrainz, otherwise pick the release in Lidarr.
                </Typography>
                <UnmappedAlbums />
            </Paper>
        </MainLayout>
    );
};

export default Page;
