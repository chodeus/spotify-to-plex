import MonacoJsonEditor from "@/components/MonacoJsonEditor";
import MusicSearchConfigLayout from "@/components/layouts/MusicSearchConfigLayout";
import { useConfigEditor } from "@/hooks/useConfigEditor";
import type { TextProcessingConfig } from "@spotify-to-plex/music-search/types/TextProcessingConfig";
import { validateTextProcessing } from "@spotify-to-plex/music-search/validation/validateTextProcessing";
import type { NextPage } from "next";
import { useState } from "react";

const TextProcessingPage: NextPage = () => {
    const { value, change, ...editor } = useConfigEditor<TextProcessingConfig>('text-processing');
    const [mistake, setMistake] = useState('');
    const incomplete = validateTextProcessing(value) ? undefined : 'It needs the lists filterOutWords, filterOutQuotes and cutOffSeparators, with only texts in them';
    const problem = value === undefined ? `The text is not valid JSON. ${mistake}` : incomplete;

    return (
        <MusicSearchConfigLayout page="Text processing" about="Words to remove, quotes to remove, and characters where a title is cut off." editor={editor} problem={problem}>
            <MonacoJsonEditor value={value} onChange={change} onMistake={setMistake} />
        </MusicSearchConfigLayout>
    );
};

export default TextProcessingPage;
