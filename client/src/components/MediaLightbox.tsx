import Lightbox from 'yet-another-react-lightbox';
import Captions from 'yet-another-react-lightbox/plugins/captions';
import 'yet-another-react-lightbox/plugins/captions.css';
import 'yet-another-react-lightbox/styles.css';

type MediaLightboxProps = {
  open: boolean;
  close: () => void;
  src: string;
  alt: string;
};

const MediaLightbox = ({ open, close, src, alt }: MediaLightboxProps) => (
  <Lightbox
    open={open}
    close={close}
    captions={{ descriptionTextAlign: 'center' }}
    plugins={[Captions]}
    render={{ buttonPrev: () => null, buttonNext: () => null }}
    slides={[{ src, description: alt, alt }]}
    styles={{ container: { backgroundColor: 'rgba(0, 0, 0, .90)' } }}
  />
);

export default MediaLightbox;
