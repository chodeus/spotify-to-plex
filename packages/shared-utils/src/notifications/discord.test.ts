import axios, { AxiosError, type AxiosResponse } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { discordText, isDiscordWebhook, sendDiscord } from './discord';

const WEBHOOK = 'https://discord.com/api/webhooks/123456/se-cr_et';
afterEach(() => { vi.restoreAllMocks() });

describe('isDiscordWebhook', () => {
    it.each([WEBHOOK, 'https://discordapp.com/api/webhooks/1/a', 'https://canary.discord.com/api/v10/webhooks/1/a'])('takes %s', address => {
        expect(isDiscordWebhook(address)).toBe(true);
    });

    it.each(['', undefined, 'http://discord.com/api/webhooks/1/a', 'https://discord.com.evil.test/api/webhooks/1/a', 'https://evil.test/https://discord.com/api/webhooks/1/a', 'https://discord.com/api/webhooks/1/a/../../users', 'https://discord.com@evil.test/api/webhooks/1/a'])('refuses %s', address => {
        expect(isDiscordWebhook(address)).toBe(false);
    });
});

it('keeps a name on one line, without formatting, and cuts a long one', () => {
    expect(discordText('**Rock** [90s]\n_mix_', 100)).toBe(String.raw`\*\*Rock\*\* \[90s\] \_mix\_`);
    expect(discordText('abcdef', 4)).toBe('abcd…');
    expect(discordText('abc🎵🎵', 4)).toBe('abc…');
    // As Discord counts it
    expect(discordText('____', 4)).toBe(String.raw`\_\_…`);
});

it('mentions nobody, whatever a playlist is called', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValue({});
    await sendDiscord(WEBHOOK, 'Title', ['one', 'two']);

    expect(post).toHaveBeenCalledExactlyOnceWith(WEBHOOK, { embeds: [{ title: 'Title', description: 'one\ntwo' }], allowed_mentions: { parse: [] } }, expect.anything());
});

it.each([
    ['a deleted webhook', 404, 'Discord does not know this webhook. It may have been deleted there.'],
    ['another refusal', 429, 'Discord refused the message (error 429).'],
    ['no answer', undefined, 'Discord could not be reached.']
])('says what went wrong for %s, without the address', async (_case, status, message) => {
    vi.spyOn(axios, 'post').mockRejectedValue(new AxiosError(`failed for ${WEBHOOK}`, 'ERR', undefined, undefined, status ? { status } as AxiosResponse : undefined));

    await expect(sendDiscord(WEBHOOK, 'Title', [])).rejects.toThrow(new Error(message));
});
