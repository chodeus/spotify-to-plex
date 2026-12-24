import { Add } from '@mui/icons-material';
import { Box, Button } from '@mui/material';
import { useCallback } from 'react';
import PillEditor from './PillEditor';

type Props = {
    readonly rules: string[]
    readonly onChange: (rules: string[]) => void
}

/** The match filter rules, in the order they are checked. */
export default function TableEditor({ rules, onChange }: Props) {
    const onRuleChange = useCallback((index: number, rule?: string) => onChange(rules.flatMap((before, i) => i === index ? rule ?? [] : before)), [onChange, rules]);
    const onAdd = useCallback(() => onChange([...rules, '']), [onChange, rules]);

    return (
        <>
            <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none', borderTop: 1, borderColor: 'divider' }}>
                {rules.map((rule, index) => <PillEditor key={index} rule={rule} index={index} onChange={onRuleChange} />)}
            </Box>
            <Button startIcon={<Add />} onClick={onAdd} sx={{ alignSelf: 'flex-start' }}>Add a rule</Button>
        </>
    );
}
