import { songCount } from "@/helpers/playlistSongs";
import { Close, OpenInNew } from "@mui/icons-material";
import Message from "./Message";

const SETUP = 'https://github.com/chodeus/spotify-to-plex/blob/main/docs/integrations/tidal.md';

type Props = {
    /** Whether Tidal is set up; undefined until that is known */
    readonly ready?: boolean
    /** How far the look-up is, while it runs */
    readonly looked?: { readonly done: number; readonly of: number }
    readonly problem?: string
    /** How many songs have a link, are not on Tidal, and were not looked up */
    readonly linked: number
    readonly notThere: number
    readonly notAsked: number
    readonly onCancel: () => void
}

/** What there is to say about the missing songs' Tidal links. */
export default function TidalMessages({ ready, looked, problem, linked, notThere, notAsked, onCancel }: Props) {
    if (looked)
        return <Message severity="info" title={`Looking for Tidal links: ${looked.done} of ${looked.of}`} action={{ label: 'Cancel', icon: <Close />, onClick: onCancel }} />;

    return (
        <>
            {ready === false &&
                <Message severity="info" title="Tidal is not set up" action={{ label: 'Open GitHub', icon: <OpenInNew />, href: SETUP }}>
                    Add your Tidal credentials to get Tidal links. The project page on GitHub shows how.
                </Message>
            }
            {!!problem && (!ready || notAsked > 0) && <Message severity="error" title={ready ? `${songCount(notAsked)} not looked up on Tidal` : 'Tidal links could not be loaded'}>First error: {problem}</Message>}
            {notThere > 0 && <Message severity="warning" title={`${songCount(notThere)} ${notThere === 1 ? 'is' : 'are'} not on Tidal`}>{linked > 0 && 'The links that were found are ready to download.'}</Message>}
        </>
    );
}
