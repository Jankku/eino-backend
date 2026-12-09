import type { MigrationBuilder } from 'node-pg-migrate';

// The newest accepted TOTP time step. A code is accepted only for a later step, so it can't be replayed.
export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumn('verifications', { last_used_counter: { type: 'integer', notNull: false } });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropColumn('verifications', 'last_used_counter');
}
