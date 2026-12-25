import MonacoJsonEditor from "@/components/MonacoJsonEditor";
import TableEditor from "@/components/TableEditor";
import MusicSearchConfigLayout from "@/components/layouts/MusicSearchConfigLayout";
import { useConfigEditor } from "@/hooks/useConfigEditor";
import { matchFiltersProblem } from "@spotify-to-plex/music-search/validation/matchFiltersProblem";
import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import type { NextPage } from "next";
import { type MouseEvent, useCallback, useState } from "react";

const ABOUT = 'Checked from top to bottom. The first rule that fits wins, unless a later one finds the exact version.';
const toggleStyle = {
    '& .MuiToggleButton-root': { px: 2, py: 1, fontSize: 15, textTransform: 'none', color: 'text.primary' },
    '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': { bgcolor: 'primary.main', color: 'primary.contrastText' }
};

const MatchFiltersPage: NextPage = () => {
    const { value: rules, change, ...editor } = useConfigEditor<string[]>('match-filters');
    const [view, setView] = useState('rules');
    const [mistake, setMistake] = useState('');
    const problem = rules === undefined ? `The text is not valid JSON. ${mistake}` : matchFiltersProblem(rules);
    // What is typed as JSON can be anything
    const isList = Array.isArray(rules) && rules.every(rule => typeof rule === 'string');
    const onViewChange = useCallback((_e: MouseEvent, view: string | null) => setView(before => view ?? before), []);

    const viewSwitch = (
        <ToggleButtonGroup exclusive aria-label="Show as" value={view} onChange={onViewChange} sx={toggleStyle}>
            <ToggleButton value="rules" disabled={!isList}>Rules</ToggleButton>
            <ToggleButton value="json">JSON</ToggleButton>
        </ToggleButtonGroup>
    );

    return (
        <MusicSearchConfigLayout page="Match filters" about={ABOUT} action={viewSwitch} editor={editor} problem={problem}>
            {view === 'rules' && isList
                ? <TableEditor rules={rules} onChange={change} />
                : <MonacoJsonEditor value={rules} onChange={change} onMistake={setMistake} />}
        </MusicSearchConfigLayout>
    );
};

export default MatchFiltersPage;
