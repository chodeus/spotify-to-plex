import ManageUsers from "@/components/ManageUsers";
import MainLayout from "@/layouts/MainLayout";
import { Paper } from '@mui/material';
import { NextPage } from "next";

const Page: NextPage = () => {
    return (
        <MainLayout title="Sources" intro="Connect Spotify accounts and choose what each one syncs. ListenBrainz and Apple Music playlists need no account: add them by link on the Playlists page.">
            <Paper elevation={0} sx={{ p: 2, bgcolor: 'action.hover' }}>
                <ManageUsers  />
            </Paper>
        </MainLayout>
    );
};

export default Page;
