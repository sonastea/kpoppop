import { Dialog, DialogBackdrop, DialogPanel, DialogTitle, Transition } from '@headlessui/react';
import {
  cardClassName,
  headingClassName,
  primaryClassName,
  secondaryClassName,
} from 'components/styles';
import useDataUrl from 'hooks/useDataUrl';
import { useRef, useState } from 'react';
import Cropper, { Area, Point } from 'react-easy-crop';
import { toast } from 'react-toastify/unstyled';
import { cropImage } from './Crop';

type EditProfilePhotoProps = {
  file: File;
  onCancel: () => void;
  onApply: (cropped: File) => void;
};

const EditProfilePhoto = ({ file, onCancel, onApply }: EditProfilePhotoProps) => {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area>();
  const url = useDataUrl(file);
  const [open, setOpen] = useState(true);
  const cropped = useRef<File>(undefined);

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
                  onCropComplete={(_area, pixels) => setArea(pixels)}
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
