# Rivo Tabs

Rivo Tabs is a standalone proxy + frontend app (Express + static UI) designed to:
- Serve a sleek glassmorphism UI.
- Proxy requests server-side with safe restrictions (no internal IPs).
- Provide a simple API for fetching remote resources.

## Features
- Express backend with `node-fetch`
- Basic SSRF protections (blocks private/local IPs)
- Rate limiting and simple in-memory caching
- Frontend with modern glass UI, rounded inputs/buttons

## Usage
1. Download and unzip.
2. `npm install`
3. `npm start` (app listens on `PORT` env or 3000)
4. Open the site and use the proxy form — or call `/api/proxy` directly.

## API
`GET /api/proxy?url={encoded_url}`  
`POST /api/proxy` with JSON:
```json
{
  "url": "https://example.com",
  "method": "GET",
  "headers": {},
  "body": null
}
```

### Important Safety
This proxy is meant for benign use (CORS testing, small fetches). The server implements checks to block requests to local/private networks. Do not use it to access systems you are unauthorized to contact.

