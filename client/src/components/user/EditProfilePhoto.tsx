import {
  faArrowDown,
  faArrowLeft,
  faArrowRight,
  faArrowUp,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle, Transition } from '@headlessui/react';
import {
  cardClassName,
  headingClassName,
  primaryClassName,
  secondaryClassName,
} from 'components/styles';
import useDataUrl from 'hooks/useDataUrl';
import { useRef, useState } from 'react';
import Cropper, { Area, Point, Size } from 'react-easy-crop';
import { toast } from 'react-toastify/unstyled';
import { cropImage } from './Crop';

type EditProfilePhotoProps = {
  file: File;
  onCancel: () => void;
  onApply: (cropped: File) => void;
};

/** The same way as the arrow keys, which move the photo and not the circle. */
const DIRECTIONS = [
  { name: 'left', icon: faArrowLeft, x: -1, y: 0 },
  { name: 'up', icon: faArrowUp, x: 0, y: -1 },
  { name: 'down', icon: faArrowDown, x: 0, y: 1 },
  { name: 'right', icon: faArrowRight, x: 1, y: 0 },
];
/** How far that is each time, compared to the circle. */
const STEP = 0.08;

const EditProfilePhoto = ({ file, onCancel, onApply }: EditProfilePhotoProps) => {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area>();
  const url = useDataUrl(file);
  const [open, setOpen] = useState(true);
  const [photoSize, setPhotoSize] = useState<Size>();
  const [circle, setCircle] = useState<Size>();
  const cropped = useRef<File>(undefined);

  /** Without leaving a gap in the circle, so it can be where it already was. */
  const moved = ({ x, y }: Point): Point => {
    if (!photoSize || !circle) return crop;
    const move = (from: number, direction: number, photo: number, circle: number) => {
      const furthest = Math.max(0, (photo * zoom - circle) / 2);
      return Math.min(furthest, Math.max(-furthest, from + direction * circle * STEP));
    };
    return {
      x: move(crop.x, x, photoSize.width, circle.width),
      y: move(crop.y, y, photoSize.height, circle.height),
    };
  };
  const canMove = (direction: Point) => {
    const { x, y } = moved(direction);
    return Math.abs(x - crop.x) + Math.abs(y - crop.y) > 0.5;
  };

  const close = () => setOpen(false);
  const finish = () => (cropped.current ? onApply(cropped.current) : onCancel());

  const fail = () => {
    toast.error("This image can't be opened. Please try another one.");
    close();
  };
  const apply = async () => {
    if (!url || !area) return;
    await cropImage(url, area, file).then((result) => {
      cropped.current = result;
      close();
    }, fail);
  };

  return (
    <Transition appear show={open} afterLeave={finish}>
      <Dialog onClose={close} className="relative z-100">
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-black/50 transition-opacity duration-200 ease-out
            data-closed:opacity-0 data-leave:duration-150"
        />

        <div className="fixed inset-0 grid place-items-center overflow-y-auto p-4">
          {/* Only fades, because the cropper measures itself when it opens */}
          <DialogPanel
            transition
            className={`${cardClassName} w-full max-w-sm space-y-4 p-4 transition-opacity
              duration-200 ease-out data-closed:opacity-0 data-leave:duration-150 sm:p-6`}
          >
            <DialogTitle className={headingClassName}>Position your photo</DialogTitle>
            <div
              className="relative aspect-square w-full overflow-hidden rounded-photocard bg-raised"
            >
              {url && (
                <Cropper
                  image={url}
                  aspect={1}
                  crop={crop}
                  cropShape="round"
                  showGrid={false}
                  maxZoom={3}
                  zoom={zoom}
                  mediaProps={{ onError: fail }}
                  onCropChange={setCrop}
                  // Also after the buttons, `onCropComplete` is only for dragging and the keyboard
                  onCropAreaChange={(_area, pixels) => setArea(pixels)}
                  setMediaSize={setPhotoSize}
                  setCropSize={setCircle}
                  onZoomChange={setZoom}
                />
              )}
            </div>
            <label className="flex items-center gap-3 text-sm font-semibold">
              Zoom
              <input
                type="range"
                min={1}
                max={3}
                step={0.1}
                value={zoom}
                className="w-full cursor-pointer accent-once"
                onChange={(e) => setZoom(Number(e.target.value))}
              />
            </label>
            <div role="group" aria-label="Move" className="flex items-center gap-1">
              <span className="mr-auto text-sm font-semibold" aria-hidden>
                Move
              </span>
              {DIRECTIONS.map(({ name, icon, ...direction }) => (
                <button
                  key={name}
                  type="button"
                  aria-label={`Move the photo ${name}`}
                  // Not `disabled`, which would drop the focus at the edge
                  aria-disabled={!canMove(direction)}
                  className="grid size-10 place-items-center rounded-full bg-raised
                    transition-colors duration-150 hover:bg-line aria-disabled:cursor-not-allowed
                    aria-disabled:opacity-50"
                  onClick={() => setCrop(moved(direction))}
                >
                  <FontAwesomeIcon icon={icon} />
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryClassName} onClick={close}>
                Back
              </button>
              <button type="button" className={primaryClassName} onClick={apply} disabled={!area}>
                Apply
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </Transition>
  );
};

export default EditProfilePhoto;
