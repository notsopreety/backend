/**
 * Format milliseconds as m:ss. Returns null for missing/invalid input.
 * @param {number} ms
 * @returns {string|null}
 */
const formatDuration = (ms) => {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
};

module.exports = formatDuration;
