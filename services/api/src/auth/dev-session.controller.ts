import { Body, Controller, NotFoundException, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { DevelopmentSessionDto } from './dev-session.dto';
import { developmentPersonas, signDevelopmentToken } from './dev-token';

@Controller('dev')
export class DevSessionController {
  public constructor(private readonly config: ConfigService) {}

  @Post('session')
  public create(@Body() body: DevelopmentSessionDto): {
    token: string;
    expiresAt: string;
    persona: string;
    displayName: string;
  } {
    if (
      this.config.get<string>('NODE_ENV') === 'production' ||
      this.config.get<string>('AUTH_VERIFIER') !== 'DEV' ||
      !this.config.get<boolean>('DEV_TOOLS_ENABLED')
    ) {
      throw new NotFoundException();
    }
    const signed = signDevelopmentToken(
      body.persona,
      this.config.getOrThrow<string>('DEV_AUTH_SECRET'),
    );
    return {
      ...signed,
      persona: body.persona,
      displayName: developmentPersonas[body.persona].displayName,
    };
  }
}
