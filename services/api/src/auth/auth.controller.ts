import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import { AllowUnlinkedIdentity } from './allow-unlinked-identity.decorator';
import { AuthService } from './auth.service';
import type { AuthenticatedUser } from './auth.types';
import { AuthenticationGuard } from './authentication.guard';
import { CurrentIdentity } from './current-identity.decorator';
import { CurrentUser } from './current-user.decorator';
import { SyncRequestDto } from './sync-request.dto';
import type { VerifiedIdentity } from './token-verifier';

@Controller('auth')
@UseGuards(AuthenticationGuard)
export class AuthController {
  public constructor(private readonly authService: AuthService) {}

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @AllowUnlinkedIdentity()
  public async synchronize(
    @CurrentIdentity() identity: VerifiedIdentity | undefined,
    @Body() body: SyncRequestDto,
  ): Promise<AuthenticatedUser> {
    void body;
    if (!identity) {
      throw new UnauthorizedException('Authentication required');
    }
    return this.authService.synchronize(identity);
  }

  @Get('me')
  public me(@CurrentUser() user: AuthenticatedUser | undefined): AuthenticatedUser {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    return user;
  }
}
