import dotenv from 'dotenv';
import express from 'express';
import { config } from './config';
import printerRoutes from './routes/printerRoutes';
import thingiverseRoutes from './routes/thingiverseRoutes';

dotenv.config();

const app = express();
const port = config.port;
config.jwtSecret();

app.use(express.json());

app.get('/health', (_req, res) => {
    res.json({ app: '3dprinting-backend', status: 'ok' });
});

app.use('/api/printers', printerRoutes);
app.use('/api/thingiverse', thingiverseRoutes);

app.listen(port, () => {
    console.log(`3DPrinting backend listening on port ${port}`);
});
