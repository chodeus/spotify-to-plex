import { Button, Dialog, DialogActions, DialogContent, FormControlLabel, Radio, RadioGroup, Typography } from "@mui/material";
import { type ChangeEvent, useCallback, useState } from "react";
import DialogHeading from "./DialogHeading";
import Labelled from "./Labelled";

type Props = {
    readonly onClose: () => void
    readonly onContinue: (fast: boolean) => void
}

/** Asks how to match a playlist that is so long that it takes a while. */
export default function LargePlaylistDialog({ onClose, onContinue }: Props) {
    const [speed, setSpeed] = useState('normal');
    const onSpeedChange = useCallback((e: ChangeEvent<HTMLInputElement>) => setSpeed(e.target.value), []);
    const onContinueClick = useCallback(() => onContinue(speed === 'fast'), [onContinue, speed]);

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogHeading onClose={onClose}>
                This is a large playlist
            </DialogHeading>
            <DialogContent>
                <Typography id="speed" color="textSecondary" sx={{ mb: 1 }}>
                    It has over 100 songs. How should they be matched with Plex?
                </Typography>
                <RadioGroup aria-labelledby="speed" value={speed} onChange={onSpeedChange} sx={{ gap: 1 }}>
                    <FormControlLabel value="normal" control={<Radio />} label={<Labelled name="Normal" about="Finds more songs, but takes a very long time on a playlist this size." />} />
                    <FormControlLabel value="fast" control={<Radio />} label={<Labelled name="Fast" about="Much faster, but misses more songs." />} />
                </RadioGroup>
            </DialogContent>
            <DialogActions sx={{ justifyContent: 'flex-start', px: 3, pb: 2.5 }}>
                <Button variant="contained" onClick={onContinueClick}>Continue</Button>
            </DialogActions>
        </Dialog>
    );
}
