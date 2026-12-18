/* The session the lean boot (boot.js) already proved, handed to the portal core
 * (app.js) so a signed-in visitor's first route does not ask `me` a second time.
 * Set once by the boot, taken once by the router's first session check, then gone:
 * every later check asks the server again, exactly as before. */
let bootMe = null;
export const setBootMe = (me) => { bootMe = me || null; };
export const takeBootMe = () => { const me = bootMe; bootMe = null; return me; };
