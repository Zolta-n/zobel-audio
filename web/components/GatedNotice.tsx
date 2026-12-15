import { CONTACT_EMAIL } from "@/lib/legal";
import { gatedRouteNotice, mailtoHref } from "@/lib/gatedNotice";

/**
 * Explains why a visitor landed here after being redirected off an admin-only
 * route (`?upgrade=add|recollect`), and offers a mailto: request link.
 * Renders nothing for an absent or unrecognised param.
 */
export default function GatedNotice({
  param,
  componentName,
}: {
  param?: string | string[] | null;
  componentName?: string;
}) {
  const notice = gatedRouteNotice(typeof param === "string" ? param : null, componentName);
  if (!notice) return null;

  return (
    <div
      role="status"
      className="rounded-lg border px-4 py-3 text-sm"
      style={{
        borderColor: "var(--pa-status-warn-border, #d9a706)",
        background: "var(--pa-status-warn-bg, #fdf6e3)",
        color: "var(--pa-text)",
      }}
    >
      {notice.message}{" "}
      <a href={mailtoHref(CONTACT_EMAIL, notice.mailSubject, notice.mailBody)}>{notice.linkLabel}</a>.
    </div>
  );
}
