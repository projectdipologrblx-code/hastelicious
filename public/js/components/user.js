import { html } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { avatar } from './avatar.js';
import { primaryBadge } from './badges.js';
/** Verified = recognition of the official account only. It never implies owner or moderator authority. */
export const verifiedBadge = () => html`<span class="vb" role="img" aria-label="Verified account" title="Verified: official account of Haste. Verification is recognition only; it grants no owner or moderator authority.">${icon('check')}</span>`;
export const nameWithBadge = (u) => html`${u.displayName}${u.verified ? verifiedBadge() : ''}${primaryBadge(u)}`;
export const userLink = (u, size = 40) => html`<a class="who" href="/user/${u.id}">${avatar(u, size)}<span><b>${nameWithBadge(u)}</b><small>@${u.username}</small></span></a>`;
