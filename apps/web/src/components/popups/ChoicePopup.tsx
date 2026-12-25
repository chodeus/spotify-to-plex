import { ListItemButton, Popover, Typography } from '@mui/material';
import { type MouseEvent, type ReactNode, useCallback } from 'react';
import Labelled from '../Labelled';

type Props<T extends string> = {
    readonly title: string
    readonly anchor: HTMLElement
    readonly choices: { readonly value: T; readonly name: string; readonly about: string }[]
    readonly chosen?: T
    readonly onChoose: (value: T) => void
    readonly onClose: () => void
    readonly children?: ReactNode
}

/** A list of choices below what opened it, each with what it means. */
export default function ChoicePopup<T extends string>({ title, anchor, choices, chosen, onChoose, onClose, children }: Props<T>) {
    const onClick = useCallback((e: MouseEvent<HTMLElement>) => {
        const choice = choices.find(({ value }) => value === e.currentTarget.dataset.value);
        if (choice)
            onChoose(choice.value);
    }, [choices, onChoose]);

    return (
        <Popover
            open
            anchorEl={anchor}
            onClose={onClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            slotProps={{ paper: { 'aria-label': title, role: 'dialog', sx: { width: 290, mt: 1, py: 1, border: '1px solid #4a4a4a', bgcolor: '#2a2a2a', backgroundImage: 'none' } } }}>
            <Typography component="h2" color="textSecondary" sx={{ px: 2, pt: 0.5, pb: 1, fontSize: 15, fontWeight: 500 }}>{title}</Typography>
            {choices.map(({ value, name, about }) => (
                <ListItemButton key={value} data-value={value} selected={value === chosen} onClick={onClick} sx={{ display: 'block', py: 1, '&.Mui-selected': { bgcolor: '#3a2f0c' } }}>
                    <Labelled name={name} about={about} />
                </ListItemButton>
            ))}
            {children}
        </Popover>
    );
}
