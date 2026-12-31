import React, { useEffect, useState } from 'react';
import CheckEmail from './CheckEmail.jsx';
import ForgotPassword from './ForgotPassword.jsx';
import { Logo } from './Icon.jsx';
import Home from './Home.jsx';
import Login from './Login.jsx';
import ResetPassword from './ResetPassword.jsx';
import { dropDraft, dropExpired, dropToken, keepToken, onOtherTab, readToken } from './session.js';
import Signup from './Signup.jsx';
import useScrollTop from './useScrollTop.js';
import VerifyEmail from './VerifyEmail.jsx';

// The emailed links are https://<site>/#verify-email=<token> and /#reset-password=<token>; the fragment never
// reaches a server log.
function screenFromHash() {
  const [, name, token] = location.hash.match(/^#(verify-email|reset-password)=(.+)$/) ?? [];
  return name ? { name, token: decodeURIComponent(token) } : null;
}

export default function App() {
  const [token, setToken] = useState(readToken);
  const [notice, setNotice] = useState('');
  // Screens without a login: sign in, create account, check email, forgotten password, or one of the emailed links.
  // An emailed link also opens if somebody is signed in.
  const [screen, setScreen] = useState(() => screenFromHash() ?? { name: 'login' });
  const signedIn = token && screen.name === 'login';

  useEffect(() => {
    function onHashChange() {
      const linked = screenFromHash();
      if (linked) setScreen(linked);
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  useEffect(() => {
    // Remove the one-time token from the address bar and the browser history.
    if (screen.token) history.replaceState(null, '', location.pathname + location.search);
  }, [screen]);
  // Signing out in one tab signs out the others too.
  useEffect(() => onOtherTab(() => setToken(readToken())), []);

  function logout(message = '') {
    dropToken();
    setToken(null);
    setNotice(message);
    setScreen({ name: 'login' });
  }
  /** They are done here, so the next person on this device doesn't get their search, tab or chat from the address. */
  function leave(message) {
    dropDraft();
    history.replaceState(null, '', location.pathname);
    logout(message);
  }
  // The address stays: the same student usually signs in again and goes on where they were.
  function expire() {
    // Another login on this device, such as one that was kept for 30 days, goes on.
    const other = dropExpired(token);
    if (other) setToken(other);
    else logout('Your session expired. Sign in again.');
  }
  function signIn() {
    setNotice('');
    setScreen({ name: 'login' });
  }
  const checkEmail = email => setScreen({ name: 'check-email', email });
  useScrollTop(signedIn ? 'home' : screen.name);

  let page;
  if (signedIn) {
    page = <Home key={token} token={token} onExpire={expire}
      onDeleted={() => leave('Your account and its personal data are deleted.')} />;
  } else if (screen.name === 'signup') {
    page = <Signup onSent={checkEmail} onSignIn={signIn} />;
  } else if (screen.name === 'check-email') {
    page = <CheckEmail email={screen.email} onSignIn={signIn} />;
  } else if (screen.name === 'verify-email') {
    page = <VerifyEmail key={screen.token} token={screen.token} onResent={checkEmail}
      onVerified={() => logout('Your email is confirmed. Sign in to continue.')} />;
  } else if (screen.name === 'forgot-password') {
    page = <ForgotPassword onSignIn={signIn} />;
  } else if (screen.name === 'reset-password') {
    page = <ResetPassword key={screen.token} token={screen.token} onAskAgain={() => setScreen({ name: 'forgot-password' })}
      onChanged={() => logout('Your password is changed. Sign in with the new one.')} />;
  } else {
    page = <Login notice={notice} onSignup={() => { setNotice(''); setScreen({ name: 'signup' }); }} onResent={checkEmail}
      onForgot={() => { setNotice(''); setScreen({ name: 'forgot-password' }); }}
      onLogin={(value, remember) => { keepToken(value, remember); setToken(value); setNotice(''); }} />;
  }
  return <><header><span className="brand"><Logo />Erasmus Events</span>
    {signedIn && <button className="signout" onClick={() => leave()}>Sign out</button>}</header>
    {page}
  </>;
}
