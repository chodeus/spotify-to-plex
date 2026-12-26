import { confirm } from "@/components/ConfirmProvider/ConfirmProvider";
import type { SavedItem } from "@spotify-to-plex/shared-types/spotify/SavedItem";
import axios from "axios";
import { enqueueSnackbar } from "notistack";
import { errorBoundary } from "./errors/errorBoundary";

/** Asks first, then takes the item out of the app. */
export function removeItem({ id, title, type, sync }: SavedItem, onRemoved: () => void) {
    const kind = type === 'spotify-album' ? 'album' : 'playlist';
    errorBoundary(async () => {
        await confirm({
            title: `Remove “${title}”?`,
            content: `${sync ? 'It stops syncing. ' : ''}What is in Plex stays${type === 'plex-media' ? '' : `, until you add another ${kind} with this name: that one takes it over`}.`,
            confirmationText: 'Remove'
        });
        await axios.delete('/api/saved-items', { params: { id } });
        enqueueSnackbar(`Removed ${title}`);
        onRemoved();
    });
}
