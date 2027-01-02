import Ellipsis from 'components/Ellipsis';

type SeenSwitchProps = { isOn: boolean; isSaving: boolean; onToggle: () => void };

const SeenSwitch = ({ isOn, isSaving, onToggle }: SeenSwitchProps) => (
  <button
    type="button"
    role="switch"
    aria-checked={isOn}
    aria-busy={isSaving}
    aria-disabled={isSaving}
    aria-labelledby="show-seen"
    aria-describedby="show-seen-hint"
    className="group flex w-full items-center justify-between gap-4 rounded-photocard text-left
      outline-offset-4"
    onClick={onToggle}
  >
    <span className="min-w-0">
      <span className="flex items-baseline gap-2">
        <span id="show-seen" className="text-base font-semibold">
          Read receipts
        </span>
        {isSaving && (
          // Most are saved before anybody could read this
          <span className="animate-fade text-xs text-muted [animation-delay:300ms]">
            <Ellipsis>Saving</Ellipsis>
          </span>
        )}
      </span>
      <span id="show-seen-hint" className="block text-sm font-normal text-pretty text-muted">
        “Seen” only shows in a chat when you both have this on.
      </span>
    </span>
    <span
      className={`flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors
        duration-150 ${
          isOn ? 'border-primary bg-primary' : 'border-edge bg-raised group-hover:bg-line'
        }`}
    >
      <span
        // The border is what shows it in forced colors
        className={`size-5 rounded-full border border-transparent
          transition-[translate,background-color] duration-150 ease-out
          motion-reduce:transition-colors ${isOn ? 'translate-x-5 bg-on-primary' : 'bg-muted'}`}
      />
    </span>
  </button>
);

export default SeenSwitch;
