/** A few emoji and nothing else, which are large and don't need a bubble. */
export const isOnlyEmoji = (text: string) =>
  text.length < 60 &&
  /^\s*(?:(?:\p{RI}{2}|\p{ExtPict}[\uFE0F\p{EMod}]*(?:\u200D\p{ExtPict}[\uFE0F\p{EMod}]*)*)\s*){1,3}$/u.test(
    text
  );

type Bubble = { text: string; isMine: boolean; isContinued: boolean; hasFailed?: boolean };

/**
 * The corner at the bottom points at who wrote it. The one above it joins the message before, when
 * that is from them too.
 */
export const bubbleClassName = ({ text, isMine, isContinued, hasFailed }: Bubble) => {
  if (isOnlyEmoji(text)) return 'py-1 text-5xl leading-tight';
  const shape = isMine
    ? `rounded-br-photocard ${isContinued ? 'rounded-tr-photocard' : ''} font-medium`
    : `rounded-bl-photocard ${isContinued ? 'rounded-tl-photocard' : ''}`;
  const mine = hasFailed
    ? 'bg-card outline -outline-offset-1 outline-error'
    : 'bg-primary text-on-primary';
  return `rounded-[1.25rem] px-4 py-2 text-left ${shape} ${isMine ? mine : 'bg-line'}`;
};

/** Next to each other for the same person, and further from what somebody else says. */
export const spacingClassName = (isLast: boolean) => (isLast ? 'pb-3' : 'pb-0.5');

/** How long `animate-bubble` takes, in milliseconds. */
export const BUBBLE_DURATION = 500;
