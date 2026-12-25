import axios from 'axios';

const WEBHOOK = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/;

/** Only an address of Discord itself, so the app cannot be told to post anywhere else. */
export function isDiscordWebhook(address: unknown): address is string {
    return typeof address === 'string' && WEBHOOK.test(address);
}

/** The text on one line and cut to a length, with no part of it read as Discord's formatting. */
export function discordText(text: string, longest: number) {
    let line = '';

    // By whole characters, escaped: Discord counts the backslashes, and half an emoji is not valid text
    for (const character of text.replaceAll(/\s+/g, ' ').trim()) {
        const next = character.replace(/[*<>[\\\]_`|~]/, String.raw`\$&`);
        if (line.length + next.length > longest)
            return `${line}…`;

        line += next;
    }

    return line;
}

const isUnknown = (error: unknown) => axios.isAxiosError(error) && [401, 404].includes(error.response?.status ?? 0);

/** False when Discord answers that it has no such webhook; true also when it does not answer. */
export async function knowsWebhook(webhook: string) {
    try {
        await axios.get(webhook, { timeout: 5000, maxRedirects: 0 });
    } catch (error) {
        return !isUnknown(error);
    }

    return true;
}

/** Posts one message. An error it throws never holds the address, which is a secret. */
export async function sendDiscord(webhook: string, title: string, lines: string[]) {
    try {
        await axios.post(webhook, { embeds: [{ title, description: lines.join('\n') }], allowed_mentions: { parse: [] } }, { timeout: 10_000, maxRedirects: 0 });
    } catch (error) {
        if (isUnknown(error))
            throw new Error('Discord does not know this webhook. It may have been deleted there.');

        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        throw new Error(status ? `Discord refused the message (error ${status}).` : 'Discord could not be reached.');
    }
}
