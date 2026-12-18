/* Assignment states the browser and the server both reason about (netlify/lib/domain/assignments.mjs keeps the rest). */

/* An offer still out: approved or sent, and its response not in yet (or sent back for revision). The send step lists
 * these to cancel with the final response, and only these can be cancelled. */
export const OUTSTANDING = ["approved", "offered", "accepted", "revision_requested", "dispatch_failed"];
