/* Response mappers for IMDb GraphQL payloads.
 * Each mapper converts a raw IMDb GraphQL node into a clean, API-ready shape.
 */

const plainText = (value) => value?.plainText ?? value?.text ?? null;

const list = (connection) =>
  connection && Array.isArray(connection.edges)
    ? connection.edges.map((edge) => edge?.node).filter(Boolean)
    : [];

const total = (connection) =>
  connection && typeof connection.total === "number" ? connection.total : null;

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const mapImage = (image) =>
  image
    ? {
        id: image.id ?? null,
        url: image.url ?? null,
        width: image.width ?? null,
        height: image.height ?? null,
        caption: plainText(image.caption),
      }
    : null;

const mapMoney = (money) =>
  money && money.total
    ? { amount: money.total.amount ?? null, currency: money.total.currency ?? null }
    : null;

const mapReleaseDate = (release) => {
  if (!release) return null;
  const { year, month, day } = release;
  const date =
    year && month && day
      ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      : null;

  return {
    date,
    year: year ?? null,
    month: month ?? null,
    day: day ?? null,
    country: release.country?.text ?? null,
  };
};

const mapCredit = (credit) => ({
  id: credit.name?.id ?? null,
  name: plainText(credit.name?.nameText),
  category: credit.category?.text ?? null,
  categoryId: credit.category?.id ?? null,
  characters: Array.isArray(credit.characters)
    ? credit.characters.map((character) => character?.name).filter(Boolean)
    : [],
  image: credit.name?.primaryImage?.url ?? null,
});

const mapPrincipalCredit = (group) => ({
  group: group.grouping?.text ?? null,
  total: group.totalCredits ?? null,
  people: (group.credits || []).map((credit) => ({
    id: credit.name?.id ?? null,
    name: plainText(credit.name?.nameText),
  })),
});

const mapCompany = (credit) => ({
  id: credit.company?.id ?? null,
  name: plainText(credit.company?.companyText),
  category: credit.category?.text ?? null,
});

const mapTitleSummary = (title) => ({
  id: title.id,
  url: title.id ? `https://www.imdb.com/title/${title.id}/` : null,
  title: plainText(title.titleText),
  originalTitle: plainText(title.originalTitleText),
  type: title.titleType?.text ?? null,
  year: title.releaseYear?.year ?? null,
  rating: title.ratingsSummary?.aggregateRating ?? null,
  votes: title.ratingsSummary?.voteCount ?? null,
  poster: title.primaryImage?.url ?? null,
  genres: (title.titleGenres?.genres || []).map((genre) => genre.genre?.text).filter(Boolean),
});

const mapSearchResult = (title) => ({
  ...mapTitleSummary(title),
  plot: plainText(title.plot?.plotText),
});

const mapEpisode = (episode) => {
  const number = episode.series?.displayableEpisodeNumber;

  return {
    id: episode.id,
    title: plainText(episode.titleText),
    year: episode.releaseYear?.year ?? null,
    season: toNumber(number?.displayableSeason?.season),
    episode: toNumber(number?.episodeNumber?.episodeNumber),
    rating: episode.ratingsSummary?.aggregateRating ?? null,
    votes: episode.ratingsSummary?.voteCount ?? null,
  };
};

const mapEpisodes = (episodes) => {
  if (!episodes) return null;

  return {
    total: episodes.episodes?.total ?? null,
    seasons: (episodes.seasons || []).map((season) => season.number).filter(Number.isFinite),
    years: (episodes.years || []).map((year) => year.year).filter(Number.isFinite),
    isOngoing: Boolean(episodes.isOngoing),
    items: list(episodes.episodes).map(mapEpisode),
  };
};

/**
 * Full title mapper.
 * Converts a raw IMDb title GraphQL node into the normalized API response shape.
 * @param {Object} title - Raw title node from GraphQL
 * @returns {Object}
 */
