// GraphQL queries for IMDb's public web API (api.graphql.imdb.com).
// Kept in one query per operation so a title/search is fetched in a single upstream round trip.

// Full title details fetched in one round trip.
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

// Genre-filtered search via advancedTitleSearch constraints (exact genre display text).
// Constraints are triple-checked: genre AND optional title type AND optional search term.
const GENRE_SEARCH_QUERY = `
  query ImdbGenreSearch($first: Int!, $after: String, $constraints: AdvancedTitleSearchConstraints) {
    advancedTitleSearch(first: $first, after: $after, constraints: $constraints) {
      total
      edges { node { title {
        id titleText { text } originalTitleText { text } titleType { id text }
        releaseYear { year } ratingsSummary { aggregateRating voteCount }
        primaryImage { url } titleGenres { genres { genre { text } } }
        plot { plotText { plainText } }
      } } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

// Top 10 on IMDb this week (topMeterTitles). Filter enum: ALL | MOVIE | TV.
const TOP_METER_QUERY = `
  query ImdbTopMeter($first: Int!, $after: String, $type: TopMeterTitlesType) {
    topMeterTitles(first: $first, after: $after, filter: { topMeterTitlesType: $type }) {
      edges { node {
        id titleText { text } originalTitleText { text } titleType { id text }
        releaseYear { year } ratingsSummary { aggregateRating voteCount }
        primaryImage { url } titleGenres { genres { genre { text } } }
        meterRanking { currentRank rankChange { changeDirection difference } }
      } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

// All-time chart titles (used for Top picks stand-in: TOP_RATED_MOVIES).
const CHART_TITLES_QUERY = `
  query ImdbChartTitles($first: Int!, $after: String) {
    chartTitles(first: $first, after: $after, chart: { chartType: TOP_RATED_MOVIES }) {
      edges { currentRank node {
        id titleText { text } originalTitleText { text } titleType { id text }
        releaseYear { year } ratingsSummary { aggregateRating voteCount }
        primaryImage { url } titleGenres { genres { genre { text } } }
      } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

// Trending people (STARmeter).
const TOP_METER_NAMES_QUERY = `
  query ImdbTrendingPeople($first: Int!, $after: String) {
    topMeterNames(first: $first, after: $after) {
      edges { node {
        id nameText { text } canonicalUrl
        primaryImage { url width height }
        birthDate { date }
        meterRanking { currentRank rankChange { difference changeDirection } }
      } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

// Coming soon titles (upcoming TV shows / movies).
const COMING_SOON_QUERY = `
  query ImdbComingSoon($first: Int!, $after: ID, $type: ComingSoonType!, $date: Date!) {
    comingSoon(first: $first, after: $after, comingSoonType: $type, releasingOnOrAfter: $date) {
      edges { node {
        id titleText { text } originalTitleText { text } titleType { id text }
        releaseYear { year } releaseDate { year month day }
        ratingsSummary { aggregateRating voteCount }
        primaryImage { url } titleGenres { genres { genre { text } } }
        plot { plotText { plainText } }
      } }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

module.exports = {
  TITLE_QUERY,
  SEARCH_QUERY,
  GENRE_SEARCH_QUERY,
  TOP_METER_QUERY,
  CHART_TITLES_QUERY,
  TOP_METER_NAMES_QUERY,
  COMING_SOON_QUERY,
};
