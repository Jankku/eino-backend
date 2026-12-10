import { z } from 'zod';
import { errorMessages } from '../../util/errormessages.ts';
import { optionalEmailSchema, optionalTwoFactorCodeSchema } from '../../util/zodschema.ts';

export const updateEmailSchema = z.object({
  body: z.object({
    email: optionalEmailSchema,
    twoFactorCode: optionalTwoFactorCodeSchema,
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    otp: z.string().length(6, { error: errorMessages.OTP_INVALID }),
  }),
});
