import { MatchFilterConfig } from '@spotify-to-plex/shared-types/common/MatchFilterConfig';
import { join } from 'node:path';
import { DEFAULT_MATCH_FILTERS } from '../config/default-config';
import { savedOrDefault } from './savedOrDefault';
import { updateMatchFilters } from './updateMatchFilters';

const MATCH_FILTERS_FILE = 'match-filters.json';

export async function getMatchFilters(storageDir: string) {
    return savedOrDefault<MatchFilterConfig[]>(join(storageDir, MATCH_FILTERS_FILE), DEFAULT_MATCH_FILTERS, () => updateMatchFilters(storageDir, DEFAULT_MATCH_FILTERS));
}
