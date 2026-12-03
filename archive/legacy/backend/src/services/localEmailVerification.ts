import { createHash, randomBytes } from 'crypto';

const LINK_VALIDITY_MS = 24 * 60 * 60 * 1000;
const RESEND_INTERVAL_MS = 60 * 1000;

type LinkStatus = 'valid' | 'expired' | 'used' | 'invalid';

interface AccountState {
    email: string;
    verified: boolean;
    lastResendAt?: number;
}

interface LinkState {
    accountId: string;
    email: string;
    expiresAt: number;
    used: boolean;
}

interface IssuedLink {
    token: string;
    expiresAt: number;
}

type ResendResult =
    | { status: 'issued'; link: IssuedLink }
    | { status: 'wait'; retryAfterMs: number };

type ConfirmResult =
    | { status: 'verified'; accountId: string; email: string }
    | { status: Exclude<LinkStatus, 'valid'> };

function hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
}

// Local-only model: it is not connected to accounts, email delivery, or an API.
export class LocalEmailVerification {
    private readonly accounts = new Map<string, AccountState>();
    private readonly links = new Map<string, LinkState>();

    constructor(private readonly now: () => number = Date.now) {}

    start(accountId: string, email: string): IssuedLink {
        this.requireValue(accountId, 'accountId');
        this.requireValue(email, 'email');
        if (this.accounts.has(accountId)) {
            throw new Error('Verification has already been started for this account');
        }

        const account: AccountState = { email, verified: false };
        const link = this.issue(accountId, account, this.now());
        this.accounts.set(accountId, account);
        return link;
    }

    resend(accountId: string): ResendResult {
        const account = this.getPendingAccount(accountId);
        const now = this.now();
        if (account.lastResendAt !== undefined) {
            const retryAfterMs = RESEND_INTERVAL_MS - (now - account.lastResendAt);
            if (retryAfterMs > 0) return { status: 'wait', retryAfterMs };
        }

        const link = this.issue(accountId, account, now);
        account.lastResendAt = now;
        return { status: 'issued', link };
    }

    correctEmail(accountId: string, email: string): IssuedLink {
        this.requireValue(email, 'email');
        const account = this.getPendingAccount(accountId);
        const link = this.issue(accountId, { ...account, email }, this.now());
        this.invalidateLinks(accountId, hashToken(link.token));
        account.email = email;
        return link;
    }

    inspect(token: string): LinkStatus {
        const link = this.links.get(hashToken(token));
        if (!link) return 'invalid';
        if (link.used) return 'used';
        if (this.now() >= link.expiresAt) return 'expired';
        return 'valid';
    }

    confirm(token: string): ConfirmResult {
        const status = this.inspect(token);
        if (status !== 'valid') return { status };

        const tokenHash = hashToken(token);
        const link = this.links.get(tokenHash);
        if (!link) throw new Error('Verification link disappeared');
        const account = this.getPendingAccount(link.accountId);
        if (account.email !== link.email) {
            throw new Error('Verification link does not match the current email');
        }

        account.verified = true;
        this.invalidateLinks(link.accountId);
        this.links.set(tokenHash, { ...link, used: true });
        return { status: 'verified', accountId: link.accountId, email: link.email };
    }

    private issue(accountId: string, account: AccountState, now: number): IssuedLink {
        const token = randomBytes(32).toString('base64url');
        const tokenHash = hashToken(token);
        if (this.links.has(tokenHash)) throw new Error('Verification token collision');
        const expiresAt = now + LINK_VALIDITY_MS;
        this.links.set(tokenHash, { accountId, email: account.email, expiresAt, used: false });
        return { token, expiresAt };
    }

    private invalidateLinks(accountId: string, exceptHash?: string): void {
        for (const [hash, link] of this.links) {
            if (link.accountId === accountId && hash !== exceptHash) this.links.delete(hash);
        }
    }

    private getPendingAccount(accountId: string): AccountState {
        const account = this.accounts.get(accountId);
        if (!account) throw new Error('Verification account not found');
        if (account.verified) throw new Error('Email is already verified');
        return account;
    }

    private requireValue(value: string, name: string): void {
        if (!value.trim()) throw new Error(`${name} is required`);
    }
}
