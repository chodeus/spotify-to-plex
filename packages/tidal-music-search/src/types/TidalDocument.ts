type Linked = {
    data?: { id: string; type?: string }[];
};

/** One song, album or artist in an answer of Tidal's API; only the parts that are read here. */
export type TidalResource = {
    id: string;
    type?: string;
    attributes?: {
        name?: string;
        title?: string;
        /** "Radio Edit": Tidal keeps it out of the title */
        version?: string;
        /** ISO 8601, as in PT2M58S */
        duration?: string;
        isrc?: string;
        externalLinks?: { href: string; meta: { type: string } }[];
    };
    relationships?: Partial<Record<'albums' | 'artists' | 'tracks', Linked>>;
};

export type TidalDocument = {
    data?: TidalResource[];
    included?: TidalResource[];
    links?: { next?: string; meta?: { nextCursor?: string } };
};
