-- Migration 002: apply through the guarded migration command after 001. Never edit after applying.
CREATE TABLE platform_identity_setup_events (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  setup_revision BIGINT UNSIGNED NOT NULL,
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  event_type ENUM('authority-issued', 'recovery-code-saved', 'setup-completed') NOT NULL,
  actor_kind ENUM('trusted-terminal', 'setup-authority') NOT NULL,
  occurred_at BIGINT UNSIGNED NOT NULL,
  recovery_generation BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_platform_setup_event_revision (setup_revision),
  CONSTRAINT fk_platform_setup_event_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;
