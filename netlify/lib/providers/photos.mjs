/* The photos provider seam. Both providers expose the Connect contract's shapes:
 *
 *   profilePhotos(db, subjects) -> Promise<[{ sub, version, url, dataUrl }]>
 *   setProfilePhotos(db, offers) -> Promise<{ results: [{ ref, outcome, photoVersion }] }>
 * where an offer is { ref, sub, dataUrl }, under the same size discipline
 * domain/photos.mjs enforces on every photo it stores. The db handle is the caller's:
 * the standalone provider reads and writes this instance's own photo store. Connect's
 * provider ignores it.
 */

import * as connect from "./connect-photos.mjs";
import * as standalone from "./standalone-photos.mjs";
import { providerKind } from "./index.mjs";

const impl = providerKind("photos") === "standalone" ? standalone : connect;

export const profilePhotos = impl.profilePhotos;
export const setProfilePhotos = impl.setProfilePhotos;
