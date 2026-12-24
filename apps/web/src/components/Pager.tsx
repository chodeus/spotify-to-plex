import { ChevronLeft, ChevronRight } from "@mui/icons-material";
import { Box, IconButton } from "@mui/material";
import { useCallback } from "react";

type Props = {
    /** From 1 */
    readonly page: number
    readonly pages: number
    readonly onPage: (page: number) => void
    /** What the page shows, in place of its number */
    readonly label?: string
}

/** Steps through a list's pages; nothing when there is one page or none. */
export default function Pager({ page, pages, onPage, label = `Page ${page} of ${pages}` }: Props) {
    const onPrevious = useCallback(() => onPage(page - 1), [onPage, page]);
    const onNext = useCallback(() => onPage(page + 1), [onPage, page]);
    if (pages <= 1)
        return null;

    return (
        <Box component="nav" aria-label="Pages" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1, color: 'text.secondary' }}>
            <IconButton aria-label="Previous page" disabled={page <= 1} onClick={onPrevious}><ChevronLeft /></IconButton>
            {label}
            <IconButton aria-label="Next page" disabled={page >= pages} onClick={onNext}><ChevronRight /></IconButton>
        </Box>
    );
}
