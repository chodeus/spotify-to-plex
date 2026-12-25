import { join } from 'node:path';
import { DEFAULT_SEARCH_APPROACHES } from '../config/default-config';
import { SearchApproachConfig } from '../types/SearchApproachConfig';
import { savedOrDefault } from './savedOrDefault';
import { updateSearchApproaches } from './updateSearchApproaches';

const SEARCH_APPROACHES_FILE = 'search-approaches.json';

export async function getSearchApproaches(storageDir: string) {
    return savedOrDefault<SearchApproachConfig[]>(join(storageDir, SEARCH_APPROACHES_FILE), DEFAULT_SEARCH_APPROACHES, () => updateSearchApproaches(storageDir, DEFAULT_SEARCH_APPROACHES));
}
