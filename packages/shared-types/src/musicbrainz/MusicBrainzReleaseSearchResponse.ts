export type MusicBrainzReleaseSearchResponse = {
    created: string;
    count: number;
    offset: number;
    releases: {
        id: string;
        score: number;
        title: string;
        status?: string;
        'artist-credit': {
            name: string;
            joinphrase?: string;
            artist: {
                id: string;
                name: string;
                'sort-name': string;
            };
        }[];
        'release-group': {
            id: string;
            title: string;
            'primary-type'?: string;
            'secondary-types'?: string[];
        };
    }[];
};
