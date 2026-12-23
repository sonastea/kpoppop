import Lightbox from 'yet-another-react-lightbox';
import Captions from 'yet-another-react-lightbox/plugins/captions';
import 'yet-another-react-lightbox/plugins/captions.css';
import Video from 'yet-another-react-lightbox/plugins/video';
import 'yet-another-react-lightbox/styles.css';

type MediaLightboxProps = {
  open: boolean;
  close: () => void;
  src: string;
  alt: string;
  isVideo: boolean;
};

const MediaLightbox = ({ open, close, src, alt, isVideo }: MediaLightboxProps) => (
  <Lightbox
    open={open}
    close={close}
    captions={{ descriptionTextAlign: 'center' }}
    plugins={[isVideo ? Video : Captions]}
    render={{ buttonPrev: () => null, buttonNext: () => null }}
    slides={[
      isVideo
        ? { type: 'video', sources: [{ src, type: 'video/mp4' }] }
        : { src, description: alt, alt },
    ]}
    styles={{ container: { backgroundColor: 'rgba(0, 0, 0, .90)' } }}
  />
);

export default MediaLightbox;
