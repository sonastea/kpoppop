/** Above the first message of a day. */
const DayDivider = ({ children }: { children: string }) => (
  <p className="flex w-full justify-center pt-4 pb-3 text-xs font-semibold text-muted">
    <span className="slanted bg-raised px-4 py-1">{children}</span>
  </p>
);

export default DayDivider;
