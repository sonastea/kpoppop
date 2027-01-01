import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserService } from 'src/user/user.service';

@Injectable()
export class AuthService {
  constructor(private readonly userService: UserService) {}

  /** The user with this name and password, or null when either is wrong. */
  async validateLoginInfo(username: string, password: string) {
    const found = await this.userService.findOneWithCredentials({ username });
    // They can only log in with Discord when they don't have one
    if (!found?.password) return null;

    const { password: hash, ...user } = found;
    return (await bcrypt.compare(password, hash)) ? user : null;
  }
}
