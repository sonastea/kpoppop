/** What the server can't do without, instead of `undefined` ending up somewhere. */
export const env = (name: string): string => {
  const value = process.env[name];
  if (value === undefined) throw new Error(`${name} is missing, see .env.example.`);
  return value;
};

export const isProduction = () => process.env.NODE_ENV === 'production';
