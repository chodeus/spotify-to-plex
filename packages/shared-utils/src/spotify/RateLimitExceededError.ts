/** Spotify still limits the app after the waits a caller asked for. */
export class RateLimitExceededError extends Error {
    public constructor() {
        super('Spotify is limiting requests. Try again in a few minutes.');
        this.name = 'RateLimitExceededError';
    }
}
