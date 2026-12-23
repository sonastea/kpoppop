import { render, type RenderOptions } from '@testing-library/react';
import { AuthContext, IAuthContext, User } from 'contexts/AuthContext';
import { ReactNode } from 'react';

export const user: User = {
  id: 1,
  username: 'mockUser',
  displayname: undefined,
  role: 'USER',
};

const authContext: IAuthContext = {
  user,
  login: async () => {},
  logout: () => {},
  updateUser: () => {},
};

type CustomRenderOptions = RenderOptions & { Context?: Partial<IAuthContext> };

/** Renders as `user` by default. Pass `Context: { user: undefined }` to render logged out. */
const customRender = (ui: ReactNode, { Context, ...options }: CustomRenderOptions = {}) => {
  return render(
    <AuthContext.Provider value={{ ...authContext, ...Context }}>{ui}</AuthContext.Provider>,
    options
  );
};

export * from '@testing-library/react';
export { customRender as render };
