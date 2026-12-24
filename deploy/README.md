# Container deployment

This Compose stack builds the React app and Express API, uses MongoDB on a private container network, and stores database files in the named `mongo_data` volume. Only the web container publishes a host port.

1. Copy `deploy/.env.example` to the repository root as `.env` and replace both placeholder passwords with long, random, URL-safe values. Keep `.env` private and untracked.
2. Set `CLIENT_ORIGIN` to the browser-visible origin. If a password includes URI-reserved characters, percent-encode it before placing it in the MongoDB URI components.
3. Start the stack with `docker compose -f deploy/compose.yaml up -d --build`.
4. Check readiness with `http://localhost:8080/api/health`. The API and database are not published directly to the host.

For public deployments, place this stack behind a host-managed HTTPS ingress and restrict access to the Compose host. Configure encrypted, automated backups for `mongo_data` or use a managed MongoDB service with backups. Test database restoration before launch. The named volume provides persistence, not backup. Set up host-level logs, monitoring, and alerts with the selected provider.

## Render

The repository root `render.yaml` defines a single Node web service that builds and serves both the React app and API. In Render, create a Blueprint from the Git repository containing this file. During setup, provide `MONGODB_URI` as a secret environment variable; use a MongoDB Atlas URI or a separately configured private MongoDB service. Never place the URI in this repository. For Atlas, create a database user and allow the Render service's outbound IP addresses in Atlas Network Access.

The Blueprint currently uses Render's Free web plan to avoid creating a paid service without approval. Free web services sleep after 15 idle minutes and can take about a minute to wake, so use a paid always-on plan before relying on this app in production. MongoDB Atlas charges depend on the selected cluster plan. Add a custom domain in Render if desired; TLS is provisioned by Render for its hosted domains and verified custom domains.
