# Frontend JavaScript conversion

The existing React + Vite frontend has been converted from TypeScript to JavaScript/JSX.

## What changed
- `.tsx` files became `.jsx` files.
- `.ts` files became `.js` files.
- TypeScript-only interfaces, annotations, and type imports were removed by the TypeScript transpiler.
- Vite now loads `src/main.jsx` and uses `vite.config.js`.
- The frontend build script is now `vite build`; TypeScript type-checking was removed.
- TypeScript config files and the old npm lockfile were removed. Generate a fresh lockfile with `npm install` before using `npm ci`.

## Run the frontend

From the `frontend` folder:

```bash
npm install
npm run dev
```

The Vite development server uses port 5173 and proxies `/api` to `http://localhost:5000`.

## Important
This is a source conversion, not a full application implementation. The existing authentication screens and routing were retained. Most CRM feature folders are still placeholders and will be implemented in the project roadmap. The backend has intentionally not been converted in this step; its existing TypeScript code is preserved.
