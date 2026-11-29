function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`Falta la variable de entorno ${name}`);
    return value;
}

export const config = {
    port: Number(process.env.PRINTING_PORT ?? 4100),
    thingiverseUrl: process.env.THINGIVERSE_API_URL ?? 'https://api.thingiverse.com',
    thingiverseToken: (): string => requireEnv('THINGIVERSE_APP_TOKEN'),
    jwtSecret: (): string => requireEnv('JWT_SECRET'),
};
