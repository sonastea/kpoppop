const Notice = ({ message }: { message: string }) => (
  <h2
    className="flex h-[30vh] items-center justify-center px-4 text-center font-display text-xl
      text-muted md:text-3xl"
  >
    {message}
  </h2>
);

export default Notice;
