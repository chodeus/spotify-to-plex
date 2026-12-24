import Sources from "@/components/Sources";
import MainLayout from "@/layouts/MainLayout";
import type { NextPage } from "next";

const Page: NextPage = () => (
    <MainLayout title="Sources" intro="Where your playlists come from. Each one ends up in Plex the same way.">
        <Sources />
    </MainLayout>
);

export default Page;
