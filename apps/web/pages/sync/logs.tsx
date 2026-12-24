import Logs from "@/components/Logs";
import MainLayout from "@/layouts/MainLayout";
import { Paper } from '@mui/material';
import { NextPage } from "next";

const Page: NextPage = () => {
    return (
        <MainLayout title="Logs">
            <Paper elevation={0} sx={{ p: 2, bgcolor: 'action.hover' }}>
                <Logs  />
            </Paper>
        </MainLayout>
    );
};

export default Page;
