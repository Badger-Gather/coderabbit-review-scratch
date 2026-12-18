/* The Connect photos provider: the original behaviour, unchanged. Profile photos live in
 * Connect; SPILL pulls the current photo per person and pushes a member's own upload back,
 * over the signed server-to-server contract (lib/intranet.mjs, contract §9/§10). The db
 * handle the seam passes is the caller's, which only the standalone provider needs. */

import { profilePhotos as pull, setProfilePhotos as push } from "../intranet.mjs";

export const profilePhotos = (_db, subjects) => pull(subjects);
export const setProfilePhotos = (_db, offers) => push(offers);
