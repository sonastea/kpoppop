const SITE = 'https://kpoppop.com';

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

type PreviewedMeme = {
  id: number;
  title: string;
  url: string | null;
  author: { username: string } | null;
};

/** A page that only has what other sites show for a link to a post. People never get to see it. */
export const linkPreview = ({ id, title, url, author }: PreviewedMeme) => {
  // Some have no picture, and the first frame of a video isn't available for all of them
  const image = !url || /\.(mp4|mov)$/i.test(url) ? `${SITE}/images/preview.png` : url;
  const tags = {
    'og:site_name': 'kpoppop',
    'og:type': 'article',
    'og:url': `${SITE}/meme/${id}`,
    'og:title': title,
    'og:description': `Posted by ${author!.username}`,
    'og:image': image,
    'twitter:card': 'summary_large_image',
  };

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escape(title)} · kpoppop</title>
${Object.entries(tags)
  .map(([name, content]) => `    <meta property="${name}" content="${escape(content)}" />`)
  .join('\n')}
  </head>
  <body>
    <a href="${SITE}/meme/${id}">${escape(title)}</a>
  </body>
</html>
`;
};
