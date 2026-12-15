# JioSaavn BitChord Addon

A stateless Cloudflare Worker addon that lets BitChord search JioSaavn and resolve playable audio streams.

## Features

- Searches JioSaavn using its web API, with fallback to compatible JioSaavn API wrappers.
- Supports encrypted JioSaavn media URLs and wrapper-provided download URLs.
- Checks available bitrate variants and returns stream options.
- Encodes the required song metadata into the track ID, so the Worker does not need a database or persistent storage.
- Handles manifest, search, and stream requests.

## Deploy to Cloudflare Workers

1. Create or open a Worker in the Cloudflare dashboard.
2. Replace its code with [worker.js](./worker.js) and deploy.
3. Optionally configure the variables below in **Settings → Variables and Secrets**.

### Optional variables

| Variable | Description |
| --- | --- |
| `SAAVN_API_BASE` | Your own compatible JioSaavn API deployment. It is tried before the public fallback wrappers. |
| `FORWARD_IP` | Value sent as `X-Forwarded-For` to JioSaavn. Defaults to the value in the source. |

No account credentials or API tokens are required by this Worker source.

## Add to BitChord

Use your deployed Worker URL in the BitChord HQ addon settings:

```
https://YOUR-WORKER-DOMAIN/manifest.json
```

## Routes

- `GET /manifest.json` — addon manifest
- `GET /search?q=<artist-and-title>` — search songs
- `GET /stream/<track-id>` — resolve playable stream URLs

## Security and availability

- Do not add private API credentials or deployment tokens to this repository.
- This Worker relies on JioSaavn's web API and third-party fallback wrappers; those services can change or become unavailable.
- The Worker source is stateless and does not store a user's listening history or credentials.

## Notes

This repository is a source-code backup of the Worker. Updating this GitHub repository does not automatically change the live Cloudflare Worker unless you configure a separate deployment workflow.
