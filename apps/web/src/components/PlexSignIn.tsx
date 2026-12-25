import { errorBoundary } from "@/helpers/errors/errorBoundary";
import type { GetAuthUrlResponse } from "@/pages/api/auth/url";
import { Button } from "@mui/material";
import axios from "axios";
import { useCallback, useState } from "react";

/** Goes to Plex to sign in. The start page finishes the sign-in (?plex=1). */
export default function PlexSignIn() {
    const [leaving, setLeaving] = useState(false);
    const onSignIn = useCallback(() => {
        setLeaving(true);
        errorBoundary(async () => {
            const { data } = await axios.post<GetAuthUrlResponse>('/api/auth/url', { callback: `${window.location.origin}/` });
            // Plex refuses to show its sign-in in a frame, such as a dashboard's
            (window.top ?? window).location.href = data.authUrl;
        }, () => setLeaving(false));
    }, []);

    return <Button variant="contained" loading={leaving} onClick={onSignIn}>Sign in to Plex</Button>;
}
