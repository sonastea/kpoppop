import { SITE_KEY } from 'Global.d';
import { useIsDark } from 'hooks/useTheme';
import { Ref } from 'react';
import ReCAPTCHA from 'react-google-recaptcha';

type CaptchaProps = {
  /** Has `reset`. A token only works once, so call it when the API didn't accept the form. */
  ref?: Ref<ReCAPTCHA>;
  /** Without a token when it's expired. */
  onChange: (token: string | null) => void;
  onError: () => void;
  error?: string;
};

const Captcha = ({ ref, onChange, onError, error }: CaptchaProps) => {
  const isDark = useIsDark();

  return (
    <div>
      <ReCAPTCHA
        ref={ref}
        // Just wider than the form on small phones
        className="-mx-3 overflow-auto"
        id="recaptcha"
        theme={isDark ? 'dark' : 'light'}
        // It only reads the theme once
        key={`${isDark}`}
        sitekey={SITE_KEY}
        onChange={onChange}
        onErrored={onError}
        // An ad blocker can stop it from loading
        asyncScriptOnLoad={(script?: { errored?: boolean }) => {
          if (script?.errored) onError();
        }}
      />
      <p role="alert" className="text-center text-sm text-error not-empty:mt-1">
        {error}
      </p>
    </div>
  );
};

export default Captcha;
