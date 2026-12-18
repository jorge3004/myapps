-- Migration 007: record verifier-only initial recovery-code issuance and replacement.
-- Apply through the guarded migration command. Never edit after applying.
ALTER TABLE platform_identity_setup_events
  MODIFY event_type ENUM('authority-issued', 'recovery-code-saved', 'setup-completed',
    'owner-code-issued', 'owner-code-exchanged', 'email-verified',
    'setup-link-confirmed', 'password-established',
    'authenticator-started', 'authenticator-restarted', 'authenticator-verified',
    'recovery-code-issued') NOT NULL;
