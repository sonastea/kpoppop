import { faEnvelope } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import Crowd from './Crowd';
import { primaryClassName } from './styles';

const ContactUs = () => (
  <>
    <Crowd />
    <div className="relative mx-auto max-w-2xl px-4 pt-[14vh] text-center">
      <h1 className="font-display text-5xl text-balance md:text-7xl">Contact us</h1>
      <p className="mx-auto mt-4 mb-8 max-w-md text-lg text-muted">
        Found a bug, lost your account or have an idea? Send us an email.
      </p>
      <a className={`${primaryClassName} text-lg`} href="mailto:help@kpoppop.com">
        <FontAwesomeIcon className="mr-2" icon={faEnvelope} />
        help@kpoppop.com
      </a>
    </div>
  </>
);

export default ContactUs;
