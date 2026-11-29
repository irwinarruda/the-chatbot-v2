/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE kanban_boards (
      id UUID PRIMARY KEY,
      id_user UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(120) NOT NULL,
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL
    )
  `);
  pgm.sql(`
    CREATE INDEX kanban_boards_id_user_created_at_idx
    ON kanban_boards (id_user, created_at)
  `);
  pgm.sql(`
    CREATE UNIQUE INDEX kanban_boards_one_default_per_user_idx
    ON kanban_boards (id_user)
    WHERE is_default = TRUE
  `);
  pgm.sql(`
    CREATE TABLE kanban_columns (
      id UUID PRIMARY KEY,
      id_board UUID NOT NULL REFERENCES kanban_boards(id) ON DELETE CASCADE,
      name VARCHAR(80) NOT NULL,
      position INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL,
      CONSTRAINT kanban_columns_id_board_unique UNIQUE (id, id_board),
      CONSTRAINT kanban_columns_position_check CHECK (position >= 0)
    )
  `);
  pgm.sql(`
    CREATE INDEX kanban_columns_id_board_position_idx
    ON kanban_columns (id_board, position)
  `);
  pgm.sql(`
    CREATE TABLE kanban_tags (
      id UUID PRIMARY KEY,
      id_board UUID NOT NULL REFERENCES kanban_boards(id) ON DELETE CASCADE,
      name VARCHAR(40) NOT NULL,
      color VARCHAR(24) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL,
      CONSTRAINT kanban_tags_color_check CHECK (
        color IN (
          'neutral',
          'brand',
          'blue',
          'green',
          'amber',
          'red',
          'teal',
          'purple'
        )
      )
    )
  `);
  pgm.sql(`
    CREATE UNIQUE INDEX kanban_tags_id_board_lower_name_idx
    ON kanban_tags (id_board, lower(name))
  `);
  pgm.sql(`
    CREATE TABLE kanban_cards (
      id UUID PRIMARY KEY,
      id_board UUID NOT NULL REFERENCES kanban_boards(id) ON DELETE CASCADE,
      id_column UUID NOT NULL,
      title VARCHAR(160) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      due_date TIMESTAMPTZ,
      position INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL,
      CONSTRAINT kanban_cards_column_board_fk
        FOREIGN KEY (id_column, id_board)
        REFERENCES kanban_columns (id, id_board)
        ON DELETE CASCADE,
      CONSTRAINT kanban_cards_position_check CHECK (position >= 0)
    )
  `);
  pgm.sql(`
    CREATE INDEX kanban_cards_id_column_position_idx
    ON kanban_cards (id_column, position)
  `);
  pgm.sql(`
    CREATE INDEX kanban_cards_id_board_due_date_idx
    ON kanban_cards (id_board, due_date)
  `);
  pgm.sql(`
    CREATE TABLE kanban_card_tags (
      id_card UUID NOT NULL REFERENCES kanban_cards(id) ON DELETE CASCADE,
      id_tag UUID NOT NULL REFERENCES kanban_tags(id) ON DELETE CASCADE,
      PRIMARY KEY (id_card, id_tag)
    )
  `);
  pgm.sql(`
    CREATE INDEX kanban_card_tags_id_tag_idx
    ON kanban_card_tags (id_tag)
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
export const down = (pgm) => {
  pgm.sql(`DROP TABLE kanban_card_tags`);
  pgm.sql(`DROP TABLE kanban_cards`);
  pgm.sql(`DROP TABLE kanban_tags`);
  pgm.sql(`DROP TABLE kanban_columns`);
  pgm.sql(`DROP TABLE kanban_boards`);
};
