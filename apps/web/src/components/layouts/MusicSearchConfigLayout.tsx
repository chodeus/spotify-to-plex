import type { useConfigEditor } from "@/hooks/useConfigEditor";
import { Undo } from "@mui/icons-material";
import { Alert, AlertTitle, Box, Button, Divider } from "@mui/material";
import type { ReactNode } from "react";
import SettingsUnread from "../SettingsUnread";
import SettingsLayout from "./SettingsLayout";

type Props = {
    readonly page: 'Match filters' | 'Search approaches' | 'Text processing'
    readonly about: string
    readonly action?: ReactNode
    readonly editor: Omit<ReturnType<typeof useConfigEditor>, 'change' | 'value'>
    /** Why what is on the page cannot be saved */
    readonly problem?: string
    readonly children: ReactNode
}

/** The settings page of one part of the matching: its editor, what is wrong in it, and the save. */
export default function MusicSearchConfigLayout({ page, about, action, editor, problem, children }: Props) {
    const { loaded, failed, onSave, saving, onReload } = editor;

    return (
        <SettingsLayout page={page} about={about} action={loaded ? action : undefined}>
            {(!loaded || !!failed) && <SettingsUnread failed={failed} onRetry={onReload} />}
            {!!loaded &&
                <Box component="form" onSubmit={onSave} sx={{ display: 'flex', flexDirection: 'column', gap: 2.25, mt: failed ? 2.25 : 0 }}>
                    {children}
                    {!!problem && <Alert severity="error" sx={{ overflowWrap: 'anywhere' }}><AlertTitle>{problem}</AlertTitle>You cannot save until this is fixed.</Alert>}
                    <Divider />
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        <Button type="submit" variant="contained" loading={saving} disabled={!!problem}>Save</Button>
                        <Button startIcon={<Undo />} disabled={saving} onClick={onReload}>Reload saved</Button>
                    </Box>
                </Box>
            }
        </SettingsLayout>
    );
}
