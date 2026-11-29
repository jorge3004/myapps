import assert from 'node:assert/strict';
import test from 'node:test';
import { ThingiverseService, ThingiverseUpstreamError, ThingiverseValidationError } from '../services/thingiverseService';

function fakeFetch(status: number, body: unknown, calls: { url: string; auth: string | undefined }[]): typeof fetch {
    return (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), auth: new Headers(init?.headers).get('authorization') ?? undefined });
        return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;
}

const hit = { id: 7, name: 'Benchy', thumbnail: 'http://img/t.jpg', public_url: 'http://t/7', creator: { name: 'ana' }, secret: 'x' };

test('search normaliza la respuesta, envía el token por cabecera y cachea', async () => {
    const calls: { url: string; auth: string | undefined }[] = [];
    const svc = new ThingiverseService({ baseUrl: 'http://up', token: 'tok', fetchFn: fakeFetch(200, { total: 1, hits: [hit, { bad: true }] }, calls) });
    const r = await svc.search('boat ship', 2, 5);
    assert.deepEqual(r, { total: 1, page: 2, perPage: 5, items: [{ id: 7, name: 'Benchy', thumbnail: 'http://img/t.jpg', url: 'http://t/7', creator: 'ana' }] });
    assert.equal(calls[0]?.url, 'http://up/search/boat%20ship?page=2&per_page=5');
    assert.equal(calls[0]?.auth, 'Bearer tok');
    assert.ok(!calls[0]?.url.includes('tok'));
    await svc.search('boat ship', 2, 5);
    assert.equal(calls.length, 1);
});

test('la caché expira', async () => {
    const calls: { url: string; auth: string | undefined }[] = [];
    let t = 0;
    const svc = new ThingiverseService({ baseUrl: 'http://up', token: 'tok', cacheTtlMs: 1000, now: () => t, fetchFn: fakeFetch(200, { hits: [] }, calls) });
    await svc.search('a');
    t = 1500;
    await svc.search('a');
    assert.equal(calls.length, 2);
});

test('valida entradas antes de llamar a Thingiverse', async () => {
    const calls: { url: string; auth: string | undefined }[] = [];
    const svc = new ThingiverseService({ baseUrl: 'http://up', token: 't', fetchFn: fakeFetch(200, {}, calls) });
    await assert.rejects(svc.search('  '), ThingiverseValidationError);
    await assert.rejects(svc.search('a', 0), ThingiverseValidationError);
    await assert.rejects(svc.search('a', 1, 500), ThingiverseValidationError);
    await assert.rejects(svc.getThing(-1), ThingiverseValidationError);
    assert.equal(calls.length, 0);
});

test('getThing devuelve la descripción y mapea 404 y errores del upstream', async () => {
    const ok = new ThingiverseService({ baseUrl: 'http://up', token: 't', fetchFn: fakeFetch(200, { ...hit, description: 'hola' }, []) });
    assert.equal((await ok.getThing(7)).description, 'hola');
    const nf = new ThingiverseService({ baseUrl: 'http://up', token: 't', fetchFn: fakeFetch(404, {}, []) });
    await assert.rejects(nf.getThing(9), (e: unknown) => e instanceof ThingiverseUpstreamError && e.status === 404);
    const bad = new ThingiverseService({ baseUrl: 'http://up', token: 't', fetchFn: fakeFetch(500, {}, []) });
    await assert.rejects(bad.getThing(9), (e: unknown) => e instanceof ThingiverseUpstreamError && e.status === 502);
});
