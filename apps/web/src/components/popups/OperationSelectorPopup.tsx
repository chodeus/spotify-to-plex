import { FIELDS, operationsOf, percent } from "@/helpers/matchFilterNames";
import type { FieldType, OperationType, Pill } from "@/types/MatchFilterTypes";
import { DeleteOutlined } from "@mui/icons-material";
import { Box, Divider, FormControlLabel, FormLabel, ListItemButton, Radio, RadioGroup } from "@mui/material";
import { type MouseEvent, useCallback, useId } from "react";
import ChoicePopup from "./ChoicePopup";

const THRESHOLDS = [0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
const FIRST_THRESHOLD = 0.85;

type Props = {
    readonly anchor: HTMLElement
    readonly field: FieldType
    /** The comparison as it is; without one, it is a new one */
    readonly pill?: Pill
    readonly onChoose: (operation: OperationType, threshold?: number) => void
    readonly onRemove: () => void
    readonly onClose: () => void
}

/** How a comparison of a rule compares its field, and its removal. */
export default function OperationSelectorPopup({ anchor, field, pill, onChoose, onRemove, onClose }: Props) {
    const labelId = useId();
    const threshold = pill?.threshold ?? FIRST_THRESHOLD;
    const operations = operationsOf(field);
    // A threshold typed as JSON stays among the choices
    const thresholds = [...new Set([...THRESHOLDS, threshold])].sort((a, b) => a - b);
    const onOperation = useCallback((operation: OperationType) => onChoose(operation, operation === 'similarity' ? threshold : undefined), [onChoose, threshold]);
    // Not the group's change event, which never fires for the threshold that is already checked
    const onThreshold = useCallback((e: MouseEvent<HTMLButtonElement>) => onChoose('similarity', Number(e.currentTarget.dataset.threshold)), [onChoose]);

    return (
        <ChoicePopup title={`${FIELDS[field].name}: how to compare`} anchor={anchor} choices={operations} chosen={pill?.operation} onChoose={onOperation} onClose={onClose}>
            {operations.some(({ value }) => value === 'similarity') &&
                <Box sx={{ px: 2, pt: 0.75 }}>
                    <FormLabel id={labelId} sx={{ fontSize: 14 }}>At least</FormLabel>
                    <RadioGroup aria-labelledby={labelId} value={threshold} sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
                        {thresholds.map(value => <FormControlLabel key={value} value={value} control={<Radio size="small" data-threshold={value} onClick={onThreshold} />} label={percent(value)} />)}
                    </RadioGroup>
                </Box>
            }
            {!!pill && <Divider sx={{ my: 1 }} />}
            {!!pill && <ListItemButton onClick={onRemove} sx={{ gap: 1, color: 'error.light' }}><DeleteOutlined fontSize="small" />Remove from the rule</ListItemButton>}
        </ChoicePopup>
    );
}
