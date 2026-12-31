/** Whether what had the focus is gone. Keyboards would start over from somewhere else then. */
export const isFocusLost = () =>
  !document.activeElement || document.activeElement === document.body;

/** Like when a page opens, for when something else takes its place. */
export const focusPage = () => document.getElementById('main')?.focus({ preventScroll: true });

/** What takes the place of something that goes away in a list, or else what is before it. */
export const neighborOf = (item: Element) => {
  // Others can still be there while they fade out
  const others = [...item.parentElement!.children].filter(
    (other) => other !== item && !(other as HTMLElement).inert
  );
  const isAfter = (other: Element) =>
    item.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING;
  return others.find(isAfter) ?? others[others.length - 1];
};
