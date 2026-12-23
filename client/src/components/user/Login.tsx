import LoginForm from './LoginForm';

const Login = () => (
  <div className="mt-20 flex justify-center">
    <LoginForm
      className="my-auto h-fit w-[25rem] max-w-[calc(-1.5em+100vw)] overflow-auto border-gray-300"
    />
  </div>
);

export default Login;
