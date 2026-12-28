import Notice from './Notice';
import { largePrimaryClassName } from './styles';

const ErrorPage = () => (
  <main>
    <Notice
      title="Please stand by"
      text="This page won’t open. The link may be wrong, or something broke on our side."
    >
      {/* Loads everything again, in case that is what broke */}
      <a href="/" className={largePrimaryClassName}>
        Back to kpoppop
      </a>
    </Notice>
  </main>
);

export default ErrorPage;
