// Public entry point for the data layer.
export { parseCsv } from './parse.js';
export { modelFromTexts, buildModel } from './model.js';
export { checkConsistency, totalsFromSubmissions, totalsFromStandings } from './validate.js';
export { summary, raceSeries, roundDetail, voteMatrix, playerProfile, allProfiles, archiveRows } from './stats.js';
export { computeAwards } from './awards.js';
