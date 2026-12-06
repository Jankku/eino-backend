import type { MigrationBuilder } from 'node-pg-migrate';

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    -- These actions are no longer audited; keeping them makes the settings unsavable.
    UPDATE discord_audit_settings
    SET actions = array_remove(array_remove(actions, 'password_reset_email_sent'), 'access_token_refresh');
  `);
}

export async function down(): Promise<void> {}
