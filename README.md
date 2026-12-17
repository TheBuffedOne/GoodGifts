# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Docker Befehle
docker build -f Dockerfile.api -t goodgifts-api .
docker build -f Dockerfile.frontend -t goodgifts-frontend .

docker run -d --name api -p 3001:3001 -e MONGODB_URL=mongodb://host.docker.internal:27017 -e CORS_ORIGIN=http://localhost:8080 goodgifts-api
docker run -d --name frontend -p 8080:80 goodgifts-frontend

## Docker Compose
Startet Frontend (http://localhost:8080), drei Web-API-Instanzen hinter nginx als Load Balancer (http://localhost:3001) und MongoDB:

docker compose up -d --build
docker compose logs -f api
docker compose down
