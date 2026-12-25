import FirstStart from "@/components/FirstStart";
import ManagePlaylists from "@/components/ManagePlaylists";
import { errorBoundary } from "@/helpers/errors/errorBoundary";
import MainLayout from "@/layouts/MainLayout";
import { Sync } from "@mui/icons-material";
import { Box } from '@mui/material';
import axios from "axios";
import { NextPage } from "next";
import Router, { useRouter } from "next/router";
import { enqueueSnackbar } from "notistack";
import { useEffect, useState } from "react";
import { GetSettingsResponse } from "./api/settings";

const Page: NextPage = () => {
    const [settings, setSettings] = useState<GetSettingsResponse>();
    const { isReady, query } = useRouter();
    // Plex sends the browser back with this after the sign-in
    const signedIn = !!query.plex;

    useEffect(() => {
        if (!isReady) return;

        const load = () => errorBoundary(async () => {
            const { data } = await axios.get<GetSettingsResponse>("/api/settings");
            setSettings(data);
        }, undefined, true);
        if (!signedIn) {
            load();

            return;
        }

        errorBoundary(async () => {
            await axios.post('/api/auth/verify');
            enqueueSnackbar("Signed in to Plex", { variant: "success" });
            // Not back to here from another page that was opened meanwhile
            if (Router.pathname === '/')
                Router.replace("/", undefined, { shallow: true });
        }, load);
    }, [isReady, signedIn]);

    // Nothing else works before Plex is connected and a server picked
    const firstStart = !!settings && !(settings.loggedin && settings.uri);

    return (
        <MainLayout title="Playlists" bar={!firstStart} heading={!settings}>
            {!settings &&
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 8, fontSize: 18 }}>
                    <Sync sx={{ fontSize: 28, color: 'primary.main' }} />
                    Checking the connection with Plex...
                </Box>
            }
            {!!firstStart && <FirstStart settings={settings} onSaved={setSettings} />}
            {!!settings && !firstStart && <ManagePlaylists />}
        </MainLayout>
    );
};

export default Page;
