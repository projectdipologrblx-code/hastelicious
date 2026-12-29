import { html } from '../lib/html.js';
/** Display only: titles always come from the server, ordered highest first. */
const TITLES = { owner: ['Owner', 'owner'], admin: ['Admin', 'admin'], moderator: ['Moderator', 'moderator'], star_creator: ['Star Creator', 'star-creator'], vip: ['VIP', 'vip'], content_creator: ['Content Creator', 'content-creator'], member: ['Member', 'member'] };
export const titleLabel = (k) => TITLES[k]?.[0] ?? '';
export const titlesOf = (u) => { const held = Object.keys(TITLES).filter((k) => u.titles?.includes(k)); return held.length ? held : ['member']; };
const img = (key, size, alt) => html`<img class="tb" src="/assets/badges/${TITLES[key][1]}.svg" width="${size}" height="${size}" alt="${alt}" title="${titleLabel(key)}">`;
export const primaryBadge = (u) => { const k = titlesOf(u)[0]; return img(k, 18, titleLabel(k)); };
/** Every held title with its name, for profile details. */
export const titleList = (u) => html`<ul class="titles" aria-label="Titles">${titlesOf(u).map((k) => html`<li>${img(k, 24, '')}<span>${titleLabel(k)}</span></li>`)}</ul>`;
