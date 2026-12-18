/* The training provider seam: trainingEvents(db, sinceVersion) ->
 * Promise<{ schema, version, tz, today, unchanged?, events? }>, the export shape
 * domain/training.mjs applies. The db handle is the caller's: the standalone provider
 * reads this instance's own tables. Connect's provider ignores it. */

import * as connect from "./connect-training.mjs";
import * as standalone from "./standalone-training.mjs";
import { providerKind } from "./index.mjs";

const impl = providerKind("training") === "standalone" ? standalone : connect;

export const trainingEvents = impl.trainingEvents;
