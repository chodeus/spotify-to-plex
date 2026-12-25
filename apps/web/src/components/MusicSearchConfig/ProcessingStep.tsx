import { Paper, Typography } from '@mui/material';

type Props = {
    readonly step: number
    readonly title: string
    readonly description: string
}

/** One step a song goes through on its way to its match in Plex. */
export default function ProcessingStep({ step, title, description }: Props) {
    return (
        <Paper variant="outlined" component="li" sx={{ p: 1.75, bgcolor: '#121212' }}>
            <Typography sx={{ fontSize: 14, color: 'primary.main' }}>{step}</Typography>
            <Typography sx={{ fontSize: 16, fontWeight: 500, lineHeight: 1.3 }}>{title}</Typography>
            <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>{description}</Typography>
        </Paper>
    );
}
