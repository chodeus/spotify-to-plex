import UnmappedAlbums from "@/components/UnmappedAlbums";
import MainLayout from "@/layouts/MainLayout";
import type { NextPage } from "next";

const Page: NextPage = () => (
    <MainLayout title="Not in MusicBrainz" heading={false}>
        <UnmappedAlbums />
    </MainLayout>
);

export default Page;
