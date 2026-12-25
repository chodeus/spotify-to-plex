import type { FieldType, OperationType } from '@/types/MatchFilterTypes';
import { expressionToPills } from '@/utils/expressionToPills';
import { pillsToExpression } from '@/utils/pillsToExpression';
import { DeleteOutlined } from '@mui/icons-material';
import { Box, IconButton } from '@mui/material';
import { Fragment, type MouseEvent, useCallback, useMemo, useState } from 'react';
import AddPill from './pills/AddPill';
import FieldPill from './pills/FieldPill';
import FieldSelectorPopup from './popups/FieldSelectorPopup';
import OperationSelectorPopup from './popups/OperationSelectorPopup';

type Props = {
    readonly rule: string
    readonly index: number
    /** Without a rule: it is removed */
    readonly onChange: (index: number, rule?: string) => void
}

/** One match filter rule, as comparisons that can be changed, added and removed. */
export default function PillEditor({ rule, index, onChange }: Props) {
    const [menu, setMenu] = useState<{ anchor: HTMLElement; field?: FieldType; at?: number }>();
    const pills = useMemo(() => expressionToPills(rule), [rule]);
    const { field, at = pills?.length ?? 0 } = menu ?? {};
    const pill = pills?.[at];

    const onMenuClose = useCallback(() => setMenu(undefined), []);
    const onAdd = useCallback((e: MouseEvent<HTMLElement>) => setMenu({ anchor: e.currentTarget }), []);
    const onPillClick = useCallback((e: MouseEvent<HTMLElement>) => {
        const clicked = Number(e.currentTarget.dataset.index);
        setMenu({ anchor: e.currentTarget, field: pills?.[clicked]?.field, at: clicked });
    }, [pills]);
    const onField = useCallback((field: FieldType) => setMenu(menu => menu && { ...menu, field }), []);
    const onOperation = useCallback((operation: OperationType, threshold?: number) => {
        if (!pills || !field)
            return;

        const { combinator = 'AND' } = pill ?? {};
        onChange(index, pillsToExpression([...pills.slice(0, at), { combinator, field, operation, threshold }, ...pills.slice(at + 1)]));
        setMenu(undefined);
    }, [at, field, index, onChange, pill, pills]);
    const onPillRemove = useCallback(() => {
        onChange(index, pillsToExpression(pills?.filter((_, i) => i !== at) ?? []));
        setMenu(undefined);
    }, [at, index, onChange, pills]);
    const onRemove = useCallback(() => onChange(index), [index, onChange]);

    return (
        <Box component="li" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 58, borderBottom: 1, borderColor: 'divider', fontSize: 15 }}>
            <Box component="span" sx={{ flex: 'none', width: 18, color: 'text.secondary' }}>{index + 1}</Box>
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, py: 1, color: 'text.secondary', overflowWrap: 'anywhere' }}>
                {pills?.map((pill, i) => (
                    <Fragment key={i}>
                        {i > 0 && pill.combinator.toLowerCase()}
                        <FieldPill pill={pill} index={i} onClick={onPillClick} />
                    </Fragment>
                ))}
                {pills ? <AddPill label={`Add to rule ${index + 1}`} onClick={onAdd} /> : <code>{rule}</code>}
            </Box>
            <IconButton aria-label={`Remove rule ${index + 1}`} onClick={onRemove}><DeleteOutlined /></IconButton>
            {!!menu && !field && <FieldSelectorPopup anchor={menu.anchor} onChoose={onField} onClose={onMenuClose} />}
            {!!menu && !!field && <OperationSelectorPopup anchor={menu.anchor} field={field} pill={pill} onChoose={onOperation} onRemove={onPillRemove} onClose={onMenuClose} />}
        </Box>
    );
}
