import { confirm } from "@/components/ConfirmProvider/ConfirmProvider";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { errorBoundary } from "./errors/errorBoundary";

/** Asks first, then takes the item out of the app. */
export function removeItem({ id, title, sync }: SavedItem, onRemoved: () => void) {
    errorBoundary(async () => {
        await confirm({
            title: `Remove “${title}”?`,
            content: `${sync ? 'It stops syncing. ' : ''}What is in Plex stays.`,
            confirmationText: 'Remove'
        });
        await axios.delete('/api/saved-items', { params: { id } });
        enqueueSnackbar(`Removed ${title}`);
        onRemoved();
    });
}
