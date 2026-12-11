/**
 * Platform support contact, set at build time (`VITE_SUPPORT_PHONE`, `VITE_SUPPORT_EMAIL`).
 * Empty when not configured: screens then leave the line out rather than show a made-up contact.
 */
const read = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export const SUPPORT_PHONE = read(import.meta.env?.VITE_SUPPORT_PHONE);
export const SUPPORT_EMAIL = read(import.meta.env?.VITE_SUPPORT_EMAIL);
export const HAS_SUPPORT_CONTACT = Boolean(SUPPORT_PHONE || SUPPORT_EMAIL);
