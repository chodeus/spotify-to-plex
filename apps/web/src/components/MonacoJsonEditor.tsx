import { parsed } from '@/helpers/parsedJson';
import Editor, { loader, type OnMount, type OnValidate } from '@monaco-editor/react';
import { Paper } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PlainJsonEditor from './PlainJsonEditor';

const OPTIONS = {
    ariaLabel: 'Settings as JSON',
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    fontSize: 14,
    scrollbar: { alwaysConsumeMouseWheel: false },
    automaticLayout: true,
    formatOnPaste: true,
    formatOnType: true
};

export type JsonEditorProps = {
    readonly value: unknown
    /** Gets nothing while the text is not JSON */
    readonly onChange: (value: any) => void
    /** Gets the first mistake in the text, in the plain field with its line only if the browser names it; empty when there is none */
    readonly onMistake: (mistake: string) => void
}

/** Edits a value as JSON text. */
export default function MonacoJsonEditor({ value, onChange, onMistake }: JsonEditorProps) {
    // It comes from a CDN, which a server without internet access cannot reach
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        loader.init().catch(() => setFailed(true));
    }, []);

    const editorRef = useRef<Parameters<OnMount>[0] | undefined>(undefined);
    const json = useMemo(() => JSON.stringify(value, null, 2), [value]);

    // Monaco mounts asynchronously, so the value may have moved on by then
    const latestJson = useRef(json);
    latestJson.current = json;

    const emitted = useRef<unknown>(undefined);

    const onMount = useCallback<OnMount>((editor, monaco) => {
        editorRef.current = editor;
        if (editor.getValue() !== latestJson.current)
            editor.setValue(latestJson.current);

        monaco.editor.defineTheme('custom-dark', { base: 'vs-dark', inherit: true, rules: [], colors: { 'editor.background': '#121212' } });
        monaco.editor.setTheme('custom-dark');
    }, []);

    const onTextChange = useCallback((text = '') => {
        emitted.current = parsed(text).value;
        onChange(emitted.current);
    }, [onChange]);

    const onValidate = useCallback<OnValidate>(markers => {
        const [first] = [...markers].sort((a, b) => a.startLineNumber - b.startLineNumber);
        onMistake(first ? `Line ${first.startLineNumber}: ${first.message}` : '');
    }, [onMistake]);

    // Uncontrolled, so an edit never comes back re-formatted under the cursor. Only a value from
    // outside (a load or a reload) replaces the text, never the one this editor emitted
    useEffect(() => {
        const editor = editorRef.current;
        if (editor && value !== emitted.current && JSON.stringify(parsed(editor.getValue()).value) !== JSON.stringify(value))
            editor.setValue(json);
    }, [value, json]);

    if (failed)
        return <PlainJsonEditor value={value} onChange={onChange} onMistake={onMistake} />;

    return (
        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
            <Editor
                height="420px"
                language="json"
                defaultValue={json}
                onChange={onTextChange}
                onMount={onMount}
                onValidate={onValidate}
                options={OPTIONS} />
        </Paper>
    );
}
