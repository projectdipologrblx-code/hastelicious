import { html } from '../lib/html.js';
import { icon } from '../lib/icons.js';
/** Member search entry point. It searches people only, which is what the API supports, and says so. */
export const searchForm = () => html`<form class="search" role="search" data-search>${icon('search')}<input class="in" type="search" name="q" aria-label="Search members" placeholder="Search members" maxlength="50" enterkeyhint="search" autocomplete="off"></form>`;
export function initSearch(navigate) {
  document.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-search]')) return;
    e.preventDefault();
    const q = new FormData(e.target).get('q').trim();
    navigate(q ? `/members?q=${encodeURIComponent(q)}` : '/members?focus=1');
  });
}
