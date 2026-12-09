import type { MigrationBuilder } from 'node-pg-migrate';

// Audits written before actor_user_id existed only carry a username. Link them to the user
// so they appear in profile exports. The created_on check skips audits of a deleted account
// whose username was later re-registered.
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    UPDATE audit_log a SET actor_user_id = u.user_id
    FROM users u
    WHERE a.actor_user_id IS NULL
      AND a.username = u.username
      AND a.created_on >= u.created_on - interval '1 second'
  `);
}

export async function down(): Promise<void> {}
