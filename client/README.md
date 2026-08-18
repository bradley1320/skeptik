# Skeptik — client

React 19 + Vite 7 + Tailwind CSS v4. Deployed on Vercel.

This is one half of a monorepo. Setup, environment variables, tests and the honest account of
what the scanner can and cannot do all live in the [root README](../README.md).

```bash
npm run dev -w client     # http://localhost:5173, proxying /api to localhost:3001
npm test -w client        # vitest
npm run lint -w client
```

Copy `.env.example` to `.env` before running against anything other than the local API.
