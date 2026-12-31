import React from 'react';
import Avatar from './Avatar.jsx';
import { friendsGoing } from './format.js';
import Icon from './Icon.jsx';

const FACES = 3;

/** Who of the student's friends is going, with up to three of their photos (F9). Nothing if nobody is. */
export default function FriendsGoing({ token, event }) {
  const text = friendsGoing(event);
  if (!text) return null;
  return <span className="pill friends">
    {event.friends?.length > 0 ? <span className="faces">{event.friends.slice(0, FACES).map(friend =>
      <Avatar key={friend.id} token={token} id={friend.id} name={friend.firstName} hasPhoto={friend.hasPhoto} />)}</span>
      : <Icon name="user" size={14} />}{text}</span>;
}
