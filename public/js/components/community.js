import { html } from '../lib/html.js';
import { api } from '../services/index.js';
import { userLink } from './user.js';
/** Side-column blocks shared by Home, Explore and profiles. Only real API data; no rankings or activity claims. */
export const roomCard = () => html`<section class="card stack"><h2>Community Chat</h2><p class="mu">One live room. Messages are temporary and fade after everyone leaves.</p><a class="btn sm ghost" href="/chat">Join the room</a></section>`;
export const suggestedCard = (list) => (list.length ? html`<section class="card stack"><h2>Suggested members</h2>${list.map((u) => userLink(u, 36))}<a class="lk" href="/members">Explore all members</a></section>` : '');
export const loadSuggested = () => api.members.suggested().catch(() => []);
