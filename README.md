# How to run
 - terminal
 - npm install
 - npm run seed (for both front-end and back-end)
 - npm run dev:all (to run both front-end and back-end)
 - npm test (unit tests, plus API integration tests against a throwaway `soiree-hub-test` database; these are skipped if MongoDB isn't running)

Optional: set `AUTH_SECRET` in `server/.env` (see `server/.env.example`). Without it the API uses a development secret and prints a warning.
 
# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
