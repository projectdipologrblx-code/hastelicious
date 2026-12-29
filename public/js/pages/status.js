import { html } from '../lib/html.js';
import { icon } from '../lib/icons.js';
export const notFound = () => ({ title: 'Not found', view: () => html`<div class="card empty stack">${icon('info')}<h1>Page not found</h1><p>That page doesn’t exist.</p><a class="btn" href="/">Go home</a></div>` });
export const ownerOnly = () => ({ title: 'Owner only', view: () => html`<div class="card empty stack">${icon('lock')}<h2>Owner only</h2><p>This area is for the platform owner. The server enforces this; hiding the screen is not security.</p><a class="btn" href="/">Go home</a></div>` });
export const failed = (err) => ({ title: 'Error', view: () => html`<div class="card empty stack">${icon('info')}<h2>Something went wrong</h2><p>${err?.message || 'Please try again.'}</p><button class="btn" data-retry>Try again</button><a class="btn" href="/">Go home</a></div>` });
