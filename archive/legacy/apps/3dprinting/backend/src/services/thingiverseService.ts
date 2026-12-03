import type { ThingDetail, ThingSearchResult, ThingSummary } from '../contracts/thingiverse';

export class ThingiverseValidationError extends Error {}
export class ThingiverseUpstreamError extends Error {
    constructor(message: string, readonly status: number) {
        super(message);
    }
}

export interface ThingiverseOptions {
    baseUrl: string;
    token: string;
    fetchFn?: typeof fetch;
    cacheTtlMs?: number;
    now?: () => number;
}

const MAX_PER_PAGE = 30;

function str(value: unknown): string | null {
    return typeof value === 'string' && value.length > 0 ? value : null;
}

function record(value: unknown): Record<string, unknown> {
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

export function toSummary(raw: unknown): ThingSummary | null {
    const r = record(raw);
    if (typeof r.id !== 'number' || typeof r.name !== 'string') return null;
    return {
        id: r.id,
        name: r.name,
        thumbnail: str(r.thumbnail) ?? str(r.preview_image),
        url: str(r.public_url),
        creator: str(record(r.creator).name),
    };
}

export class ThingiverseService {
    private readonly cache = new Map<string, { expires: number; value: unknown }>();
    private readonly fetchFn: typeof fetch;
    private readonly ttl: number;
    private readonly now: () => number;

    constructor(private readonly options: ThingiverseOptions) {
        this.fetchFn = options.fetchFn ?? fetch;
        this.ttl = options.cacheTtlMs ?? 5 * 60_000;
        this.now = options.now ?? Date.now;
    }

    async search(term: string, page = 1, perPage = 9): Promise<ThingSearchResult> {
        const cleanTerm = term.trim();
        if (!cleanTerm || cleanTerm.length > 100) throw new ThingiverseValidationError('Término de búsqueda inválido');
        if (!Number.isInteger(page) || page < 1) throw new ThingiverseValidationError('page inválido');
        if (!Number.isInteger(perPage) || perPage < 1 || perPage > MAX_PER_PAGE) {
            throw new ThingiverseValidationError(`per_page debe estar entre 1 y ${MAX_PER_PAGE}`);
        }
        const path = `/search/${encodeURIComponent(cleanTerm)}?page=${page}&per_page=${perPage}`;
        const body = record(await this.get(path));
        const hits = Array.isArray(body.hits) ? body.hits : [];
        return {
            total: typeof body.total === 'number' ? body.total : hits.length,
            page,
            perPage,
            items: hits.map(toSummary).filter((t): t is ThingSummary => t !== null),
        };
    }

    async getThing(id: number): Promise<ThingDetail> {
        if (!Number.isInteger(id) || id < 1) throw new ThingiverseValidationError('id inválido');
        const raw = await this.get(`/things/${id}`);
        const summary = toSummary(raw);
        if (!summary) throw new ThingiverseUpstreamError('Respuesta inesperada de Thingiverse', 502);
        return { ...summary, description: str(record(raw).description) };
    }

    private async get(path: string): Promise<unknown> {
        const cached = this.cache.get(path);
        if (cached && cached.expires > this.now()) return cached.value;
        let response: Response;
        try {
            response = await this.fetchFn(`${this.options.baseUrl}${path}`, {
                headers: { Authorization: `Bearer ${this.options.token}` },
                signal: AbortSignal.timeout(8000),
            });
        } catch {
            throw new ThingiverseUpstreamError('Thingiverse no responde', 502);
        }
        if (response.status === 404) throw new ThingiverseUpstreamError('No encontrado en Thingiverse', 404);
        if (!response.ok) {
            console.error(`Thingiverse respondió ${response.status} en ${path.split('?')[0]}`);
            const hint = response.status === 401 || response.status === 403 ? ' (token rechazado)' : '';
            throw new ThingiverseUpstreamError(`Error de Thingiverse: ${response.status}${hint}`, 502);
        }
        const value: unknown = await response.json();
        this.cache.set(path, { expires: this.now() + this.ttl, value });
        return value;
    }
}
