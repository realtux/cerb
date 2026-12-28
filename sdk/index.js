const crypto = require('node:crypto');
const axios = require('axios');
const { buffer } = require('node:stream/consumers');

class cerb {

    constructor({ base_url, api_key, signing_secret }) {
        this.base_url = base_url.replace(/\/$/, '');
        this.api_key = api_key;
        this.signing_secret = signing_secret;
    }

    headers(extra = {}) {
        return {
            authorization: `Bearer ${this.api_key}`,
            ...extra,
        };
    }

    encode_path(rel_path) {
        return String(rel_path)
            .replace(/^\/+/, '')
            .split('/')
            .map((part) => encodeURIComponent(part))
            .join('/');
    }

    async request(method, url_path, options = {}) {
        const response = await axios({
            method,
            url: `${this.base_url}${url_path}`,
            headers: this.headers(options.headers),
            data: options.body,
            responseType: 'arraybuffer',
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: () => true,
        });

        const body = Buffer.from(response.data);

        if (response.status < 200 || response.status >= 300) {
            const error = new Error(`cerb ${method} ${url_path} failed with ${response.status}`);
            error.status = response.status;
            throw error;
        }

        return {
            status: response.status,
            body,
        };
    }

    async list(prefix = '/') {
        const query = new URLSearchParams({ prefix });
        const response = await this.request('GET', `/api/list?${query}`);
        const text = response.body.toString();
        return JSON.parse(text);
    }

    async stream_upload(rel_path, stream) {
        const buf = await buffer(stream);
        const encoded = this.encode_path(rel_path);
        const response = await this.request('PUT', `/api/files/${encoded}`, {
            headers: {
                'content-type': 'application/octet-stream',
            },
            body: buf,
        });

        const text = response.body.toString();
        return JSON.parse(text);
    }

    async upload(rel_path, buffer) {
        const encoded = this.encode_path(rel_path);
        const response = await this.request('PUT', `/api/files/${encoded}`, {
            headers: {
                'content-type': 'application/octet-stream',
            },
            body: buffer,
        });

        const text = response.body.toString();
        return JSON.parse(text);
    }

    async read(rel_path) {
        const encoded = this.encode_path(rel_path);
        const response = await this.request('GET', `/api/files/${encoded}`);
        const files = await this.list(rel_path);
        const file = files[0];

        return {
            ...file,
            buffer: response.body,
        };
    }

    async delete(rel_path) {
        const encoded = this.encode_path(rel_path);
        await this.request('DELETE', `/api/files/${encoded}`);
    }

    sign(paths, expires) {
        if (!this.signing_secret) {
            throw new Error('cerb signing_secret is required to sign urls');
        }

        if (expires !== undefined && expires !== null && expires !== '') {
            const hours = Number(expires);

            if (!hours || hours <= 0 || hours > 24) {
                throw new Error('cerb sign expiry must be 24 hours or less');
            }
        }

        const hours = Number(expires);
        const lifetime_hours = hours > 0 ? hours : 1;
        const expires_at = Math.floor(Date.now() / 1000) + Math.floor(lifetime_hours * 3600);

        const single = !Array.isArray(paths);
        const path_list = single ? [paths] : paths;
        const urls = [];

        for (const raw_path of path_list) {
            if (raw_path === undefined || raw_path === null) {
                throw new Error(`cerb cannot sign invalid path ${raw_path}`);
            }

            let rel_path = String(raw_path).trim();

            if (rel_path.startsWith('/')) {
                rel_path = rel_path.slice(1);
            }

            if (rel_path.endsWith('/')) {
                rel_path = rel_path.slice(0, -1);
            }

            if (!rel_path) {
                throw new Error(`cerb cannot sign invalid path ${raw_path}`);
            }

            const parts = rel_path.split('/');

            for (const part of parts) {
                if (!part || part === '.' || part === '..') {
                    throw new Error(`cerb cannot sign invalid path ${raw_path}`);
                }
            }

            rel_path = parts.join('/');

            if (rel_path === 'api' || rel_path.startsWith('api/')) {
                throw new Error(`cerb cannot sign invalid path ${raw_path}`);
            }

            const url_path = '/' + rel_path;
            const signature = crypto
                .createHmac('sha256', this.signing_secret)
                .update(`${expires_at}${url_path}`)
                .digest('hex');

            urls.push(
                `${this.base_url}/${this.encode_path(rel_path)}` +
                `?signature=${signature}` +
                `&expires=${expires_at}`,
            );
        }

        return single ? urls[0] : urls;
    }

    async remote_sign(paths, expires) {
        const single = !Array.isArray(paths);
        const path_list = single ? [paths] : paths;
        const response = await this.request('POST', '/api/sign', {
            headers: {
                'content-type': 'application/json',
            },
            body: JSON.stringify({
                paths: path_list,
                expires,
            }),
        });

        const text = response.body.toString();
        const payload = JSON.parse(text);
        return single ? payload.urls[0] : payload.urls;
    }

}

module.exports = cerb;
