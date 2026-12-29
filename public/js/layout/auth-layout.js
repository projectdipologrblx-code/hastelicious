import { html } from '../lib/html.js';
import { icon } from '../lib/icons.js';
export function authLayout({ content }) {
  return html`<main class="auth" id="main"><section class="card"><div class="brand"><span class="mark">${icon('smile')}</span>Hastelicious</div><div class="stack" data-main>${content}</div></section></main>`;
}
