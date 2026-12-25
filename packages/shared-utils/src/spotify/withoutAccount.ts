import { RateLimitExceededError } from "./RateLimitExceededError";

/** Why an item did not load without the account it was added from: the reason alone would blame the scraper for a private playlist. */
export function withoutAccount(error: unknown, user?: string) {
    if (!user || error instanceof RateLimitExceededError)
        return error;

    const reason = error instanceof Error ? error.message : String(error);

    return new Error(`The Spotify account that this was added from could not be used. If it is a private playlist, connect that account again on the Sources page. ${reason}`);
}
