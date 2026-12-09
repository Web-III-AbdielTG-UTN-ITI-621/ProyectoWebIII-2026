
import express from 'express';
import cors from 'cors';

import userRoutes from './routes/userRoutes.js';
import academicRoutes from './routes/academicRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import templateRoutes from './routes/templateRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import incidentRoutes from './routes/incidentRoutes.js';
import supportRoutes from './routes/supportRoutes.js';
import administrationRoutes from './routes/administrationRoutes.js';
import periodRoutes from './routes/periodRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';

const app = express();

app.use(cors({
    origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173'
}));

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_request, response) =>
    response.json({
        service: 'ApoyoTec',
        status: 'ok'
    })
);

app.use('/api/users', userRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/administration', administrationRoutes);
app.use('/api/periods', periodRoutes);
app.use('/api/notifications', notificationRoutes);

app.use((_request, response) =>
    response.status(404).json({
        message: 'No se encontró la operación solicitada.'
    })
);

app.use((error, _request, response, _next) => {

    if (error.code === 'LIMIT_FILE_SIZE') {
        return response.status(413).json({
            message: 'El archivo supera el tamaño permitido de 8 MB.'
        });
    }

    if (error.status && error.status < 500) {
        return response.status(error.status).json({
            message: error.message,
            issues: error.issues || []
        });
    }

    if (error.status === 503) {
        return response.status(503).json({
            message: error.message
        });
    }

    console.error(
        'ApoyoTec operation failed:',
        error.code || error.name || 'unknown'
    );

    response.status(500).json({
        message: 'No se pudo completar la operación. Intenta nuevamente.'
    });
});

export default app;
