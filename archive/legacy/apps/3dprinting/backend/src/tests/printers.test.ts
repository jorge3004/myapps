import assert from 'node:assert/strict';
import test from 'node:test';
import { claimsTargetThisApp, hasScope, scopesFromClaims } from '../auth/auth';
import { MemoryPrinterRepository } from '../repositories/MemoryPrinterRepository';
import { snapshotStates, subscribe } from '../services/eventBus';
import { createPrinter, getPrinter, reportState, sendCommand, setPrinterRepository, updatePrinter, ValidationError } from '../services/printerService';

test('hasScope respeta comodines y la app 3dprinting', () => {
    assert.equal(hasScope(['3dprinting:read:printers'], 'read', 'printers'), true);
    assert.equal(hasScope(['3dprinting:read:printers'], 'write', 'printers'), false);
    assert.equal(hasScope(['catalog:write:printers'], 'write', 'printers'), false);
    assert.equal(hasScope(['*'], 'write', 'printers'), true);
});

test('claimsTargetThisApp rechaza tokens de otras apps', () => {
    assert.equal(claimsTargetThisApp({ appId: '3dprinting', scopes: [] }), true);
    assert.equal(claimsTargetThisApp({ appId: 'app1', scopes: ['*'] }), false);
    assert.equal(claimsTargetThisApp({ scopes: ['*'] }), true);
    assert.equal(claimsTargetThisApp({ scopes: ['3dprinting:read:printers'] }), false);
});

test('scopesFromClaims ignora valores no válidos', () => {
    assert.deepEqual(scopesFromClaims({ scopes: ['a', 1, ''] }), ['a']);
    assert.deepEqual(scopesFromClaims('x'), []);
});

test('createPrinter valida el nombre y updatePrinter parchea', async () => {
    setPrinterRepository(new MemoryPrinterRepository());
    await assert.rejects(() => createPrinter({ name: '  ' }), ValidationError);
    const printer = await createPrinter({ name: ' Ender 3 ' });
    assert.equal(printer.name, 'Ender 3');
    assert.equal(printer.status, 'offline');
    const updated = await updatePrinter(printer.id, { isActive: false });
    assert.equal(updated?.isActive, false);
    assert.equal(await updatePrinter('nope', { name: 'x' }), undefined);
});

test('reportState actualiza el estado y entrega el comando pendiente una sola vez', async () => {
    setPrinterRepository(new MemoryPrinterRepository());
    const printer = await createPrinter({ name: 'Ender' });
    await assert.rejects(() => sendCommand(printer.id, { type: 'start' }), ValidationError);
    await assert.rejects(() => sendCommand(printer.id, { type: 'explode' }), ValidationError);
    const command = await sendCommand(printer.id, { type: 'pause' });
    assert.equal(command?.type, 'pause');

    const first = await reportState(printer.id, { status: 'printing', temperatures: { nozzle: 200, bed: 60 }, progress: 10 });
    assert.equal(first?.command?.type, 'pause');
    const second = await reportState(printer.id, { status: 'paused' });
    assert.equal(second?.command, null);
    assert.equal((await getPrinter(printer.id))?.status, 'paused');

    await assert.rejects(() => reportState(printer.id, { status: 'bogus' }), ValidationError);
    assert.equal(await reportState('nope', { status: 'idle' }), undefined);
    assert.equal(await sendCommand('nope', { type: 'cancel' }), undefined);
});

test('reportState publica printer:state y el snapshot guarda el último', async () => {
    setPrinterRepository(new MemoryPrinterRepository());
    const received: string[] = [];
    const unsubscribe = subscribe((name) => received.push(name));
    const printer = await createPrinter({ name: 'Ender' });
    await reportState(printer.id, { status: 'printing', progress: 42 });
    unsubscribe();
    await reportState(printer.id, { status: 'idle' });
    assert.deepEqual(received, ['printer:list', 'printer:state']);
    assert.equal(snapshotStates().find((s) => s.printerId === printer.id)?.state.status, 'idle');
});
