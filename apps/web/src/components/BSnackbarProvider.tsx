import { styled, useTheme } from "@mui/material/styles";
import { MaterialDesignContent, SnackbarProvider, SnackbarProviderProps } from "notistack";

const Toast = styled(MaterialDesignContent)({
    '&.notistack-MuiContent': { padding: '8px 18px', borderRadius: 6, backgroundColor: '#323232', color: '#f4f4f4', fontSize: 15 },
    '&.notistack-MuiContent-error': { color: '#ff9a8f' }
});
const TOASTS = { default: Toast, success: Toast, info: Toast, warning: Toast, error: Toast };

export default function BSnackbarProvider(props: SnackbarProviderProps) {
    const theme = useTheme();

    return <SnackbarProvider
        autoHideDuration={3000}
        transitionDuration={300}
        dense
        hideIconVariant
        variant="success"
        Components={TOASTS}
        style={{ fontWeight: 400, fontFamily: theme.typography.fontFamily }}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        {...props}
    />
}
