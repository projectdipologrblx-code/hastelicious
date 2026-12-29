import { html } from '../lib/html.js';
export function authLayout({ content }) {
  return html`<main class="auth" id="main"><div class="sky scene" aria-hidden="true"><p>A calm corner for Haste and the community.</p></div><section class="card"><div class="brand"><span class="mark" aria-hidden="true"></span>Hastelicious</div><div class="stack" data-main>${content}</div></section></main>`;
}
