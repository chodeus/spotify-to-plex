import { parsed } from '@/helpers/parsedJson';
import { TextField } from '@mui/material';
import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { JsonEditorProps } from './MonacoJsonEditor';

const STYLE = { '& textarea': { fontFamily: 'monospace', fontSize: 14 } };
const SLOTS = { htmlInput: { 'aria-label': 'Settings as JSON', spellCheck: false } };

/** Edits a value as JSON in a plain text field, for when the full editor cannot load. */
export default function PlainJsonEditor({ value, onChange, onMistake }: JsonEditorProps) {
    const [text, setText] = useState('');
    const emitted = useRef<unknown>(undefined);

    const onTextChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        const { value: json, mistake } = parsed(e.target.value);
        emitted.current = json;
        setText(e.target.value);
        onChange(json);
        onMistake(mistake);
    }, [onChange, onMistake]);

    // As in the full editor, only a value from outside replaces the text
    useEffect(() => {
        if (value !== emitted.current)
            setText(JSON.stringify(value, null, 2));
    }, [value]);

    return <TextField
        fullWidth
        multiline
        minRows={12}
        maxRows={24}
        value={text}
        onChange={onTextChange}
        helperText="The full editor could not load, so this is a plain text field."
        sx={STYLE}
        slotProps={SLOTS} />;
}
