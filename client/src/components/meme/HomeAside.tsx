import PopularMemes from './PopularMemes';

/** On the right of the posts, when there is space for it. Only stays there when all of it fits. */
const HomeAside = ({ removed }: { removed?: number[] }) => (
  <div className="top-0 self-start py-6 [@media(min-height:32rem)]:sticky">
    <PopularMemes removed={removed} />
  </div>
);

export default HomeAside;
