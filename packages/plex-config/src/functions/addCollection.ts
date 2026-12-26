import { getCollections } from './getCollections';
import { writeJSON } from '../utils/fileUtils';

/** Records a Plex collection of a playlist, in one of the music libraries its tracks are in: no other playlist keeps it. */
export async function addCollection(collection: { id: string, plex: string }) {
    const { data = [] } = await getCollections();
    if (data.some(item => item.id === collection.id && item.plex === collection.plex))
        return;

    await writeJSON('collections.json', { data: [...data.filter(item => item.plex !== collection.plex), collection] });
}
