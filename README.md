# cfpurge

A small CLI tool to purge specific URLs or entire zones from Cloudflare's cache. Stop clicking around the dashboard.

```
cfpurge https://example.com/styles.css
```

## Install

```bash
npm install -g cfpurge
```

Or clone and build locally:

```bash
git clone https://github.com/barkie12/cfpurge.git
cd cfpurge
npm install
npm run build
npm link
```

## Setup

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

| Variable | Required | Description |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Yes | API token with **Cache Purge** permission |
| `CLOUDFLARE_ZONE_ID` | No | Default zone — skip if you use `--zone` or auto-detect |

Create your token at [dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens). Select the **Cache Purge** template, or create a custom token with `Zone > Cache Purge > Purge` permission.

The `.env` file is loaded from wherever you run the command. You can also set the variables directly in your environment.

## Usage

**Purge one or more specific URLs:**
```bash
cfpurge https://example.com/app.js
cfpurge https://example.com/styles.css https://example.com/logo.png
```

**Purge the entire zone cache** (asks for confirmation):
```bash
cfpurge --all
```

**List your zones and their IDs:**
```bash
cfpurge zones
```

**Target a specific zone** (overrides `CLOUDFLARE_ZONE_ID`):
```bash
cfpurge --zone abc123def456 https://example.com/file.js
```

## Zone auto-detection

If `CLOUDFLARE_ZONE_ID` is not set and `--zone` is not passed, cfpurge looks at the domain in the first URL you provide and finds the matching zone from your account automatically. This works as long as your API token has access to that zone.

## Limits

Cloudflare allows purging up to 30 URLs per API call. cfpurge handles this automatically — if you pass more than 30 URLs, it splits them into batches.
