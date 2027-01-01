/**
 * What the chat server takes, and sends back the same way. It ignores messages with these characters,
 * which can come along with what somebody pastes. Half of an emoji arrives as another character, so
 * nobody would recognize it as the one that was sent.
 */
export const toSendable = (text: string) =>
  text.replace(/[\0\b]/g, '').replace(/\p{Surrogate}/gu, '\uFFFD');
