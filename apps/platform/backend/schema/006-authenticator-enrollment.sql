-- Migration 006: owner-bound pending authenticator enrollment and durable attempt limits.
-- Apply through the guarded migration command. Never edit after applying.
ALTER TABLE platform_identity_totp
  ADD enrollment_id BINARY(16) NULL,
  ADD enrollment_owner_verifier BINARY(32) NULL,
  ADD enrollment_email_lookup VARBINARY(1280) NULL,
  ADD enrollment_issued_at BIGINT UNSIGNED NULL,
  ADD enrollment_expires_at BIGINT UNSIGNED NULL,
  ADD attempt_window_at BIGINT UNSIGNED NULL,
  ADD failed_attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0;

ALTER TABLE platform_identity_setup_events
  MODIFY event_type ENUM('authority-issued', 'recovery-code-saved', 'setup-completed',
    'owner-code-issued', 'owner-code-exchanged', 'email-verified',
    'setup-link-confirmed', 'password-established',
    'authenticator-started', 'authenticator-restarted', 'authenticator-verified') NOT NULL;
