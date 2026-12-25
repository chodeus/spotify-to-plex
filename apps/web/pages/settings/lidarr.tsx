import SettingsLayout from "@/components/layouts/SettingsLayout";
import LidarrSettings from "@/components/LidarrSettings";
import type { NextPage } from "next";

const Page: NextPage = () => <SettingsLayout page="Lidarr"><LidarrSettings /></SettingsLayout>;

export default Page;
