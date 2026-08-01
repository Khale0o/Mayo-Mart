import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateAddressDto } from '../addresses/address.dto';
import { PutCustomerProfileDto } from './customer-profile.dto';

describe('customer input DTOs', () => {
  it('normalizes approved profile text', async () => {
    const dto = plainToInstance(PutCustomerProfileDto, {
      fullName: '  Mona   Ahmed  ',
    });

    await expect(validate(dto)).resolves.toEqual([]);
    expect(dto.fullName).toBe('Mona Ahmed');
  });

  it('rejects invalid address coordinates', async () => {
    const dto = plainToInstance(CreateAddressDto, {
      label: 'HOME',
      cityCode: 'MAYO_15',
      phaseCode: 'TEST_PHASE',
      neighborhoodCode: 'TEST_NEIGHBORHOOD',
      streetOrMarket: 'شارع تجريبي',
      building: '1',
      latitude: 91,
      longitude: 181,
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property).sort()).toEqual(['latitude', 'longitude']);
  });
});
