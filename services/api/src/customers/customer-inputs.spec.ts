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
      label: 'Home',
      formattedAddress: 'Test address',
      latitude: 91,
      longitude: 181,
    });

    const errors = await validate(dto);
    expect(errors.map((error) => error.property).sort()).toEqual(['latitude', 'longitude']);
  });
});
