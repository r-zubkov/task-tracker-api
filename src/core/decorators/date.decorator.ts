import { applyDecorators } from '@nestjs/common';
import { IsDateString, Matches } from 'class-validator';

export function IsDate(): PropertyDecorator {
  return validateDateFormat(/^[1-9]\d{3}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
}

export function IsDateTime(): PropertyDecorator {
  return validateDateFormat(
    /^[1-9]\d{3}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):\d{2}:\d{2}(?:\.\d{3})?Z$/,
    'YYYY-MM-DDTHH:mm:ss[.SSS]Z',
  );
}

function validateDateFormat(
  pattern: RegExp,
  format: string,
): PropertyDecorator {
  return applyDecorators(
    IsDateString({ strict: true, strictSeparator: true }),
    Matches(pattern, { message: `$property must use the ${format} format` }),
  );
}