const mapTitle = (title) => ({
  source: "imdb",
  id: title.id,
  url: `https://www.imdb.com/title/${title.id}/`,
  title: plainText(title.titleText),
  originalTitle: plainText(title.originalTitleText),
  type: {
    id: title.titleType?.id ?? null,
    name: title.titleType?.text ?? null,
    isSeries: Boolean(title.titleType?.isSeries),
    isEpisode: Boolean(title.titleType?.isEpisode),
    canHaveEpisodes: Boolean(title.titleType?.canHaveEpisodes),
  },
  isAdult: Boolean(title.isAdult),
  year: title.releaseYear?.year ?? null,
  endYear: title.releaseYear?.endYear ?? null,
  releaseDate: mapReleaseDate(title.releaseDate),
  runtime: {
    seconds: title.runtime?.seconds ?? null,
    display: plainText(title.runtime?.displayableProperty?.value),
  },
  certificate: title.certificate?.rating ?? null,
  rating: {
    score: title.ratingsSummary?.aggregateRating ?? null,
    votes: title.ratingsSummary?.voteCount ?? null,
    rank: title.ratingsSummary?.topRanking?.rank ?? null,
    popularityRank: title.meterRanking?.currentRank ?? null,
    rankChange: title.meterRanking?.rankChange
      ? {
          direction: title.meterRanking.rankChange.changeDirection ?? null,
          difference: title.meterRanking.rankChange.difference ?? null,
        }
      : null,
  },
  genres: (title.genres?.genres || []).map((genre) => genre.text).filter(Boolean),
  plot: plainText(title.plot?.plotText),
  poster: mapImage(title.primaryImage),
  images: {
    total: total(title.images),
    items: list(title.images).map(mapImage),
  },
  posters: {
    total: total(title.primaryImages),
    items: list(title.primaryImages).map((poster) => ({
      id: poster.id ?? null,
      ...mapImage(poster.image),
    })),
  },
  countries: (title.countriesOfOrigin?.countries || [])
    .map((country) => country.text ?? country.id)
    .filter(Boolean),
  languages: (title.spokenLanguages?.spokenLanguages || [])
    .map((language) => language.text ?? language.id)
    .filter(Boolean),
  keywords: {
    total: total(title.keywords),
    items: list(title.keywords).map((keyword) => keyword.text).filter(Boolean),
  },
  credits: {
    total: total(title.credits),
    items: list(title.credits).map(mapCredit),
  },
  principalCredits: (title.principalCreditsV2 || []).map(mapPrincipalCredit),
  companies: {
    total: total(title.companyCredits),
    items: list(title.companyCredits).map(mapCompany),
  },
  technical: {
    aspectRatios: (title.technicalSpecifications?.aspectRatios?.items || [])
      .map((item) => item.aspectRatio)
      .filter(Boolean),
    colorations: (title.technicalSpecifications?.colorations?.items || [])
      .map((item) => item.text)
      .filter(Boolean),
    soundMixes: (title.technicalSpecifications?.soundMixes?.items || [])
      .map((item) => item.text)
      .filter(Boolean),
  },
  boxOffice: {
    budget: mapMoney(title.productionBudget?.budget),
    domestic: mapMoney(title.domesticGross),
    worldwide: mapMoney(title.worldwideGross),
    openingWeekend: title.openingWeekendGross
      ? {
          ...mapMoney(title.openingWeekendGross.gross),
          weekendEndDate: title.openingWeekendGross.weekendEndDate ?? null,
        }
      : null,
  },
  awards: title.prestigiousAwardSummary
    ? {
        award: title.prestigiousAwardSummary.award?.text ?? null,
        wins: title.prestigiousAwardSummary.wins ?? null,
        nominations: title.prestigiousAwardSummary.nominations ?? null,
      }
    : null,
  similarTitles: list(title.moreLikeThisTitles).map(mapTitleSummary),
  trivia: {
    total: total(title.trivia),
    items: list(title.trivia).map((item) => plainText(item.text)).filter(Boolean),
  },
  goofs: {
    total: total(title.goofs),
    items: list(title.goofs).map((item) => ({
      text: plainText(item.text),
      category: item.category?.text ?? null,
    })),
  },
  quotes: {
    total: total(title.quotes),
    items: list(title.quotes).map((quote) =>
      (quote.lines || []).map((line) => line.text).filter(Boolean)
    ),
  },
  faqs: {
    total: total(title.faqs),
    items: list(title.faqs).map((faq) => ({
      question: plainText(faq.question),
      answer: plainText(faq.answer),
    })),
  },
  soundtrack: {
    total: total(title.soundtrack),
    items: list(title.soundtrack).map((track) => ({
      title: track.text ?? null,
      comments: (track.comments || []).map((comment) => plainText(comment)).filter(Boolean),
    })),
  },
  akas: {
    total: total(title.akas),
    items: list(title.akas).map((aka) => aka.text).filter(Boolean),
  },
  filmingLocations: {
    total: total(title.filmingLocations),
    items: list(title.filmingLocations).map((location) => location.text).filter(Boolean),
  },
  episodes: mapEpisodes(title.episodes),
});

const mapRankChange = (meterRanking) =>
  meterRanking?.rankChange
    ? {
        direction: meterRanking.rankChange.changeDirection ?? null,
        difference: meterRanking.rankChange.difference ?? null,
      }
    : null;

// Title summary plus STARmeter-style rank (topMeterTitles nodes).
const mapMeterTitle = (title) => ({
  ...mapTitleSummary(title),
  rank: title.meterRanking?.currentRank ?? null,
  rankChange: mapRankChange(title.meterRanking),
});

// Chart title edge: rank lives on the edge, title on the node (chartTitles).
const mapChartTitle = (edge) => ({
  ...mapTitleSummary(edge.node),
  rank: edge.currentRank ?? null,
});

// Trending person (topMeterNames node).
const mapMeterName = (name) => ({
  id: name.id,
  name: plainText(name.nameText),
  url: name.canonicalUrl ?? null,
  image: name.primaryImage?.url ?? null,
  birthDate: name.birthDate?.date ?? null,
  rank: name.meterRanking?.currentRank ?? null,
  rankChange: mapRankChange(name.meterRanking),
});

// Coming-soon title: search summary plus release date.
const mapComingSoonTitle = (title) => ({
  ...mapSearchResult(title),
  releaseDate: mapReleaseDate(title.releaseDate),
});

module.exports = {
  plainText,
  list,
  total,
  toNumber,
  mapImage,
  mapMoney,
  mapReleaseDate,
  mapCredit,
  mapPrincipalCredit,
  mapCompany,
  mapTitleSummary,
  mapSearchResult,
  mapEpisode,
  mapEpisodes,
  mapTitle,
  mapMeterTitle,
  mapChartTitle,
  mapMeterName,
  mapComingSoonTitle,
};
