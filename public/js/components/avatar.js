import { html } from '../lib/html.js';
import { iconPath } from '../lib/icons.js';
/** Preset avatars only (no uploads). `key` is stored in profiles.avatar_key. */
export const AVATARS = [
  ['default-01', '#F2994A', '#F2C94C', 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2'],
  ['default-02', '#5B6EE1', '#9B8CF0', 'M20 14A8 8 0 1110 4a6 6 0 0010 10z'],
  ['default-03', '#2E9E6B', '#8BD6A0', 'M5 19C5 9 11 5 20 4c0 9-4 15-13 15zM5 19l8-8'],
  ['default-04', '#2D9CDB', '#6FD3E8', 'M2 14c3-4 5-4 8 0s5 4 8 0 3-2 4-2M2 19c3-4 5-4 8 0s5 4 8 0'],
  ['default-05', '#D6477F', '#F59CBB', 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z'],
  ['default-06', '#E0702F', '#F5B07A', 'M12 12a3 3 0 100-.1zM12 9V3M12 15v6M9 12H3M15 12h6M9.9 9.9L6 6M14.1 14.1L18 18M14.1 9.9L18 6M9.9 14.1L6 18'],
  ['default-07', '#4F8F9E', '#A3D5DE', 'M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z'],
  ['default-08', '#8A6FB8', '#C9B6E8', 'M3 19l6-10 4 6 3-4 5 8z']
].map(([key, c1, c2, path]) => ({ key, c1, c2, path }));
const find = (k) => AVATARS.find((a) => a.key === k) ?? AVATARS[0];
export const avatarGlyph = (key, size = 40, label = 'Avatar') => {
  const a = find(key);
  return html`<span class="av" style="--s:${size}px;background:linear-gradient(135deg,${a.c1},${a.c2})" role="img" aria-label="${label}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${a.path}"/></svg></span>`;
};
export const avatar = (user, size = 40) => avatarGlyph(user.avatarKey, size, `${user.displayName} (preset avatar)`);
