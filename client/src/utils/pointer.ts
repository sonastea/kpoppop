/** Whether there is a mouse, and likely a keyboard. Phones open one when an input has focus. */
export const hasMouse = () => window.matchMedia('(pointer: fine)').matches;
