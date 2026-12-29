import { html } from '../lib/html.js';
/** Designed state for areas whose back end belongs to a later roadmap phase. */
export const unavailable = (title, heading, text) => ({
  title,
  view: () => html`<section class="card soon"><div class="sky" aria-hidden="true"></div><div class="stack"><h1>${heading}</h1><p class="mu">${text}</p><p><b>Not open yet.</b></p><div class="row"><a class="btn" href="/">Back to the feed</a><a class="btn ghost" href="/members">Find members</a></div></div></section>`
});
