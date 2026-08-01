import { Controller, Get, Param } from '@nestjs/common';

import { LocationsService, type LocalityResponse } from './locations.service';

@Controller('locations')
export class LocationsController {
  public constructor(private readonly locations: LocationsService) {}

  @Get('phases')
  public phases(): Promise<LocalityResponse[]> {
    return this.locations.listPhases();
  }

  @Get('phases/:phaseCode/neighborhoods')
  public neighborhoods(@Param('phaseCode') phaseCode: string): Promise<LocalityResponse[]> {
    return this.locations.listNeighborhoods(phaseCode);
  }
}
