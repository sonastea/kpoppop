/** A few emoji and nothing else, which are large and don't need a bubble. */
export const isOnlyEmoji = (text: string) =>
  text.length < 60 &&
  /^\s*(?:(?:\p{RI}{2}|\p{ExtPict}[\uFE0F\p{EMod}]*(?:\u200D\p{ExtPict}[\uFE0F\p{EMod}]*)*)\s*){1,3}$/u.test(
    text
  );

type Bubble = { text: string; isMine: boolean; isContinued: boolean; hasFailed?: boolean };

/**
 * The corner at the bottom points at who wrote it. The one above it joins the message before, when
 * that is from them too and nothing is in between.
 */
export const bubbleClassName = ({ text, isMine, isContinued, hasFailed }: Bubble) => {
  if (isOnlyEmoji(text)) return 'py-1 text-5xl leading-tight';
  const shape = isMine
    ? `rounded-br-photocard ${isContinued ? 'rounded-tr-photocard' : ''} font-medium`
    : `rounded-bl-photocard ${isContinued ? 'rounded-tl-photocard' : ''}`;
  const mine = hasFailed ? 'border-error bg-card' : 'border-transparent bg-primary text-on-primary';
  // All of them have a border, so that one that fails keeps its size and its corners
  return `rounded-[1.25rem] border px-[calc(1rem-1px)] py-[calc(0.5rem-1px)] text-left ${shape} ${
    isMine ? mine : 'border-transparent bg-line'
  }`;
};

/** Next to each other for the same person, and further from what somebody else says. */
export const spacingClassName = (isLast: boolean) => (isLast ? 'pb-3' : 'pb-0.5');

/** How long `animate-bubble` takes, in milliseconds. */
export const BUBBLE_DURATION = 500;
