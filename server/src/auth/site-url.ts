export const siteUrl = () =>
  process.env.NODE_ENV === 'development' ? 'https://localhost:3000' : 'https://kpoppop.com';
