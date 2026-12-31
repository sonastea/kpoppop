import Avatar from 'components/Avatar';
import { Ref } from 'react';

type TypingIndicatorProps = {
  ref: Ref<HTMLLIElement>;
  name: string;
  username: string;
  photo?: string;
  isTyping: boolean;
};

/** Where their next message will be. Makes room at once, and gives it back slowly. */
const TypingIndicator = ({ ref, name, username, photo, isTyping }: TypingIndicatorProps) => (
  <li
    ref={ref}
    aria-hidden={!isTyping}
    className={`grid ${
      isTyping
        ? 'grid-rows-[1fr]'
        : 'grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-200 ease-out'
      }`}
  >
    <div className="min-h-0 overflow-hidden">
      <div
        className={`flex origin-bottom-left items-end gap-2 pb-3 pl-4
          ${isTyping ? 'animate-bubble' : ''}`}
      >
        <span className="sr-only">{name} is typing</span>
        <Avatar
          photo={photo}
          username={username}
          alt=""
          className="size-7 rounded-full bg-tint object-cover"
        />
        <div
          aria-hidden
          className="flex h-10 items-center gap-1 rounded-[1.25rem] rounded-bl-photocard bg-line
            px-4"
        >
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="size-2 animate-typing rounded-full bg-muted"
              style={{ animationDelay: `${dot * 160}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  </li>
);

export default TypingIndicator;
