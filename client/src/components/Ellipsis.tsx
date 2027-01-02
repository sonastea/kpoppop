/** Something that isn't done yet, with dots that fill up one after the other. */
const Ellipsis = ({ children }: { children: string }) => (
  <>
    {/* Screen readers would read each of the dots */}
    <span className="sr-only">{children}…</span>
    <span aria-hidden>
      {children}
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className="animate-ellipsis motion-reduce:animate-none"
          style={{ animationDelay: `${dot * 200}ms` }}
        >
          .
        </span>
      ))}
    </span>
  </>
);

export default Ellipsis;
