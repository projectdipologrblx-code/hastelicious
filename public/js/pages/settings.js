import { html, attr } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { api } from '../services/index.js';
import { prefs, deviceTimeZone, effectiveTimeZone } from '../lib/prefs.js';
import { MODES, THEMES, BACKDROPS, TIME_ZONES, LIMITS } from '../lib/constants.js';
import { icon } from '../lib/icons.js';
import { formatAbsolute } from '../lib/time.js';
import { navigate } from '../lib/router.js';
import { refreshSession } from '../app/session.js';
import { AVATARS, avatar, avatarGlyph } from '../components/avatar.js';
import { handleForms } from '../components/forms.js';
import { textField, passwordField, formError, note, segmented, chip } from '../components/ui.js';
import { toast } from '../components/toast.js';
const TABS = [['profile', 'Profile', 'user', 'Name, bio and avatar'], ['security', 'Security', 'lock', 'Password, PIN, sign out'], ['time', 'Time zone', 'clock', 'How times are shown'], ['look', 'Appearance', 'palette', 'Mode, theme, backdrop']];
export default async function settings({ params, user: me }) {
  const tab = TABS.some((t) => t[0] === params.tab) ? params.tab : 'profile';
  const info = await api.members.get(me.id);
  const form = { displayName: me.displayName, username: me.username, bio: info.user.bio, avatarKey: me.avatarKey };
  const panels = {
    profile: () => html`<form class="stack" novalidate>${textField({ id: 'displayName', label: 'Display name', value: form.displayName, maxlength: LIMITS.displayName })}${textField({ id: 'username', label: 'Username', value: form.username, hint: `Your profile link stays /user/${me.id} if you change this.` })}<div class="fld"><label for="bio">Bio</label><textarea class="in" id="bio" name="bio" maxlength="${LIMITS.bio}">${form.bio}</textarea></div>
<div><span class="lbl">Preset avatar</span><div class="avp" role="group" aria-label="Avatar presets">${AVATARS.map((a, i) => html`<button type="button" data-a="avatar" data-k="${a.key}" aria-pressed="${form.avatarKey === a.key}" aria-label="Avatar ${i + 1}">${avatarGlyph(a.key, 44, `Avatar ${i + 1}`)}</button>`)}</div><small>Presets only; photo uploads aren’t part of this app.</small></div>${formError()}<button class="btn" type="submit">Save profile</button></form>`,
    security: () => html`<form class="stack" novalidate>${passwordField({ id: 'current', label: 'Current password', autocomplete: 'current-password' })}${passwordField({ id: 'next', label: 'New password', autocomplete: 'new-password' })}${passwordField({ id: 'confirm', label: 'Confirm new password', autocomplete: 'new-password' })}${formError()}<button class="btn" type="submit">Update password</button></form><hr style="border:0;border-top:1px solid var(--ln);width:100%">
<div class="row"><div><b>Recovery PIN</b><br><small>Used only to reset a forgotten password.</small></div><a class="btn sm ghost sp" href="/pin/setup">Change PIN</a></div><hr style="border:0;border-top:1px solid var(--ln);width:100%"><button class="btn mute" data-a="logout">Sign out</button>`,
    time: () => { const p = prefs.get(), auto = p.timeZone === 'auto'; return html`${note('info', 'Everything is stored in UTC and shown in your time zone. Message expiry never depends on your display zone.')}<div class="stack" role="radiogroup" aria-label="Time zone"><label class="opt"><input type="radio" name="tzr" value="auto" ${attr('checked', auto)}><span><b>Detect automatically</b><br><small>This device: ${deviceTimeZone()}</small></span></label><label class="opt"><input type="radio" name="tzr" value="pick" ${attr('checked', !auto)}><span style="flex:1"><b>Choose a time zone</b><select class="in" id="tz-select" style="margin-top:8px" aria-label="IANA time zone">${TIME_ZONES.map((z) => html`<option ${attr('selected', (auto ? 'Asia/Manila' : p.timeZone) === z)}>${z}</option>`)}</select></span></label></div><div class="card"><small>Showing ${effectiveTimeZone()}</small><p><b>Now: ${formatAbsolute(new Date())}</b></p><small>A post from 3 hours ago reads “${formatAbsolute(Date.now() - 108e5)}”.</small></div>`; },
    look: () => { const p = prefs.get(); return html`<div><span class="lbl">Mode</span><div style="margin-top:6px">${segmented({ label: 'Appearance mode', active: p.mode, action: 'mode', items: MODES })}</div></div>
<div><span class="lbl">Theme</span><div class="themes" style="margin-top:6px">${THEMES.map((t) => html`<button type="button" class="th" data-a="theme" data-v="${t.key}" aria-pressed="${p.theme === t.key}"><span class="sw" style="background:linear-gradient(135deg,${t.swatch})">${t.letter}</span><span><b>${t.name}</b></span></button>`)}</div></div>
<div><span class="lbl">Backdrop</span><div style="margin-top:6px">${segmented({ label: 'Backdrop', active: p.backdrop, action: 'backdrop', items: BACKDROPS })}</div><small>Artwork sits behind the page, never behind text. These choices are saved on this device and only change what you see.</small></div>
<div class="preview stack"><small>Preview</small><div class="row">${avatar(me, 36)}<b>${me.displayName}</b>${chip('Chip')}<button class="btn sm sp" type="button" data-a="preview">Button</button></div><div class="banner mini"></div></div>`; }
  };
  return {
    title: 'Settings',
    view: () => html`<div class="stack"><div class="page-head"><h1>Settings</h1></div><div class="settings"><nav class="snav" aria-label="Settings sections">${TABS.map(([k, l, ic, d]) => html`<a href="/settings/${k}" aria-current="${tab === k ? 'page' : 'false'}">${icon(ic)}<span><b>${l}</b><small>${d}</small></span></a>`)}</nav><section class="card stack" aria-label="${TABS.find((t) => t[0] === tab)[1]}"><h2>${TABS.find((t) => t[0] === tab)[1]}</h2>${panels[tab]()}</section></div></div>`,
    mount(el, { rerender }) {
      const snap = () => { const f = el.querySelector('form'); if (f && tab === 'profile') Object.assign(form, Object.fromEntries(new FormData(f))); };
      const off = actions(el, {
        avatar: (b) => { snap(); form.avatarKey = b.dataset.k; rerender(); },
        mode: (b) => { prefs.set({ mode: b.dataset.v }); rerender(); },
        theme: (b) => { prefs.set({ theme: b.dataset.v }); rerender(); },
        backdrop: (b) => { prefs.set({ backdrop: b.dataset.v }); rerender(); },
        preview: () => toast('This is how a notice looks.'),
        logout: async () => { await api.auth.logout(); await refreshSession(); navigate('/login'); }
      });
      const offF = handleForms(el, async (f) => {
        if (tab === 'profile') { await api.profile.update({ displayName: f.get('displayName'), username: f.get('username').trim(), bio: f.get('bio'), avatarKey: form.avatarKey }); await refreshSession(); toast('Profile saved'); }
        else if (tab === 'security') { if (f.get('next') !== f.get('confirm')) throw new Error('New passwords don’t match.'); await api.auth.changePassword({ current: f.get('current'), next: f.get('next') }); toast('Password updated'); navigate('/settings/security', { replace: true }); }
      });
      const onChange = (e) => {
        if (e.target.name === 'tzr') prefs.set({ timeZone: e.target.value === 'auto' ? 'auto' : el.querySelector('#tz-select').value });
        else if (e.target.id === 'tz-select') prefs.set({ timeZone: e.target.value });
        else return;
        rerender();
      };
      el.addEventListener('change', onChange);
      return () => { off(); offF(); el.removeEventListener('change', onChange); };
    }
  };
}
