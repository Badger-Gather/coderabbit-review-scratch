/* The resources provider seam: resourceExport(db, sinceVersion) -> Promise<export>, where
 * an export is the catalogue snapshot shape domain/resources.mjs applies
 * ({ schema, catalogVersion, resources: [...], publication } or { unchanged: true }).
 * The db handle is the caller's: the standalone provider builds its export from this
 * instance's own tables. Connect's provider ignores it. */

import * as connect from "./connect-resources.mjs";
import * as standalone from "./standalone-resources.mjs";
import { providerKind } from "./index.mjs";

const impl = providerKind("resources") === "standalone" ? standalone : connect;

export const resourceExport = impl.resourceExport;
