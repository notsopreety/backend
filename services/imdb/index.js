// IMDb service entry point.
// Keeps a single import path (`services/imdb`) while the implementation lives
// in separate files: client.js, queries.js, mappers.js, service.js.

const imdbService = require("./service");

module.exports = imdbService;
