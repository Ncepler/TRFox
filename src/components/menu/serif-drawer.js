/* The serif side drawer, from the menu-navigations library: a sheet grows out
   of the round menu button while the page darkens and blurs behind it.
   The library's own logo is left out -- the site header (Nav.tsx) draws it. */
import { h, icon, anchor, list, toggle, newId, engine, growFrom } from "./menu-core.js";

const nav = (cls, id, ...kids) => h("nav.mn-panel" + cls, { id, "aria-label": "Main" }, ...kids);

/* 6. Serif side drawer. */
export function serifDrawer(o) {
  const id = newId(), button = toggle(id), n = o.links.length;
  const panel = nav("", id, h("div.mn-body", {}, list("mn-links", o.links.map((l, i) => anchor("a.mn-link", l, i))),
    h("div.mn-foot", {}, list("mn-small", (o.small || []).map((l, i) => anchor("a.mn-arrive", l, n + i, l.label, l.target && icon("out")))), list("mn-legal", (o.legal || []).map((l) => anchor("a.mn-arrive", l, n + 3))))));
  return engine("serif", { bar: h("div.mn-bar", {}, button), panel, scrim: h("div.mn-scrim"), button }, o, { grow: () => growFrom(panel, button.querySelector(".mn-icons")) });
}
