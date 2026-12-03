import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { APP_ID } from '../contracts/printer';
import { config } from '../config';

// Misma semántica que hasRequiredScope del backend principal: `*` y comodines por segmento.
export function hasScope(scopes: string[], action: string, resource: string): boolean {
    if (scopes.includes('*')) return true;
    const patterns = [
        `${APP_ID}:${action}:${resource}`,
        `${APP_ID}:${action}:*`,
        `${APP_ID}:*:${resource}`,
        `${APP_ID}:*:*`,
        `*:${action}:${resource}`,
        `*:${action}:*`,
        `*:*:${resource}`,
        `*:*:*`,
    ];
    return scopes.some((scope) => patterns.includes(scope));
}

export function scopesFromClaims(claims: unknown): string[] {
    if (typeof claims !== 'object' || claims === null) return [];
    const scopes = (claims as { scopes?: unknown }).scopes;
    if (!Array.isArray(scopes)) return [];
    return scopes.filter((s): s is string => typeof s === 'string' && s.length > 0);
}

// Un token emitido para otra app no sirve aquí. Sin appId solo se acepta si trae `*` (admin global).
export function claimsTargetThisApp(claims: unknown): boolean {
    if (typeof claims !== 'object' || claims === null) return false;
    const { appId } = claims as { appId?: unknown };
    if (appId === undefined) return scopesFromClaims(claims).includes('*');
    return appId === APP_ID;
}

export function verifyToken(req: Request, res: Response, next: NextFunction): void {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing or invalid Authorization header' });
        return;
    }
    try {
        const claims = jwt.verify(header.slice('Bearer '.length).trim(), config.jwtSecret());
        if (!claimsTargetThisApp(claims)) {
            res.status(403).json({ error: 'Token not issued for this app' });
            return;
        }
        res.locals.scopes = scopesFromClaims(claims);
        next();
    } catch {
        res.status(401).json({ error: 'Invalid or expired token' });
    }
}

export function requireScope(action: string, resource: string) {
    return (_req: Request, res: Response, next: NextFunction): void => {
        const scopes: string[] = Array.isArray(res.locals.scopes) ? res.locals.scopes : [];
        if (hasScope(scopes, action, resource)) {
            next();
            return;
        }
        res.status(403).json({ error: 'Insufficient scope' });
    };
}
