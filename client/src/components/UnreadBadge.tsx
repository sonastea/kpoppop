/** Goes in the link to the messages, which is then called "Messages, 3 unread". */
const UnreadBadge = ({ count, className = '' }: { count: number; className?: string }) => {
  if (count <= 0) return null;
  const text = count > 99 ? '99+' : count;

  return (
    <span
      className={`h-5 min-w-5 rounded-full bg-primary px-1 text-center text-xs leading-5 font-bold
        text-on-primary tabular-nums ${className}`}
    >
      <span aria-hidden>{text}</span>
      <span className="sr-only">, {text} unread</span>
    </span>
  );
};

export default UnreadBadge;
