import { Card } from './EditProfileParts';
import SeenPoster from './SeenPoster';
import SeenSwitch from './SeenSwitch';
import useShowSeen from './useShowSeen';

const SeenSetting = ({ initial }: { initial: boolean }) => {
  const { isOn, isSaving, toggle } = useShowSeen(initial);

  return (
    <Card title="Messages">
      <div className="mt-4 grid items-start gap-5 lg:grid-cols-2 lg:gap-12">
        <div className="lg:pt-1">
          <SeenSwitch isOn={isOn} isSaving={isSaving} onToggle={toggle} />
        </div>
        <SeenPoster isOn={isOn} />
      </div>
    </Card>
  );
};

export default SeenSetting;
