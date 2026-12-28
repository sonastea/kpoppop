import { faEnvelope } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Notice from './Notice';
import { largePrimaryClassName } from './styles';

const ContactUs = () => (
  <Notice
    quiet
    title="Talk to the crew"
    text="Found a bug, lost your account or have an idea? Send us an email."
  >
    <a className={largePrimaryClassName} href="mailto:help@kpoppop.com">
      <FontAwesomeIcon className="mr-2" icon={faEnvelope} />
      help@kpoppop.com
    </a>
  </Notice>
);

export default ContactUs;
