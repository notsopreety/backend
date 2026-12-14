const httpClient = require("../utils/httpClient");
const ApiError = require("../utils/apiError");
const withRetry = require("../utils/retry");

const IMDB_GRAPHQL_URL = "https://api.graphql.imdb.com/";

const IMDB_HEADERS = {
  "content-type": "application/json",
  origin: "https://www.imdb.com",
  referer: "https://www.imdb.com/",
  "x-imdb-client-name": "imdb-web-next",
  "x-imdb-user-country": "US",
  "x-imdb-user-language": "en-US",
};

// Kept in one query so a title is fetched in a single upstream round trip.
const TITLE_QUERY = `
  query ImdbTitle($id: ID!) {
    title(id: $id) {
      id
      titleText { text }
      originalTitleText { text }
      titleType { id text isSeries isEpisode canHaveEpisodes }
      isAdult
      releaseYear { year endYear }
      releaseDate { year month day country { id text } }
      runtime { seconds displayableProperty { value { plainText } } }
      certificate { rating }
      ratingsSummary { aggregateRating voteCount topRanking { rank } }
      meterRanking { currentRank rankChange { changeDirection difference } }
      genres { genres { id text } }
      plot { plotText { plainText } }
      primaryImage { id url width height caption { plainText } }
      images(first: 24) { total edges { node { id url width height caption { plainText } } } }
      primaryImages(first: 24) { total edges { node { id image { url width height } } } }
      countriesOfOrigin { countries { id text } }
      spokenLanguages { spokenLanguages { id text } }
      keywords(first: 50) { total edges { node { text } } }
      credits(first: 30) { total edges { node {
        name { id nameText { text } primaryImage { url } }
        category { id text }
        ... on Cast { characters { name } }
      } } }
      principalCreditsV2 { grouping { text groupingId } totalCredits credits { name { id nameText { text } } } }
      companyCredits(first: 30) { total edges { node { company { id companyText { text } } category { id text } } } }
      technicalSpecifications {
        aspectRatios { items { aspectRatio } }
        colorations { items { text } }
        soundMixes { items { text } }
      }
      productionBudget { budget { amount currency } }
      domesticGross: lifetimeGross(boxOfficeArea: DOMESTIC) { total { amount currency } }
      worldwideGross: lifetimeGross(boxOfficeArea: WORLDWIDE) { total { amount currency } }
      openingWeekendGross(boxOfficeArea: DOMESTIC) { gross { total { amount currency } } weekendEndDate }
      prestigiousAwardSummary { award { text } wins nominations }
      moreLikeThisTitles(first: 12) { edges { node {
        id titleText { text } originalTitleText { text } titleType { id text }
        releaseYear { year } ratingsSummary { aggregateRating voteCount }
        primaryImage { url } titleGenres { genres { genre { text } } }
      } } }
      trivia(first: 10) { total edges { node { text { plainText } } } }
      goofs(first: 10) { total edges { node { text { plainText } category { text } } } }
      quotes(first: 10) { total edges { node { lines { text } } } }
      faqs(first: 10) { total edges { node { question { plainText } answer { plainText } } } }
      soundtrack(first: 10) { total edges { node { text comments { plainText } } } }
      akas(first: 20) { total edges { node { text } } }
      filmingLocations(first: 20) { total edges { node { text } } }
      episodes {
        displayableSeasons(first: 20) { total edges { node { season } } }
        seasons { number }
        episodes(first: 100) { total edges { node {
          id titleText { text } releaseYear { year } ratingsSummary { aggregateRating voteCount }
          series { displayableEpisodeNumber { displayableSeason { season } episodeNumber { episodeNumber } } }
        } } }
        isOngoing
        years { year }
      }
    }
  }
`;

// IMDb's own search page uses mainSearch with type: TITLE (titles only, all title types).
const SEARCH_QUERY = `
  query ImdbSearch($query: String!, $first: Int!, $after: String) {
    mainSearch(first: $first, after: $after, options: { searchTerm: $query, type: TITLE }) {
      edges { node { entity { ... on Title {
        id titleText { text } originalTitleText { text } titleType { id text }
        releaseYear { year } ratingsSummary { aggregateRating voteCount }
        primaryImage { url } titleGenres { genres { genre { text } } }
        plot { plotText { plainText } }
      } } } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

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

/**
 * IMDb Title Service
 * Uses IMDb's public GraphQL endpoint (the same one imdb.com calls) to fetch a full title payload.
 */
class ImdbService {
  /**
   * Single upstream round trip with retry and GraphQL error handling.
   * @param {string} query
   * @param {Object} variables
   * @returns {Promise<Object>}
   */
  async execute(query, variables) {
    const response = await withRetry(
      () =>
        httpClient.post(
          IMDB_GRAPHQL_URL,
          { query, variables },
          { headers: IMDB_HEADERS, timeout: 20000 }
        ),
      "IMDb"
    );

    const payload = response.data || {};

    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      throw ApiError.badGateway("IMDb could not return this result.");
    }

    return payload.data || {};
  }

  /**
   * @param {string} id - IMDb title ID (tt...)
   * @returns {Promise<Object>}
   */
  async getTitle(id) {
    const data = await this.execute(TITLE_QUERY, { id });

    if (!data.title) {
      throw ApiError.notFound(`IMDb title '${id}' was not found`);
    }

    return mapTitle(data.title);
  }

  /**
   * @param {Object} params
   * @param {string} params.q - Search term
   * @param {number} params.limit - Page size
   * @param {string} [params.after] - Cursor from a previous response
   * @returns {Promise<Object>}
   */
  async search({ q, limit, after }) {
    const data = await this.execute(SEARCH_QUERY, { query: q, first: limit, after });
    const search = data.mainSearch || {};

    return {
      query: q,
      count: list(search).length,
      hasNextPage: Boolean(search.pageInfo?.hasNextPage),
      nextCursor: search.pageInfo?.endCursor ?? null,
      results: list(search).map((edge) => mapSearchResult(edge.entity)),
    };
  }
}

module.exports = new ImdbService();
