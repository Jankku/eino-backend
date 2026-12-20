import type { Request } from 'express';
import type { TypedResponse } from '../util/zod.ts';
import { success } from '../util/response.ts';
import { fromDate } from '../util/date.ts';
import { db } from '../db/config.ts';
import { Logger } from '../util/logger.ts';
import {
  type BulletinCondition,
  getAuthenticatedBulletins,
  getConditionBulletins,
  getPublicBulletins,
  getUserBulletins,
} from '../db/bulletins.ts';
import { getUserById } from '../db/users.ts';
import { countUnusedBackupCodes } from '../db/backupcodes.ts';

export const publicBulletins = async (_: Request, res: TypedResponse) => {
  const bulletins = await db.task('publicBulletins', async (t) => await getPublicBulletins(t));
  res.status(200).json(success(bulletins));
};

export const userBulletins = async (_: Request, res: TypedResponse) => {
  const userId = res.locals.userId;
  const bulletins = await db.task('userBulletins', async (t) => {
    let bulletins = await getPublicBulletins(t);

    const authenticatedBulletins = await getAuthenticatedBulletins(t);
    const userBulletins = await getUserBulletins(t, userId);
    bulletins = [...bulletins, ...authenticatedBulletins, ...userBulletins];

    const conditionBulletins = await getConditionBulletins(t);
    if (conditionBulletins.length === 0) return bulletins;

    const user = await getUserById(t, userId);
    const backupCodesMissing =
      Boolean(user.totp_enabled_on) &&
      conditionBulletins.some(({ condition }) => condition === '2fa_backup_codes_missing') &&
      (await countUnusedBackupCodes(t, userId)) === 0;

    const isConditionMet = (condition: BulletinCondition | null): boolean => {
      switch (condition) {
        case '2fa_not_enabled': {
          return !user.totp_enabled_on;
        }
        case '2fa_backup_codes_missing': {
          return backupCodesMissing;
        }
        case 'email_not_verified': {
          return Boolean(user.email && !user.email_verified_on);
        }
        case 'account_anniversary': {
          // Same calendar day in a later year. Temporal moves 29 February to 28 February in
          // non-leap years.
          const now = Temporal.Now.plainDateISO();
          const created = fromDate(user.created_on)
            .toZonedDateTimeISO(Temporal.Now.timeZoneId())
            .toPlainDate();
          const years = now.year - created.year;
          return years >= 1 && created.add({ years }).equals(now);
        }
        default: {
          Logger.warn(`Unknown bulletin condition: ${condition}`);
          return false;
        }
      }
    };

    const applicableConditionBulletins = conditionBulletins.filter(({ condition }) =>
      isConditionMet(condition),
    );
    bulletins = [...bulletins, ...applicableConditionBulletins];

    return bulletins;
  });

  res.status(200).json(success(bulletins));
};
