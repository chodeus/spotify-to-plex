import axios from 'axios';
import { guideUrl } from './guideUrl';

type SignInProblem = {
    readonly text: string
    /** What Spotify or the app said, by name */
    readonly details: Record<string, string>
    readonly guide?: string
}

const AGAIN = 'Go back and connect again.';
const UNKNOWN = 'The app could not finish the sign-in. The technical details say why.';

const asText = (value: unknown) => typeof value === 'string' ? value : '';

function answerProblem(error: string, description: string) {
    if (error === 'invalid_grant') {
        if (/expired/i.test(description))
            return `The sign-in code has expired. ${AGAIN}`;

        if (/redirect/i.test(description))
            return 'The redirect address is not the one in your Spotify app. In the Spotify Developer Dashboard, make the redirect URI exactly the same as SPOTIFY_API_REDIRECT_URI. A slash at the end counts too.';

        return `The sign-in code is not valid, or it was used before. ${AGAIN}`;
    }

    if (error === 'invalid_client')
        return 'Spotify does not know this client ID and secret. Check SPOTIFY_API_CLIENT_ID and SPOTIFY_API_CLIENT_SECRET in the settings of the container.';

    if (error === 'unauthorized_client')
        return 'Your Spotify app may not sign in users this way. Check its settings in the Spotify Developer Dashboard.';

    return UNKNOWN;
}

/** Why the sign-in failed, for an error met while the code was exchanged. */
export function signInProblem(error: unknown): SignInProblem {
    if (axios.isAxiosError(error) && error.response) {
        const { data, status } = error.response;
        const code = asText(data?.error), description = asText(data?.error_description);

        return {
            text: answerProblem(code, description),
            details: { ...code && { error: code }, ...description && { error_description: description }, status: String(status) }
        };
    }

    if (axios.isAxiosError(error))
        return { text: 'The app could not reach Spotify. Check its internet connection, then go back and connect again.', details: { error: error.code || 'NETWORK_ERROR', error_description: error.message } };

    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('Invalid key length'))
        return { text: 'ENCRYPTION_KEY must have 64 characters: the digits 0 to 9 and the letters a to f. Check it in the settings of the container.', details: { error: 'invalid_key_length', error_description: message }, guide: guideUrl('spotify/users#encryption') };

    return { text: UNKNOWN, details: { error: 'internal_error', error_description: message } };
}

/** Why the sign-in failed, when Spotify sent back an error, or nothing, in place of the code. */
export function noCodeProblem(error?: string, description?: string): SignInProblem {
    if (!error)
        return { text: `Spotify sent no sign-in code. ${AGAIN}`, details: { error: 'missing_code' } };

    const text = error === 'access_denied' ? 'The app was not allowed to use the Spotify account. To allow it, go back and connect again.' : `Spotify did not finish the sign-in. ${AGAIN}`;

    return { text, details: { error, ...description && { error_description: description } } };
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** The page for a failed sign-in: Spotify sends the browser to the API, so none of the app's own pages is open. */
export function signInErrorPage({ text, details, guide }: SignInProblem) {
    const lines = Object.entries(details).map(([name, value]) => escapeHtml(`${name}: ${value}`));

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Spotify was not connected - Playlists to Plex</title>
    <style>
        :root { color-scheme: dark; }
        body { max-width: 640px; margin: 0 auto; padding: 48px 28px; background: #121212; color: #f4f4f4; font: 16px/1.4 'Noto Sans', sans-serif; overflow-wrap: anywhere; }
        h1 { margin: 0 0 16px; font-size: 32px; font-weight: 500; line-height: 1.15; }
        p { margin: 0 0 16px; color: #b4b4b4; }
        a, summary { color: #edaf07; }
        summary { width: fit-content; cursor: pointer; font-size: 15px; }
        pre { margin: 8px 0 0; color: #b4b4b4; font-size: 14px; white-space: pre-wrap; }
        .back { display: inline-block; margin-top: 24px; padding: 12px 16px; border-radius: 4px; background: #edaf07; color: #1a1400; font-size: 14px; font-weight: 500; text-decoration: none; }
    </style>
</head>
<body>
    <h1>Spotify was not connected</h1>
    <p>${escapeHtml(text)}</p>
    ${guide ? `<p><a href="${escapeHtml(guide)}">How to make the key</a></p>` : ''}
    <details>
        <summary>Technical details</summary>
        <pre>${lines.join('\n')}</pre>
    </details>
    <a class="back" href="/sources">Back to Sources</a>
</body>
</html>`;
}
