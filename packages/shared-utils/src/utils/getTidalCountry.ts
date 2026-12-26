/** The country in TIDAL_API_COUNTRY_CODE, or none: Tidal then picks one itself. */
export function getTidalCountry() {
    const country = process.env.TIDAL_API_COUNTRY_CODE?.trim().toUpperCase() ?? '';

    // Tidal takes two letters only
    return /^[A-Z]{2}$/.test(country) ? country : undefined;
}
