/** Files that hold tokens, or an address that is a secret. */
export const SECRET_FILES = ['plex.json', 'spotify.json', 'notifications.json'];

/** Only the user that the app runs as may read and write them. */
export const SECRET_MODE = 0o600;
