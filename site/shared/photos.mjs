/* A profile photo someone uploads in the portal (Account › Profile Photo; the owner, 17 October 2026: "I also want an
 * option to upload a profile photo yourself on the SPILL portal and have it sync with connect"). The browser makes it
 * a square JPEG of at most UPLOAD_SIDE pixels and UPLOAD_MAX_CHARS characters as a data URL (portal/photo-upload.js);
 * the server refuses anything else (netlify/lib/domain/photos.mjs › uploadOwnPhoto). UPLOAD_MAX_CHARS is Connect's own
 * limit for an uploaded photo (its PHOTO_MAX_CHARS, contract §14), so a photo SPILL keeps is one Connect will take. */

export const UPLOAD_MAX_CHARS = 24000;
export const UPLOAD_SIDE = 256;
export const UPLOAD_PREFIX = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
