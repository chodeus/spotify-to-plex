import type { Source } from "@spotify-to-plex/shared-utils/sources/sourceLinks";
import { Alert, Box, Button, Dialog, DialogContent, DialogTitle, Divider, Typography } from "@mui/material";
import { Fragment } from "react";
import SourceLogo from "./SourceLogo";

type LinkSource = {
    readonly name: string
    readonly source?: Source
    readonly links: { readonly what: string; readonly examples: string[] }[]
    readonly limits?: string[]
}

const SOURCES: LinkSource[] = [
    {
        name: 'Spotify',
        source: 'spotify',
        links: [
            { what: 'A playlist or an album, as a link or a Spotify URI', examples: ['open.spotify.com/playlist/37i9dQZF1EQqA6klNdJvwx', 'spotify:playlist:37i9dQZF1EQqA6klNdJvwx'] },
            { what: 'Liked songs of a connected account', examples: ['your_username:liked'] }
        ],
        limits: [
            'A spotify.link short link is not read. Open it, and paste the address it leads to.',
            "An album's sync makes no playlist in Plex. It looks for the album there, and lists the tracks that are missing for Lidarr and SLSKD."
        ]
    },
    {
        name: 'ListenBrainz',
        source: 'listenbrainz',
        links: [{ what: 'A public playlist', examples: ['listenbrainz.org/playlist/8a2f6c1e-3b7d-4e9a-9c5f-0d1b2a3c4e5f'] }],
        limits: ['Weekly Exploration, Weekly Jams and Daily Jams are new playlists each time. Paste the new link to get the new one.']
    },
    {
        name: 'Apple Music',
        source: 'applemusic',
        links: [{ what: 'A public playlist', examples: ['music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb'] }],
        limits: [
            'Apple lists only the first tracks of a long playlist on its free public page, 300 at present. From a longer playlist, only those sync to Plex.',
            'If songs are added at the top of a longer playlist, the last ones leave the Plex playlist.',
            'Albums, songs and playlists in your own library cannot be added.'
        ]
    },
    {
        name: 'Plex',
        links: [{ what: 'The ID of an item in Plex, for a Home Assistant dashboard', examples: ['/library/metadata/12345'] }],
        limits: ['Home Assistant gets it once it has a category: select it on the Playlists page, then click "Edit selected items".']
    }
];

type Props = {
    readonly onClose: () => void
}

/** What the add box takes, with an example of each and the limits of its source. */
export default function LinksDialog(props: Props) {
    const { onClose } = props;

    return (
        <Dialog open fullWidth onClose={onClose}>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                Which links work?
                <Button onClick={onClose}>Close</Button>
            </DialogTitle>
            <DialogContent sx={{ overflowWrap: 'anywhere' }}>
                <Typography color="textSecondary">
                    Paste a link once. Each sync reads a playlist again, so tracks that are added or removed there change in Plex too.
                </Typography>
                {SOURCES.map(({ name, source, links, limits }, index) => (
                    <Fragment key={name}>
                        {index > 0 && <Divider />}
                        <Box component="section" sx={{ display: 'flex', gap: 2, py: 2.25 }}>
                            {!!source && <SourceLogo source={source} size={32} />}
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, minWidth: 0 }}>
                                <Typography component="h3" variant="h6">{name}</Typography>
                                {links.map(({ what, examples }) => (
                                    <Box key={what}>
                                        {what}
                                        {examples.map(example => <Typography key={example} component="code" sx={{ display: 'block', color: 'text.secondary', fontFamily: 'monospace', fontSize: 14 }}>{example}</Typography>)}
                                    </Box>
                                ))}
                                {!!limits &&
                                    <Alert severity="warning" role="note">
                                        {limits.map(limit => <Box key={limit} sx={{ '& + &': { mt: 0.75 } }}>{limit}</Box>)}
                                    </Alert>
                                }
                            </Box>
                        </Box>
                    </Fragment>
                ))}
            </DialogContent>
        </Dialog>
    );
}
