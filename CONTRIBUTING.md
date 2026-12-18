# Contributing

Thanks for helping with StreamSecurityGuard. This page covers the basics; architecture notes and project rules are in [AGENTS.md](AGENTS.md).

## Prerequisites

- **Node.js 24** (the version CI uses; see `.nvmrc`, so `nvm use` picks it up).
- **[Streamlink](https://streamlink.github.io)** on your PATH, or streams won't play. On macOS: `brew install streamlink`. On Windows the app downloads its own copy if none is installed.
- A Twitch application **Client ID** (client type "Public", no secret) if you want to test Twitch login. Copy `.env.example` to `.env` and fill in `TWITCH_CLIENT_ID`. Never add a client secret.

## Setup and running

```bash
npm ci          # install the exact versions from package-lock.json
npm run start   # start the app in development mode
```

Hot reload only covers the UI (renderer). After changing `src/main.ts` or anything in `src/main/`, quit the app and run `npm run start` again.

## Before opening a pull request

Run the same checks as CI:

```bash
npm run lint
npm run ts-lint
npm run test:coverage   # fails below 95% coverage
```

If you changed packaging, webpack config or preloads, also run `npm run package && npm run smoke-test`.

## Pull requests

- `main` only accepts changes through pull requests, and CI must pass before a PR can be merged.
- Keep each PR focused on one change, and describe what it does and how you checked it.
- Add or update tests for behaviour you change.
- If you add user-visible text, add it to both `src/shared/i18n/en.ts` and `ru.ts`.

## Releases

Releases are made by the maintainer from a version tag on `main`. The steps are in the [Releasing section of AGENTS.md](AGENTS.md#releasing).

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
