import { PassportModule as NestPassportModule } from '@nestjs/passport';

/** For every module with a guard that logs somebody in, which has the options of its module. */
export const PassportModule = NestPassportModule.register({ session: true });
