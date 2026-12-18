-- Migration 005: unfinished-setup restart links and initial-password audit.
-- Apply through the guarded migration command. Never edit after applying.
CREATE TABLE platform_identity_setup_restart_state (
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  last_request_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (account_id),
  CONSTRAINT fk_platform_restart_state_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

CREATE TABLE platform_identity_setup_restart_links (
  verifier BINARY(32) NOT NULL,
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  email_lookup VARBINARY(1280) NOT NULL,
  issued_at BIGINT UNSIGNED NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  consumed_at BIGINT UNSIGNED NULL,
  delivery_state ENUM('pending', 'accepted', 'failed') NOT NULL DEFAULT 'pending',
  PRIMARY KEY (verifier),
  CONSTRAINT fk_platform_restart_link_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

ALTER TABLE platform_identity_setup_events
  MODIFY event_type ENUM('authority-issued', 'recovery-code-saved', 'setup-completed',
    'owner-code-issued', 'owner-code-exchanged', 'email-verified',
    'setup-link-confirmed', 'password-established') NOT NULL;
