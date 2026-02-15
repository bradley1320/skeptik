const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config');
const errorHandler = require('./middleware/errorHandler');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const app = express();

// Security headers
app.use(helmet());

// CORS — explicit origin, credentials enabled for httpOnly cookies
app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body parsing with size limit (100KB)
// Note: Stripe webhook route will override this with express.raw()
app.use(express.json({ limit: '100kb' }));

// Health check — verifies DB connection
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', db: 'disconnected' });
  }
});

// Global error handler
app.use(errorHandler);

module.exports = { app, prisma };
