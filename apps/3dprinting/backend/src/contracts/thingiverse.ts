// Lo que el frontend recibe. El backend normaliza la respuesta de Thingiverse y no expone el token.
export interface ThingSummary {
    id: number;
    name: string;
    thumbnail: string | null;
    url: string | null;
    creator: string | null;
}

export interface ThingSearchResult {
    total: number;
    page: number;
    perPage: number;
    items: ThingSummary[];
}

export interface ThingDetail extends ThingSummary {
    description: string | null;
}
