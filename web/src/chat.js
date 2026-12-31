import { PROMPTS, promptText } from './prompts.js';

/**
 * Puts the newest page after the messages that are already on the screen. When it doesn't connect to them (many new
 * messages while the phone was off), the older ones are dropped, because "Earlier messages" loads them again.
 */
export function withNewest(previous, page) {
  const from = previous.items.findIndex(message => message.id === page.items[0]?.id);
  if (from <= 0) return page;
  return { ...page, items: [...previous.items.slice(0, from), ...page.items], more: previous.more };
}

const QUIET = 3 * 86_400_000;
const SOON = 14 * 86_400_000;

/**
 * Up to three things to write when a chat is empty or has been quiet for some days, made by simple rules (no AI).
 * An `event` is sent along with the text.
 */
export function suggestions({ sharedInterests = [], prompts = [], last }, events = [], now = Date.now()) {
  if (last && now - Date.parse(last.sentAt) < QUIET) return [];
  const ideas = [];
  const event = events.find(item => Date.parse(item.startsAt) - now < SOON);
  if (sharedInterests.length > 0) ideas.push({ text: `We both like ${sharedInterests[0].toLowerCase()}. Want to plan something together?` });
  const known = prompts.find(item => PROMPTS[item.prompt]);
  if (known) ideas.push({ text: `“${promptText(known)}” ${PROMPTS[known.prompt].reply}` });
  if (event) ideas.push({ text: `Want to go to ${event.title} together?`, event });
  ideas.push({ text: 'What’s the best place you’ve found in the city so far?' }, { text: 'Coffee this week?' });
  return ideas.slice(0, 3);
}

/** One line for the list of chats: "You: See you there!". */
export function preview({ last, canWrite }) {
  if (!last) return canWrite ? 'You’re friends now. Write the first message.' : '';
  return (last.mine ? 'You: ' : '') + (last.text ?? 'Shared an event');
}
