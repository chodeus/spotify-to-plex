import { Alert, Button, CircularProgress } from "@mui/material";

type Props = {
    readonly failed?: boolean
    readonly onRetry: () => void
}

/** What stands in for settings that are being read, or could not be. */
export default function SettingsUnread({ failed, onRetry }: Props) {
    return failed
        ? <Alert severity="error" action={<Button color="inherit" size="small" onClick={onRetry}>Try again</Button>}>
            The settings could not be read
        </Alert>
        : <CircularProgress sx={{ display: 'block', mx: 'auto', my: 3 }} />;
}
