import { Transform } from 'class-transformer';
import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_DATE_MESSAGE = 'La fecha debe tener el formato AAAA-MM-DD';

export const LocalDate = () =>
  applyDecorators(
    Matches(LOCAL_DATE, { message: LOCAL_DATE_MESSAGE }),
    IsISO8601({ strict: true }, { message: LOCAL_DATE_MESSAGE }),
  );

export const QueryBoolean = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' || value === true
      ? true
      : value === 'false' || value === false
        ? false
        : value,
  );
