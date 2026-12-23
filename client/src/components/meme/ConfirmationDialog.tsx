import { Dialog, DialogPanel, DialogTitle, Transition, TransitionChild } from '@headlessui/react';
import useRemoveMemeStore from 'hooks/useRemoveMeme';
import { Fragment } from 'react';
import { toast } from 'react-toastify/unstyled';
import { removeMeme } from './MemeAPI';

type ConfirmationDialogProps = {
  title?: string;
  updateList: (memeId: number) => void;
};

const ConfirmationDialog = ({ title, updateList }: ConfirmationDialogProps) => {
  const { confirming, memeId, close } = useRemoveMemeStore();

  const handleConfirm = async () => {
    close();
    if (memeId === null) return;
    const { success } = await removeMeme(memeId);
    if (success) updateList(memeId);
    else toast.error('Unable to remove meme');
  };

  return (
    <Transition appear show={confirming} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={close}>
        <TransitionChild
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="bg-opacity-25 fixed inset-0 bg-black" />
        </TransitionChild>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            <TransitionChild
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <DialogPanel
                className="w-full max-w-md transform overflow-hidden rounded-2xl bg-white p-6
                  text-left align-middle shadow-xl transition-all"
              >
                <DialogTitle as="h3" className="mb-4 text-lg leading-6 font-bold text-gray-900">
                  Remove meme
                </DialogTitle>
                <div className="mb-2">
                  <p className="text-sm text-slate-600">
                    Are you sure you want to remove this post?
                  </p>
                </div>
                <p className="text-center text-sm font-bold">{title}</p>
                <div className="mt-4 flex flex-row-reverse gap-2">
                  <button
                    type="button"
                    className="inline-flex justify-center rounded-md border border-transparent
                      bg-green-600 p-2 px-4 text-sm text-white hover:bg-green-800
                      focus:outline-hidden focus-visible:ring-2 focus-visible:ring-green-500
                      focus-visible:ring-offset-2"
                    onClick={handleConfirm}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    className="inline-flex justify-center rounded-md border border-transparent
                      bg-red-600 p-2 px-4 text-sm text-white hover:bg-red-800 focus:outline-hidden
                      focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
                    onClick={close}
                  >
                    No
                  </button>
                </div>
              </DialogPanel>
            </TransitionChild>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
};

export default ConfirmationDialog;
