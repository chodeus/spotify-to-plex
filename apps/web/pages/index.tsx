import Logo from "@/components/Logo";
import ManagePlaylists from "@/components/ManagePlaylists";
import PlexConnection from "@/components/PlexConnection";
import { errorBoundary } from "@/helpers/errors/errorBoundary";
import MainLayout from "@/layouts/MainLayout";
import { Alert, Box } from '@mui/material';
import axios from "axios";
import { NextPage } from "next";
import { useRouter } from "next/router";
import { enqueueSnackbar } from "notistack";
import { useEffect, useState } from "react";
import { GetSettingsResponse } from "./api/settings";

const Page: NextPage = () => {

    const [settings, setSettings] = useState<GetSettingsResponse>();
    const [connected, setConnected] = useState(false);
    const [loading, setLoading] = useState(true);
    const router = useRouter()

    useEffect(() => {
        errorBoundary(async () => {
            const settings = await axios.get<GetSettingsResponse>("/api/settings");
            setSettings(settings.data);
            setConnected(settings.data.loggedin);
            setLoading(false);
        }, undefined, true);
    }, []);


    useEffect(() => {
        if (!router.isReady) return;

        if (router.query.plex) {
            errorBoundary(async () => {
                const result = await axios.post<{ ok: boolean; }>('/api/auth/verify');
                if (result.data.ok) {
                    setLoading(true);
                    const settings = await axios.get<GetSettingsResponse>("/api/settings");
                    if (settings.data.loggedin)
                        setSettings(settings.data);

                    setConnected(settings.data.loggedin);
                    setLoading(false);

                    enqueueSnackbar("Plex connection verified", { variant: "success" });

                }

                router.replace("/", undefined, { shallow: true });
            });
        }
    }, [router, router.isReady]);

    // Nothing else works before Plex is connected and a server picked
    const firstStart = !loading && !(connected && settings?.uri);

    return (
        <MainLayout title="Playlists" bar={!firstStart} heading={!firstStart}>
            {!!loading &&
                <Box
                    sx={{
                        display: "flex",
                        justifyContent: "center"
                    }}>
                    <Alert severity="info">
                        Checking your connection with Plex
                    </Alert>
                </Box>
            }

            {!!firstStart && <>
                <Logo />
                <PlexConnection settings={settings} setSettings={setSettings} connected={connected} setConnected={setConnected} />
            </>}

            {!loading && !firstStart && <ManagePlaylists />}
        </MainLayout>
    );
};

export default Page;
