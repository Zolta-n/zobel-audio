// Pure helpers for the notice shown when a non-admin is redirected off a
// gated route (components/add and components/[id]/recollect add `?upgrade=`).
// Free of Next/Supabase imports so the repo-root test suite can import it.
//
// Spec collection costs API money, so these routes stay admin-only during the
// free launch. The notice says so and offers a way to ask for a device; it
// deliberately does not mention plans or prices (billing is not live).

export interface GatedNotice {
  message: string;
  linkLabel: string;
  mailSubject: string;
  mailBody: string;
}

/**
 * Notice copy keyed by the `?upgrade=` param the gated layouts set. Returns
 * null for an absent or unrecognised value, so a hand-typed query string
 * cannot inject copy into the page.
 */
export function gatedRouteNotice(
  param: string | null | undefined,
  componentName?: string,
): GatedNotice | null {
  switch (param) {
    case "add":
      return {
        message: "Adding components isn’t open to the public yet. Missing a device?",
        linkLabel: "Tell us",
        mailSubject: "Component request",
        mailBody: "Brand:\nModel:\nLink to the manufacturer's page (if you have one):\n",
      };
    case "recollect":
      return {
        message: "Re-collecting specs isn’t open to the public yet. Spotted a wrong or missing spec?",
        linkLabel: "Tell us",
        mailSubject: componentName ? `Spec correction: ${componentName}` : "Spec correction",
        mailBody: "Which value is wrong or missing, and where did you see the correct one?\n",
      };
    default:
      return null;
  }
}

/** Build a mailto: URL with an encoded subject and body. */
export function mailtoHref(to: string, subject: string, body: string): string {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
