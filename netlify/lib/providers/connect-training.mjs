/* The Connect training provider: the original behaviour, unchanged. Training sessions are
 * Connect's, exported over the signed server-to-server contract (lib/intranet.mjs) and
 * applied by domain/training.mjs as a snapshot. The db handle the seam passes is the
 * caller's, which only the standalone provider needs. */

import { trainingEvents as events } from "../intranet.mjs";

export const trainingEvents = (_db, sinceVersion) => events(sinceVersion);
