import SettingsLayout from "@/components/layouts/SettingsLayout";
import PlexServerSettings from "@/components/PlexServerSettings";
import { type Theme, useMediaQuery } from "@mui/material";
import type { NextPage } from "next";

const Page: NextPage = () => {
    // A phone has no room for the list beside a page
    const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'));

    return wide ? <PlexServerSettings /> : <SettingsLayout />;
};

export default Page;
