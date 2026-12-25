import { Checkbox, type CheckboxProps, FormControlLabel } from "@mui/material";
import Labelled from "./Labelled";

type Props = Pick<CheckboxProps, 'checked' | 'disabled' | 'onChange'> & { readonly name: string; readonly about: string }

/** A checkbox with what it does below its name. */
export default function Choice({ name, about, ...checkbox }: Props) {
    return <FormControlLabel control={<Checkbox {...checkbox} sx={{ alignSelf: 'flex-start', mt: -1.25 }} />} label={<Labelled name={name} about={about} />} />;
}
