import { html } from '../lib/html.js';
import { navigate } from '../lib/router.js';
import { api } from '../services/index.js';
import { refreshSession, sessionNotice } from '../app/session.js';
import { LIMITS } from '../lib/constants.js';
import { handleForms } from '../components/forms.js';
import { textField, passwordField, pinInputs, readPin, formError, note, PIN_LENGTH } from '../components/ui.js';
import { toast } from '../components/toast.js';
const head = (t, s) => html`<div><h1>${t}</h1><p class="mu">${s}</p></div>`;
export const login = () => {
  const expired = sessionNotice.expired; sessionNotice.expired = false;
  return {
  title: 'Sign in', layout: 'auth',
  view: () => html`${head('Welcome back', 'Sign in to your community space.')}${expired ? note('info', 'Your session ended. Please sign in again.') : ''}<form class="stack" novalidate>${textField({ id: 'username', label: 'Username', autocomplete: 'username', })}${passwordField({ id: 'password', label: 'Password', autocomplete: 'current-password', placeholder: '••••••••' })}${formError()}<button class="btn wide" type="submit">Sign in</button></form><div class="row" style="justify-content:space-between"><a class="lk" href="/recover">Forgot password?</a><a class="lk" href="/register">Create an account</a></div>`,
  mount: (el) => handleForms(el, async (f) => { await api.auth.login({ username: f.get('username'), password: f.get('password') }); await refreshSession(); navigate('/'); })
  };
};
export const register = () => ({
  title: 'Join', layout: 'auth',
  view: () => html`${head('Join the community', `Pick a username (${LIMITS.usernameMin}–${LIMITS.usernameMax} characters: letters, numbers, dots and underscores). You can change it later; your profile link stays the same. Passwords need at least 8 characters.`)}<form class="stack" novalidate>${textField({ id: 'username', label: 'Username', autocomplete: 'username', placeholder: 'e.g. mika.reads' })}${textField({ id: 'displayName', label: 'Display name', maxlength: LIMITS.displayName })}${passwordField({ id: 'password', label: 'Password', autocomplete: 'new-password' })}${passwordField({ id: 'confirm', label: 'Confirm password', autocomplete: 'new-password' })}${formError()}<button class="btn wide" type="submit">Continue</button></form><a class="lk" href="/login" style="text-align:center">I already have an account</a>`,
  mount: (el) => handleForms(el, async (f) => {
    if (f.get('password') !== f.get('confirm')) throw new Error('Passwords don’t match.');
    await api.auth.register({ username: f.get('username').trim(), displayName: f.get('displayName'), password: f.get('password') });
    await refreshSession(); navigate('/pin/setup');
  })
});
export const recover = () => ({
  title: 'Reset password', layout: 'auth',
  view: () => html`${head('Reset your password', 'Enter your username, then your recovery PIN on the next step.')}<form class="stack" novalidate>${textField({ id: 'username', label: 'Username', autocomplete: 'username' })}${formError()}<button class="btn wide" type="submit">Continue</button></form><a class="lk" href="/login" style="text-align:center">Back to sign in</a>`,
  mount: (el) => handleForms(el, async (f) => { const u = f.get('username').trim(); await api.auth.recoverBegin({ username: u }); navigate(`/recover/pin?u=${encodeURIComponent(u)}`); })
});
export const recoverPin = ({ query }) => {
  let done = false;
  return {
    title: 'Recovery PIN', layout: 'auth',
    view: () => done
      ? html`${head('Password updated', 'Your new password is ready.')}<a class="btn wide" href="/login">Back to sign in</a>`
      : html`${head('Enter your recovery PIN', 'Then choose a new password.')}<form class="stack" novalidate>${pinInputs()}${passwordField({ id: 'password', label: 'New password', autocomplete: 'new-password' })}${passwordField({ id: 'confirm', label: 'Confirm new password', autocomplete: 'new-password' })}${formError()}<button class="btn wide" type="submit">Reset password</button></form><a class="lk" href="/recover" style="text-align:center">Back</a>`,
    mount: (el, { rerender }) => handleForms(el, async (f, form) => {
      const pin = readPin(form);
      if (pin.length !== PIN_LENGTH) throw new Error(`Enter all ${PIN_LENGTH} digits of your PIN.`);
      if (f.get('password') !== f.get('confirm')) throw new Error('Passwords don’t match.');
      await api.auth.recoverReset({ username: query.get('u') || '', pin, newPassword: f.get('password') });
      done = true; rerender();
    })
  };
};
export const pinSetup = async () => {
  const needsPassword = !!(await api.auth.session())?.pinNeedsPassword;
  return {
    title: 'Recovery PIN', layout: 'auth',
    view: () => html`${head('Set your recovery PIN', 'This PIN is the only way to get back in if you forget your password.')}<form class="stack" novalidate>${pinInputs()}${needsPassword ? passwordField({ id: 'password', label: 'Current password', autocomplete: 'current-password' }) : ''}${note('lock', `Write it down somewhere safe. It is never shown again.`)}${formError()}<button class="btn wide" type="submit">Save PIN</button></form><a class="lk" href="/" style="text-align:center">${needsPassword ? 'Cancel' : 'Skip for now'}</a>`,
    mount: (el) => handleForms(el, async (f, form) => {
      const pin = readPin(form);
      if (pin.length !== PIN_LENGTH) throw new Error(`Enter all ${PIN_LENGTH} digits.`);
      await api.auth.setRecoveryPin({ pin, password: needsPassword ? f.get('password') : undefined }); toast('Recovery PIN saved'); navigate('/');
    })
  };
};
