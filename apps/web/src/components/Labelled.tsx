import { Typography } from "@mui/material";

/** A choice's name, with what it does in small letters below it. */
export default function Labelled({ name, about }: { readonly name: string; readonly about?: string }) {
    return (
        <>
            {name}
            {!!about && <Typography variant="body2" color="textSecondary">{about}</Typography>}
        </>
    );
}
