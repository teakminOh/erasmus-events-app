// Erasmus profile (F23): home countries and languages a student can pick. ISO codes, as the API stores them;
// the names come from the browser, so they need no translation table.
export const COUNTRIES = ['AT', 'BE', 'BG', 'BR', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GR',
  'HR', 'HU', 'IE', 'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MK', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'RS', 'SE', 'SI',
  'SK', 'TR', 'UA', 'US'];
export const LANGUAGES = ['en', 'pt', 'es', 'fr', 'de', 'it', 'nl', 'pl', 'cs', 'sk', 'ro', 'el', 'tr', 'uk', 'sv', 'hu'];
export const MAX_LANGUAGES = 6;

const regions = new Intl.DisplayNames(['en'], { type: 'region' });
const languages = new Intl.DisplayNames(['en'], { type: 'language' });

export const countryName = code => (code ? regions.of(code) : '');
export const languageName = code => languages.of(code);

/** Countries sorted by their English name, for the select. */
export const sortedCountries = () => [...COUNTRIES].sort((a, b) => countryName(a).localeCompare(countryName(b)));
