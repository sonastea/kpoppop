import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { orThrow, type User } from 'src/database/models';
import { PrismaService } from 'src/database/prisma.service';
import { UserService } from 'src/user/user.service';
import { SessionUser, whereSessionUser } from './session-user';

export type LoggedInUser = Pick<User, 'id' | 'username' | 'displayname' | 'role' | 'status'>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UserService
  ) {}

  async validateLoginInfo(username: string, password: string): Promise<LoggedInUser | null> {
    const user = await this.userService.findOneWithCredentials(username);
    if (!user || !user.password) {
      return null;
    }

    if (await bcrypt.compare(password, user.password)) {
      const { password, ...strippedUser } = user;
      return strippedUser;
    }

    return null;
  }

  async isAuthorized(roles: string[], sessionUser: SessionUser): Promise<boolean> {
    const user = await this.prisma.orm.User.where(whereSessionUser(sessionUser))
      .select('role')
      .first();
    return roles.includes(orThrow(user).role);
  }
}
