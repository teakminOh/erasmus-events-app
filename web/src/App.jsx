import React, { useState } from 'react';
import Feed from './Feed.jsx';
import Login from './Login.jsx';

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('events-token'));
  const [notice, setNotice] = useState('');
  function logout(message = '') {
    sessionStorage.removeItem('events-token');
    setToken(null);
    setNotice(message);
  }
  return <><header><span>Erasmus Events</span>{token && <button className="signout" onClick={() => logout()}>Sign out</button>}</header>
    {token ? <Feed token={token} onExpire={() => logout('Your session expired. Sign in again.')} /> :
      <Login notice={notice} onLogin={value => {sessionStorage.setItem('events-token', value); setToken(value); setNotice('');}} />}
  </>;
}
