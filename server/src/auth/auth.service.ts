import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from 'src/database/prisma.service';
import { SessionUser, whereSessionUser } from './session-user';
import { UserService } from 'src/user/user.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UserService
  ) {}

  async validateLoginInfo(username: string, password: string): Promise<Prisma.UserWhereInput> {
    const user = await this.userService.findOneWithCredentials({ username });
    if (!user || !user.password) {
      return null;
    }

    if (await bcrypt.compare(password, <string>user.password)) {
      const { password, refreshtoken, ...strippedUser } = user;
      return strippedUser;
    }

    return null;
  }

  async isAuthorized(roles: string[], user: SessionUser): Promise<boolean> {
    const found = await this.prisma.user.findFirst({
      where: whereSessionUser(user),
      select: { role: true },
    });
    return !!found && roles.includes(found.role);
  }
}
