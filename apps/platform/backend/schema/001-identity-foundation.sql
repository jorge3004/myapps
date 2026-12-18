-- Migration 001: initial identity tables for MySQL/Percona 5.7.
-- Apply through the guarded migration command. Never edit after applying; DDL implicitly commits.

CREATE TABLE platform_identity_accounts (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  email VARCHAR(320) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  email_lookup VARBINARY(1280) NOT NULL,
  given_names TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  first_last_name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  second_last_name TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  email_verified_at BIGINT UNSIGNED NULL,
  password_hash VARBINARY(1024) NULL,
  password_established_at BIGINT UNSIGNED NULL,
  platform_administrator_granted_at BIGINT UNSIGNED NULL,
  created_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_platform_identity_email (email_lookup)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

CREATE TABLE platform_identity_totp (
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  encrypted_secret VARBINARY(2048) NOT NULL,
  encryption_key_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  verified_at BIGINT UNSIGNED NULL,
  last_accepted_time_step BIGINT UNSIGNED NULL,
  PRIMARY KEY (account_id),
  CONSTRAINT fk_platform_totp_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

CREATE TABLE platform_identity_recovery (
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  generation BIGINT UNSIGNED NOT NULL DEFAULT 0,
  verifier BINARY(32) NULL,
  issued_at BIGINT UNSIGNED NULL,
  consumed_at BIGINT UNSIGNED NULL,
  saved_acknowledged_at BIGINT UNSIGNED NULL,
  replacement_required BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (account_id),
  CONSTRAINT fk_platform_recovery_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

CREATE TABLE platform_identity_bootstrap (
  singleton ENUM('initial') NOT NULL,
  account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
  authority_account_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  authority_verifier BINARY(32) NULL,
  authority_issued_at BIGINT UNSIGNED NULL,
  authority_expires_at BIGINT UNSIGNED NULL,
  completed_at BIGINT UNSIGNED NULL,
  PRIMARY KEY (singleton),
  CONSTRAINT fk_platform_bootstrap_account FOREIGN KEY (account_id)
    REFERENCES platform_identity_accounts (id),
  CONSTRAINT fk_platform_bootstrap_authority_account FOREIGN KEY (authority_account_id)
    REFERENCES platform_identity_accounts (id)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC;

INSERT INTO platform_identity_bootstrap (singleton) VALUES ('initial');
