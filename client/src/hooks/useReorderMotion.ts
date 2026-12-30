import { RefObject, useLayoutEffect, useRef } from 'react';
import { listMotion, reducesMotion } from 'utils/motion';

/**
 * Slides the items of a list to where they go when their order changes. They all need to have the
 * same height, so that this doesn't have to measure each of them like `useAutoAnimate` does. That
 * takes too long for a list that changes with every message.
 */
const useReorderMotion = (list: RefObject<HTMLElement | null>, keys: string[]) => {
  const previous = useRef<string[]>([]);

  // Before it's painted, so that nothing shows up in its new place first
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = keys;
    if (!list.current || !keys.length || keys.every((key, index) => key === before[index])) return;
    if (reducesMotion()) return;

    const { children, scrollTop, clientHeight } = list.current;
    const height = (children[0] as HTMLElement).offsetHeight;
    // Nothing to see when there is a conversation in its place, on phones
    if (!height) return;

    const indexes = new Map(before.map((key, index) => [key, index]));
    const end = Math.min(keys.length, Math.ceil((scrollTop + clientHeight) / height));
    for (let index = Math.floor(scrollTop / height); index < end; index++) {
      const distance = ((indexes.get(keys[index]) ?? index) - index) * height;
      if (distance)
        children[index].animate(
          [{ transform: `translateY(${distance}px)` }, { transform: 'none' }],
          { duration: listMotion.duration, easing: listMotion.easing }
        );
    }
  }, [list, keys]);
};

export default useReorderMotion;
