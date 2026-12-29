import React, { useEffect, useState } from 'react';
import CheckEmail from './CheckEmail.jsx';
import { Logo } from './Icon.jsx';
import Home from './Home.jsx';
import Login from './Login.jsx';
import Signup from './Signup.jsx';
import useScrollTop from './useScrollTop.js';
import VerifyEmail from './VerifyEmail.jsx';

// The emailed link is https://<site>/#verify-email=<token>; the fragment never reaches a server log.
const PREFIX = '#verify-email=';
function tokenFromHash() {
  return location.hash.startsWith(PREFIX) ? decodeURIComponent(location.hash.slice(PREFIX.length)) : null;
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('events-token'));
  const [notice, setNotice] = useState('');
  // Signed-out screens: sign in, create account, check email, or confirm the emailed link.
  const [screen, setScreen] = useState(() => tokenFromHash() ? { name: 'verify', token: tokenFromHash() } : { name: 'login' });

  useEffect(() => {
    function onHashChange() {
      const verification = tokenFromHash();
      if (verification) setScreen({ name: 'verify', token: verification });
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  useEffect(() => {
    // Remove the one-time token from the address bar and the browser history.
    if (screen.name === 'verify') history.replaceState(null, '', location.pathname + location.search);
  }, [screen]);

  function logout(message = '') {
    sessionStorage.removeItem('events-token');
    setToken(null);
    setNotice(message);
    setScreen({ name: 'login' });
  }
  function signIn(message = '') {
    setNotice(message);
    setScreen({ name: 'login' });
  }
  const checkEmail = email => setScreen({ name: 'check-email', email });
  useScrollTop(token ? 'home' : screen.name);

  let page;
  if (token) {
    page = <Home token={token} onExpire={() => logout('Your session expired. Sign in again.')}
      onDeleted={() => logout('Your account and its personal data are deleted.')} />;
  } else if (screen.name === 'signup') {
    page = <Signup onSent={checkEmail} onSignIn={() => signIn()} />;
  } else if (screen.name === 'check-email') {
    page = <CheckEmail email={screen.email} onSignIn={() => signIn()} />;
  } else if (screen.name === 'verify') {
    page = <VerifyEmail token={screen.token} onResent={checkEmail}
      onVerified={() => signIn('Your email is confirmed. Sign in to continue.')} />;
  } else {
    page = <Login notice={notice} onSignup={() => { setNotice(''); setScreen({ name: 'signup' }); }} onResent={checkEmail}
      onLogin={value => {sessionStorage.setItem('events-token', value); setToken(value); setNotice('');}} />;
  }
  return <><header><span className="brand"><Logo />Erasmus Events</span>
    {token && <button className="signout" onClick={() => logout()}>Sign out</button>}</header>
    {page}
  </>;
}
