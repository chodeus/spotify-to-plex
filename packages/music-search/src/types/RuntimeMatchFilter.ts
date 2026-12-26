import { Track } from "./Track";

/**
 * Runtime filter function type - for converted function strings
 */
export type RuntimeMatchFilter = {
    filter: (item: Track) => boolean;
}