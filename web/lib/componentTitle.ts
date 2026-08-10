// Pure helpers for building human-readable component names. No `server-only`
// import, so these are unit-testable from the root test suite.

/**
 * Lowercase, fold "&" to "and", then strip anything that isn't a letter or
 * digit. The ampersand step matters for real catalogue rows: the manufacturer
 * is stored as "Bowers & Wilkins" while a collected name may read
 * "Bowers and Wilkins 606".
 */
function normalize(s: string): string {
  return s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
}

/**
 * "Brand Model", without repeating a brand the name already carries.
 *
 * Roughly half the catalogue stores the manufacturer inside `name` too
 * ("Wharfedale" + "Wharfedale LINTON"), because it depends on how each source
 * page was worded when the component was collected. Prefixing unconditionally
 * would produce "Wharfedale Wharfedale LINTON" on those pages.
 *
 * Comparison ignores case, spacing and punctuation, so "Fezzaudio" also matches
 * a name beginning "Fezz Audio".
 */
export function fullComponentName(manufacturer: string | null | undefined, name: string): string {
  const brand = manufacturer?.trim();
  if (!brand) return name;
  if (normalize(name).startsWith(normalize(brand))) return name;
  return `${brand} ${name}`;
}
