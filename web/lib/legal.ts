/**
 * Single source of truth for the identity and dates shown on the legal pages,
 * so /privacy, /terms and /disclosure can never disagree with each other.
 */

/** Name of the natural person operating the site (the GDPR "controller"). */
export const SITE_OPERATOR = "Zoltán Németh";

/** Contact address for privacy, legal and general enquiries. */
export const CONTACT_EMAIL = "contact@zobel.audio";

/**
 * Postal address of the controller.
 *
 * GDPR Art. 13 requires the controller's *contact details*, which the email
 * above satisfies for a natural person — so the site is not exposed while
 * this is blank.
 *
 * The rule that will require an address is the e-commerce disclosure duty:
 * for a Hungarian operator that is Act CVIII of 2001 (Elkertv.), implementing
 * the EU E-Commerce Directive, which expects a service provider's name and
 * address. It bites properly once the site sells a service rather than only
 * carrying affiliate links.
 *
 * Left empty deliberately rather than invented. Fill it in on registering as
 * egyéni vállalkozó (the székhely address) — the same step needed before
 * taking payments. It renders automatically wherever the contact block
 * appears.
 */
export const POSTAL_ADDRESS = "";

export const SITE_NAME = "Zobel.Audio";
export const SITE_URL = "https://zobel.audio";

/** Date the legal documents were last revised (ISO, YYYY-MM-DD). */
export const LEGAL_LAST_UPDATED = "2026-08-10";

/**
 * The exact sentence the Amazon Associates Operating Agreement requires to be
 * displayed clearly and conspicuously wherever affiliate links appear. Do not
 * reword it — the wording is prescribed.
 */
export const AMAZON_DISCLOSURE = "As an Amazon Associate I earn from qualifying purchases.";
