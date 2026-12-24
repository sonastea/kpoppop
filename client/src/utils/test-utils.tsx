import { render, type RenderOptions } from '@testing-library/react';
import { AuthContext, IAuthContext, User } from 'contexts/AuthContext';
import { Fragment, ReactNode } from 'react';

export const user: User = {
  id: 1,
  username: 'mockUser',
  displayname: undefined,
  role: 'USER',
};

const authContext: IAuthContext = {
  user,
  session: 'checked',
  login: async () => {},
  logout: () => {},
  updateUser: () => {},
};

type CustomRenderOptions = RenderOptions & { Context?: Partial<IAuthContext> };

/** Renders as `user` by default. Pass `Context: { user: undefined }` to render logged out. */
const customRender = (ui: ReactNode, options: CustomRenderOptions = {}) => {
  const { Context, wrapper: Wrapper = Fragment, ...rest } = options;

  return render(ui, {
    ...rest,
    wrapper: ({ children }) => (
      <Wrapper>
        <AuthContext.Provider value={{ ...authContext, ...Context }}>
          {children}
        </AuthContext.Provider>
      </Wrapper>
    ),
  });
};

export * from '@testing-library/react';
export { customRender as render };
