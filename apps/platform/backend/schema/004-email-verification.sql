-- Migration 004: durable email proof and separate initial-password-only permission.
-- Apply through the guarded migration command. Never edit after applying.
CREATE TABLE platform_identity_email_verification_state (
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  last_request_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (account_id),
  CONSTRAINT fk_platform_verification_state_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

CREATE TABLE platform_identity_email_verification_links (
  verifier BINARY(32) NOT NULL,
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  email_lookup VARBINARY(1280) NOT NULL,
  issued_at BIGINT UNSIGNED NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  consumed_at BIGINT UNSIGNED NULL,
  delivery_state ENUM('pending', 'accepted', 'failed') NOT NULL DEFAULT 'pending',
  PRIMARY KEY (verifier),
  CONSTRAINT fk_platform_verification_link_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

CREATE TABLE platform_identity_initial_setup_permissions (
  verifier BINARY(32) NOT NULL,
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  email_lookup VARBINARY(1280) NOT NULL,
  marker BINARY(16) NOT NULL,
  issued_at BIGINT UNSIGNED NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  consumed_at BIGINT UNSIGNED NULL,
  PRIMARY KEY (verifier),
  CONSTRAINT fk_platform_setup_permission_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

ALTER TABLE platform_identity_setup_events
  MODIFY event_type ENUM('authority-issued', 'recovery-code-saved', 'setup-completed',
    'owner-code-issued', 'owner-code-exchanged', 'email-verified') NOT NULL,
  MODIFY actor_kind ENUM('trusted-terminal', 'setup-authority', 'owner-provisioning',
    'owner-code', 'email-link') NOT NULL;
