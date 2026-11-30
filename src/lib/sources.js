// Source lines shown at the bottom of every chart. Non-breaking spaces keep "n = …" on one line.

export const CITY_SOURCE = 'Source: City of Toronto, Toronto Community Survey (weighted, n\u00a0=\u00a07,222)';

/** Live student count, so it includes the reader once they add their answers. @param {number} n */
export const studentSource = (n) => `Source: our survey of U of T undergraduates, 4 November 2026 (n\u00a0=\u00a0${n})`;
