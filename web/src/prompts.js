/**
 * The prompts of a profile (F29): a short sentence to finish, so others have something to reply to. The API knows them
 * by their key. `reply` is an idea for someone who answers it.
 */
export const PROMPTS = {
  WEEKEND: { label: 'This weekend I want to…', reply: 'Your weekend plan sounds fun. Can I join?' },
  TEACH_ME: { label: 'Teach me…', reply: 'I could help with that! When are you free?' },
  ASK_ME: { label: 'Ask me about…', reply: 'Okay, I’m asking. Tell me more!' },
  FOOD: { label: 'Best food from home…', reply: 'That sounds delicious. Where can I try it here?' },
  COMPANY: { label: 'I need company for…', reply: 'I could come along. When are you going?' },
  GOAL: { label: 'My goal this semester…', reply: 'Great goal! How is it going?' }
};
export const MAX_PROMPTS = 2;
export const MAX_ANSWER = 120;

/** "Teach me… to surf". A prompt this version doesn't know yet shows only its answer. */
export const promptText = ({ prompt, answer }) => [PROMPTS[prompt]?.label, answer].filter(Boolean).join(' ');

/** Three ways to start, made by simple rules (no AI). Replying to an answer comes first, then what both like. */
export function openers({ firstName, sharedInterests = [], prompts = [] }, replyTo = null) {
  const reply = replyTo && PROMPTS[replyTo.prompt]?.reply;
  const about = !replyTo && prompts.length > 0 && PROMPTS[prompts[0].prompt] && `“${promptText(prompts[0])}” ${PROMPTS[prompts[0].prompt].reply}`;
  const interest = sharedInterests[0]?.toLowerCase();
  return [reply, about, interest && `Hi ${firstName}! I’m into ${interest} too. Any plans for this month?`,
    `Hi ${firstName}! We arrived around the same time. What do you like most here so far?`,
    'Want to grab a coffee this week?', 'What should I not miss in this city?'].filter(Boolean).slice(0, 3);
}
