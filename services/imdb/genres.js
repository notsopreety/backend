// IMDb genre list and normalization.
// advancedTitleSearch wants the exact genre display text ("Sci-Fi", case-sensitive),
// so user input ("action", "sci fi") is mapped to the canonical value here.

// Canonical IMDb genre display texts.
const GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Biography",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "Film-Noir",
  "History",
  "Horror",
  "Music",
  "Musical",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Short",
  "Sport",
  "Thriller",
  "War",
  "Western",
];

const normalizeKey = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

const GENRE_BY_KEY = new Map(GENRES.map((genre) => [normalizeKey(genre), genre]));

/**
 * Map user input to the canonical IMDb genre text, or null if unsupported.
 * Accepts any case and ignores spaces/hyphens ("sci fi" -> "Sci-Fi").
 */
const canonicalGenre = (value) => {
  if (!value || typeof value !== "string") return null;
  return GENRE_BY_KEY.get(normalizeKey(value)) ?? null;
};

module.exports = { GENRES, canonicalGenre };
