import Logs from "@/components/Logs";
import MainLayout from "@/layouts/MainLayout";
import type { NextPage } from "next";

const Page: NextPage = () => (
    <MainLayout title="Logs" heading={false}>
        <Logs />
    </MainLayout>
);

export default Page;
