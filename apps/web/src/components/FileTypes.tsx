import { Add } from "@mui/icons-material";
import { Box, Button, Chip, TextField, Typography } from "@mui/material";
import { type ChangeEvent, type KeyboardEvent, useCallback, useState } from "react";

type Props = { readonly types: string[]; readonly onChange: (types: string[]) => void }

/** The file types to download, in the order they are preferred. */
export default function FileTypes({ types, onChange }: Props) {
    const [text, setText] = useState('');
    const type = text.trim().toLowerCase()
        .replace(/^\./, '');

    const onTextChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setText(e.target.value), []);
    const onAdd = useCallback(() => {
        if (type && !types.includes(type))
            onChange([...types, type]);

        setText('');
    }, [onChange, type, types]);
    // Enter adds the type, and does not save the page
    const onKeyDown = useCallback((e: KeyboardEvent) => {
        if (e.key !== 'Enter')
            return;

        e.preventDefault();
        onAdd();
    }, [onAdd]);
    const onRemove = useCallback((removed: string) => () => onChange(types.filter(type => type !== removed)), [onChange, types]);

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Typography component="h3" sx={{ fontSize: 15, fontWeight: 500 }}>
                File types, best first
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {types.map((type, i) => <Chip key={type} variant="outlined" label={`${i + 1}. ${type}`} onDelete={onRemove(type)} />)}
                {types.length === 0 && <Typography variant="body2" color="textSecondary">
                    No type is listed, so every type is accepted.
                </Typography>}
            </Box>
            <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
                <TextField
                    size="small"
                    label="Add a file type"
                    value={text}
                    onChange={onTextChange}
                    onKeyDown={onKeyDown}
                    slotProps={{ inputLabel: { shrink: true } }}
                    sx={{ width: 200 }} />
                <Button startIcon={<Add />} onClick={onAdd} disabled={!type}>Add</Button>
            </Box>
        </Box>
    );
}
