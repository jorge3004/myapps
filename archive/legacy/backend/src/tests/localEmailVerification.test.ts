import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalEmailVerification } from '../services/localEmailVerification';

test('opening a link does not consume it; confirmation is single-use', () => {
    const verification = new LocalEmailVerification(() => 0);
    const link = verification.start('account-1', 'user@example.invalid');

    assert.equal(verification.inspect(link.token), 'valid');
    assert.equal(verification.inspect(link.token), 'valid');
    assert.deepEqual(verification.confirm(link.token), {
        status: 'verified',
        accountId: 'account-1',
        email: 'user@example.invalid'
    });
    assert.deepEqual(verification.confirm(link.token), { status: 'used' });
    assert.throws(() => verification.resend('account-1'), /already verified/);
});

test('links expire exactly 24 hours after issuance', () => {
    let now = 0;
    const verification = new LocalEmailVerification(() => now);
    const link = verification.start('account-1', 'user@example.invalid');
    now = 24 * 60 * 60 * 1000 - 1;
    assert.equal(verification.inspect(link.token), 'valid');
    now += 1;
    assert.equal(verification.inspect(link.token), 'expired');
    assert.deepEqual(verification.confirm(link.token), { status: 'expired' });
});

test('resends are limited to 60 seconds and earlier links remain valid until confirmation', () => {
    let now = 0;
    const verification = new LocalEmailVerification(() => now);
    const first = verification.start('account-1', 'user@example.invalid');
    const second = verification.resend('account-1');
    assert.equal(second.status, 'issued');
    if (second.status !== 'issued') throw new Error('Expected an issued link');

    now = 59_999;
    assert.deepEqual(verification.resend('account-1'), { status: 'wait', retryAfterMs: 1 });
    now = 60_000;
    assert.equal(verification.resend('account-1').status, 'issued');
    assert.equal(verification.inspect(first.token), 'valid');
    assert.equal(verification.confirm(first.token).status, 'verified');
    assert.equal(verification.inspect(second.link.token), 'invalid');
});

test('correcting an unverified email invalidates old links and verifies only the replacement', () => {
    const verification = new LocalEmailVerification(() => 0);
    const oldLink = verification.start('account-1', 'old@example.invalid');
    const newLink = verification.correctEmail('account-1', 'new@example.invalid');

    assert.deepEqual(verification.confirm(oldLink.token), { status: 'invalid' });
    assert.deepEqual(verification.confirm(newLink.token), {
        status: 'verified',
        accountId: 'account-1',
        email: 'new@example.invalid'
    });
});

test('verification links are isolated by account', () => {
    const verification = new LocalEmailVerification(() => 0);
    const first = verification.start('account-1', 'first@example.invalid');
    const second = verification.start('account-2', 'second@example.invalid');

    assert.deepEqual(verification.confirm('not-a-link'), { status: 'invalid' });
    assert.equal(verification.confirm(first.token).status, 'verified');
    assert.equal(verification.inspect(second.token), 'valid');
});
