import { FIELDS, operationsOf, percent, TEXT_OPERATIONS } from "@/helpers/matchFilterNames";
import { songLength } from "@/helpers/songLength";
import type { FieldType, OperationType } from "@/types/MatchFilterTypes";
import type { PlexTrack } from "@spotify-to-plex/plex-music-search/types/PlexTrack";
import { MATCH_FILTER_FIELDS } from "@spotify-to-plex/shared-utils/validation/matchFilterFields";
import { Check, Close } from "@mui/icons-material";
import { Box, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";

type Score = { match?: boolean; contains?: boolean; similarity: number; available?: boolean };

/** One score in words; "-" where a rule cannot compare the field that way, or the length is not known. */
function scoreText(field: FieldType, operation: OperationType, score: Score) {
    if (score.available === false || !operationsOf(field).some(({ value }) => value === operation))
        return '-';

    if (operation === 'similarity')
        return percent(score.similarity);

    return score[operation] ? 'Yes' : 'No';
}

type Props = {
    readonly song: PlexTrack
    /** SLSKD's settings refuse this file type, whatever the rules say */
    readonly refused: boolean
}

/** A song that a search found, with what the match filters see in it. */
export default function MatchResultCard({ song, refused }: Props) {
    const { title, artist, album, duration_ms, src, matching } = song;
    const matches = !!matching?.isMatchingApproach && !refused;
    const Icon = matches ? Check : Close;

    return (
        <Paper variant="outlined" component="li" sx={{ p: 2, bgcolor: '#121212', borderColor: matches ? 'success.dark' : 'divider' }}>
            <Box sx={{ display: 'flex', gap: 1.25, mb: 1, overflowWrap: 'anywhere' }}>
                <Icon titleAccess={matches ? 'Matches' : 'Does not match'} sx={{ fontSize: 20, mt: 0.25, color: matches ? 'success.light' : 'text.secondary' }} />
                <Box sx={{ minWidth: 0, color: 'text.secondary', fontSize: 14 }}>
                    <Typography sx={{ color: 'text.primary', fontWeight: 500 }}>{title}</Typography>
                    <div>{[artist?.title, album?.title, duration_ms && songLength(duration_ms)].filter(Boolean).join(', ')}</div>
                    {!!src && <code>{src}</code>}
                    {!!refused && <Typography sx={{ color: 'error.light', fontSize: 14 }}>
                        This file type is not allowed under SLSKD.
                    </Typography>}
                </Box>
            </Box>
            {!!matching &&
                <Table size="small" aria-label={`Scores of ${title}`} sx={{ '& td, & th': { px: { xs: 0.5, sm: 1 } }, '& th:first-of-type': { pl: 0 }, '& tr:last-child > *': { borderBottom: 0 } }}>
                    <TableHead>
                        <TableRow>
                            <TableCell />
                            {TEXT_OPERATIONS.map(({ value, name }) => <TableCell key={value} sx={{ color: 'text.secondary' }}>{name}</TableCell>)}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {MATCH_FILTER_FIELDS.map(field => {
                            const score = matching[field];

                            return !!score && (
                                <TableRow key={field}>
                                    <TableCell component="th" scope="row">{FIELDS[field].name}</TableCell>
                                    {TEXT_OPERATIONS.map(({ value }) => {
                                        const text = scoreText(field, value, score);

                                        return <TableCell key={value} sx={{ color: text === 'Yes' ? 'success.light' : undefined }}>{text}</TableCell>;
                                    })}
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            }
        </Paper>
    );
}
