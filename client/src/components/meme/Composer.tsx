import { Nine } from 'components/Lightstick';

/** On top of the feed. Phones have a button for it in their nav. */
const Composer = ({ onUpload }: { onUpload: () => void }) => (
  <button
    type="button"
    className="group flex w-full items-center gap-4 border-b bg-page py-4 pr-4 pl-5 text-left
      -outline-offset-2 max-md:hidden"
    onClick={onUpload}
  >
    {/* The back of a photocard, that turns up straight */}
    <svg
      viewBox="0 0 55 85"
      aria-hidden
      className="h-15 shrink-0 -rotate-8 transition-[rotate] duration-200 ease-out
        motion-safe:group-hover:rotate-0"
    >
      <rect width="55" height="85" rx="5" className="fill-primary" />
      <g transform="translate(5.5 20) scale(0.37)" className="fill-once-200">
        <Nine distance={33} r={15.5} />
        <circle cx="60" cy="58" r="36" />
      </g>
      <path d="M27.7 33.5v16M19.7 41.5h16" className="stroke-on-primary" strokeWidth="4" />
    </svg>
    <span>
      <span
        className="block text-lg font-bold transition-colors duration-150 group-hover:text-accent"
      >
        Upload a meme
      </span>
      <span className="block text-muted">A photo, or a GIF up to 2 MB</span>
    </span>
  </button>
);

export default Composer;
