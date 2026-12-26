import type { TrackLink } from "@spotify-to-plex/shared-types/common/track";
import { getTidalCountry } from "../utils/getTidalCountry";

/** The saved Tidal ids of a song, or none when they were found for another country. */
export function tidalIdsOf({ tidal_id: ids = [], tidal_country: country }: TrackLink) {
    return country === getTidalCountry() ? ids : [];
}
