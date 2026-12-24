# AccessAble – Accessibility Intelligence Platform

AccessAble is a full-stack project foundation for helping people with mobility limitations discover accessible places, facilities, and pedestrian routes.

## Project structure

- `client/` — React and Vite frontend
- `server/` — Express API foundation
- `ai-service/` — reserved for a future Python and FastAPI service

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Getting started

1. Install frontend dependencies: `npm --prefix client install`
2. Install backend dependencies: `npm --prefix server install`
3. Copy `client/.env.example` to `client/.env` and `server/.env.example` to `server/.env` if you need local overrides.
4. Start the frontend with `npm run dev:client`.
5. Start the API with `npm run dev:server`.

The Vite development server runs at `http://localhost:5173`; the API defaults to `http://localhost:5000` and exposes `GET /api/health`.

## Environment variables

Examples contain only non-secret placeholders. Keep real credentials in ignored `.env` files and never commit them.

## Authentication and profiles

The API supports `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/users/me`, and `PATCH /api/users/me`. Protected profile requests use `Authorization: Bearer <token>`. Passwords are hashed with bcryptjs; JWTs expire after the configured `JWT_EXPIRES_IN` interval (one hour by default).

Set `MONGODB_URI` and a private random `JWT_SECRET` (at least 32 characters) in `server/.env` before starting the API. The frontend keeps the session token in tab-scoped session storage and sends it only over the API connection. Use HTTPS in deployed environments.

User profiles currently contain a name, email address, and optional mobility preferences. Facility changes are broadcast with Socket.IO so connected directory and map views refresh automatically.

## Facility directory and management

Facilities are public to browse and include category, address, GeoJSON map coordinates, accessibility features, owner, and timestamps. Search the directory with `GET /api/facilities?q=library&category=education&feature=step-free-access`; category and feature filters are optional. `GET /api/facilities/:id` returns a facility detail view. Results are paginated with `page` and `limit` (maximum 50).

Signed-in owners can use `GET /api/facilities/mine`, `POST /api/facilities`, `PATCH /api/facilities/:id`, and `DELETE /api/facilities/:id`. Send the JWT as `Authorization: Bearer <token>`. Updates and removal are scoped to the authenticated owner. The frontend includes public search, detail links, registration, and owner editing/removal screens.

Categories: `accommodation`, `food-and-drink`, `healthcare`, `shopping`, `transport`, `public-space`, `entertainment`, `education`, and `other`. Accessibility feature identifiers are defined in `server/src/models/Facility.js`.

The facility directory has synchronized map and list views using Leaflet and OpenStreetMap tiles. Both views use the same filtered and paginated facility results. The optional “Near me” control asks for browser location permission and uses the result only to center the map; it does not send location to the API.

Facility reviews are listed at `GET /api/facilities/:id/reviews`. Signed-in users can create or update one review per facility with `POST /api/facilities/:id/reviews` (`rating` from 1–5 and a 10–1,000 character comment), view their own review with `GET /api/facilities/:id/reviews/mine`, and remove it with `DELETE /api/facilities/:id/reviews/mine`. Public review lists include the average rating and pagination.

## Admin moderation

Public signup always creates a regular user. After creating and verifying an account, an operator can grant admin access with `npm --prefix server run promote-admin -- admin@example.com` while MongoDB is running. The account must already exist; the command changes its database role without accepting a password or changing authentication. Sign out and back in to refresh the profile.

Admins can access the React Admin tools panel and the role-protected `GET /api/admin/summary`, `GET /api/admin/facilities`, `GET /api/admin/reviews`, `DELETE /api/admin/facilities/:id`, and `DELETE /api/admin/reviews/:id` endpoints. Removing a facility also removes its reviews. Admin access is checked from the user record on every request; a JWT alone does not grant admin rights.

Run the frontend browser checks with `npm --prefix client run test:e2e`. Browser interactions use Chromium and stub public facility routes; when MongoDB and the API are running, a live integration flow checks GeoJSON map coordinates, reviews, nearby discovery, and saved places. GitHub Actions runs the build and browser/API checks on pushes and pull requests.

## Production readiness

The API sends security headers, applies general API and stricter authentication rate limits, and exposes `/api/health/live` plus a database-aware `/api/health` readiness endpoint. Set `CLIENT_ORIGIN` to the deployed frontend origin, use a private random `JWT_SECRET`, and use a managed MongoDB URI with network access restricted to the API. Set `TRUST_PROXY=1` only when exactly one trusted reverse proxy sits in front of Express; leave it at `0` otherwise.

Terminate HTTPS at the chosen host or trusted proxy. Configure automated MongoDB backups and test a restore before launch. Hosting, monitoring/alerting, and backup scheduling are provider-specific and still need to be configured for the selected deployment environment.

Provider-neutral Dockerfiles and a Compose stack are available in `deploy/`. See `deploy/README.md` for setup; Docker is required to run that stack.

## Render deployment

The root `render.yaml` is a Render Blueprint for a single Node web service that serves the built frontend and API from one origin. Push this repository to a Git provider, create a Blueprint in Render from that repository, and provide `MONGODB_URI` through Render's environment settings. The Blueprint generates `JWT_SECRET`; do not commit database credentials or other secrets. See `deploy/README.md` for Atlas network access and plan notes. The Blueprint uses Render's Free plan for initial preview; choose an always-on paid plan before production use.
