-- Migration 003: private owner provisioning and single-use web setup codes.
-- Apply through the guarded migration command. Never edit after applying.
CREATE TABLE platform_identity_setup_owner_codes (
  verifier BINARY(32) NOT NULL,
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  issued_at BIGINT UNSIGNED NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  consumed_at BIGINT UNSIGNED NULL,
  revoked_at BIGINT UNSIGNED NULL,
  PRIMARY KEY (verifier),
  CONSTRAINT fk_platform_owner_code_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

ALTER TABLE platform_identity_setup_events
  MODIFY event_type ENUM('authority-issued', 'recovery-code-saved', 'setup-completed',
    'owner-code-issued', 'owner-code-exchanged') NOT NULL,
  MODIFY actor_kind ENUM('trusted-terminal', 'setup-authority', 'owner-provisioning', 'owner-code') NOT NULL;
