import { Box, Button, Dialog, DialogActions, DialogContent, Typography } from "@mui/material";
import { useCallback, useState } from "react";
import Details from "../Details";
import DialogHeading from "../DialogHeading";

type Problem = { message: string; details?: string };

export let showError: (message: string, details?: string) => void;

/** The window that says what went wrong, for every showError. */
export default function ErrorProvider() {
    const [problem, setProblem] = useState<Problem>();
    const onClose = useCallback(() => setProblem(undefined), []);

    showError = (message, details) => setProblem({ message, details });

    if (!problem)
        return null;

    const { message, details } = problem;

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogHeading onClose={onClose}>
                Something went wrong
            </DialogHeading>
            <DialogContent sx={{ overflowWrap: 'anywhere' }}>
                <Typography sx={{ mb: 2 }}>
                    {message}
                </Typography>
                {!!details && details !== message &&
                    <Details summary="Technical details">
                        <Box component="pre" sx={{ m: 0, mt: 1, color: 'text.secondary', fontSize: 14, whiteSpace: 'pre-wrap' }}>{details}</Box>
                    </Details>
                }
            </DialogContent>
            <DialogActions sx={{ justifyContent: 'flex-start', px: 3, pb: 2.5 }}>
                <Button variant="contained" onClick={onClose} sx={{ minHeight: 44 }}>Close</Button>
            </DialogActions>
        </Dialog>
    );
}
