/* The Connect resources provider: the original behaviour, unchanged — the catalogue is
 * Connect's, read over the signed contract (lib/intranet.mjs). The db handle the seam
 * passes is the caller's, which only the standalone provider needs. */

import { resourceExport as exp } from "../intranet.mjs";

export const resourceExport = (_db, sinceVersion) => exp(sinceVersion);
