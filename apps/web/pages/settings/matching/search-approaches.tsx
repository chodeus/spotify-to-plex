import MusicSearchConfigLayout from "@/components/layouts/MusicSearchConfigLayout";
import SearchApproachCard from "@/components/MusicSearchConfig/SearchApproachCard";
import { useConfigEditor } from "@/hooks/useConfigEditor";
import type { SearchApproachConfig } from "@spotify-to-plex/music-search/types/SearchApproachConfig";
import { Add } from "@mui/icons-material";
import { Box, Button } from "@mui/material";
import type { NextPage } from "next";
import { useCallback } from "react";

const SearchApproachesPage: NextPage = () => {
    const { value: approaches = [], change, ...editor } = useConfigEditor<SearchApproachConfig[]>('search-approaches');
    const onChange = useCallback((index: number, approach?: SearchApproachConfig) => change(approaches.flatMap((before, i) => i === index ? approach ?? [] : before)), [approaches, change]);
    const onAdd = useCallback(() => change([...approaches, { id: '' }]), [approaches, change]);

    const problem = approaches.length === 0 ? 'There is no approach, and a sync cannot search without one' : undefined;

    return (
        <MusicSearchConfigLayout page="Search approaches" about="Each one is a search. They use the rules from Text processing." editor={editor} problem={problem}>
            <Box component="ul" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, m: 0, p: 0, listStyle: 'none' }}>
                {approaches.map((approach, index) => <SearchApproachCard key={index} approach={approach} index={index} only={approaches.length === 1} onChange={onChange} />)}
            </Box>
            <Button startIcon={<Add />} onClick={onAdd} sx={{ alignSelf: 'flex-start' }}>Add an approach</Button>
        </MusicSearchConfigLayout>
    );
};

export default SearchApproachesPage;
