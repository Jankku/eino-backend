import type { MigrationBuilder } from 'node-pg-migrate';

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable('two_factor_backup_codes', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('uuid_generate_v4()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    code_hash: { type: 'text', notNull: true },
    created_on: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    used_on: { type: 'timestamptz' },
  });
  pgm.addConstraint('two_factor_backup_codes', 'two_factor_backup_codes_user_id_code_hash_key', {
    unique: ['user_id', 'code_hash'],
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable('two_factor_backup_codes');
}
