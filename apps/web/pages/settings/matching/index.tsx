import MatchFilterSets from "@/components/MusicSearchConfig/MatchFilterSets";
import MatchingTools from "@/components/MusicSearchConfig/MatchingTools";
import ProcessingStep from "@/components/MusicSearchConfig/ProcessingStep";
import SettingsLayout from "@/components/layouts/SettingsLayout";
import { guideUrl } from "@/helpers/guideUrl";
import { Box, Divider, Link as MuiLink, Typography } from "@mui/material";
import type { NextPage } from "next";
import Link from "next/link";
import { useCallback, useState } from "react";

const STEPS = [
    ['Song from a playlist', 'Title, artist, album'],
    ['Text processing', 'Clean up the names'],
    ['Search approaches', 'Try several searches'],
    ['Match filters', 'Keep only good matches'],
    ['Song in Plex', 'The final match']
] as const;

const PAGES = [
    { title: 'Text processing', path: 'text-processing', about: 'Removes words such as “Remaster” or “Radio Edit”, and cuts a title at characters such as “(”. “Song (Remaster)” becomes “song”, and “Track - 2023 Mix” becomes “track”.' },
    { title: 'Search approaches', path: 'search-approaches', about: 'Searches several ways: the exact name, filtered, trimmed, and both.' },
    { title: 'Match filters', path: 'match-filters', about: 'Decide which of the songs found is the right one, by title, artist, album, version or length.' },
    { title: 'Test a song', path: 'test', about: 'Shows what one song matches with your settings.' }
];

const ABOUT = (
    <>
        A song often has a different name in Plex. These settings decide when two names are the same song. <MuiLink href={guideUrl('matching#fine-tune')} target="_blank" rel="noreferrer">
            Which one to change, and when
        </MuiLink>
    </>
);

const MatchingPage: NextPage = () => {
    // A new key reads the match filters again
    const [replaced, setReplaced] = useState(0);
    const onReplaced = useCallback(() => setReplaced(times => times + 1), []);

    return (
        <SettingsLayout page="Matching" about={ABOUT}>
            <Box component="ol" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 1.25, m: 0, p: 0, listStyle: 'none' }}>
                {STEPS.map(([title, description], index) => <ProcessingStep key={title} step={index + 1} title={title} description={description} />)}
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, my: 2.75 }}>
                {PAGES.map(({ title, path, about }) => (
                    <Box key={path}>
                        <MuiLink component={Link} href={`/settings/matching/${path}`} sx={{ fontSize: 17, fontWeight: 500 }}>{title}</MuiLink>
                        <Typography color="textSecondary" sx={{ maxWidth: 680, mt: 0.5, fontSize: 15 }}>{about}</Typography>
                    </Box>
                ))}
            </Box>
            <MatchFilterSets key={replaced} />
            <Divider sx={{ mb: 2.25 }} />
            <MatchingTools onReplaced={onReplaced} />
        </SettingsLayout>
    );
};

export default MatchingPage;
