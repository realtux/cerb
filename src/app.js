import express from 'express';
import fs from 'node:fs/promises';
import { mint_signed_url, require_api_key, verify_signature } from './auth.js';
import { delete_file, list_files, stat_path, write_upload } from './files.js';
import {
    is_reserved_path,
    join_wildcard,
    normalize_rel_path,
    path_inside_root,
    resolve_under_root,
} from './paths.js';
import { serve_file } from './serve.js';

const app = express();
const max_expires_hours = 24;

app.use('/api', require_api_key);
app.use('/api/sign', express.json());

app.get('/api/list', async (req, res) => {
    const prefix = normalize_rel_path(req.query.prefix || '');

    if (prefix === null || is_reserved_path(prefix)) {
        return res
            .status(400)
            .send({ error: 'invalid path' });
    }

    const entries = await list_files(prefix);

    return res
        .status(200)
        .send({
            prefix,
            entries,
        });
});

app.post('/api/sign', async (req, res) => {
    const body = req.body || {};
    const expires = body.expires;
    const single = body.path !== undefined && body.paths === undefined;
    const raw_paths = single ? [body.path] : body.paths;

    if (!Array.isArray(raw_paths) || !raw_paths.length) {
        return res
            .status(400)
            .send({ error: 'invalid path' });
    }

    if (expires !== undefined && expires !== null && expires !== '') {
        const hours = Number(expires);

        if (!hours || hours <= 0 || hours > max_expires_hours) {
            return res
                .status(400)
                .send({ error: 'invalid expiry' });
        }
    }

    const urls = [];

    for (const raw_path of raw_paths) {
        const rel_path = normalize_rel_path(raw_path);

        if (!rel_path || is_reserved_path(rel_path)) {
            return res
                .status(400)
                .send({ error: 'invalid path' });
        }

        urls.push(mint_signed_url(rel_path, expires));
    }

    if (single) {
        return res
            .status(200)
            .send({ url: urls[0] });
    }

    return res
        .status(200)
        .send({ urls });
});

app.put('/api/files/*filepath', async (req, res) => {
    const rel_path = normalize_rel_path(join_wildcard(req.params.filepath));

    if (!rel_path || is_reserved_path(rel_path)) {
        return res
            .status(400)
            .send({ error: 'invalid path' });
    }

    const file_path = resolve_under_root(rel_path);
    const inside = file_path ? await path_inside_root(file_path) : false;

    if (!inside) {
        return res
            .status(400)
            .send({ error: 'invalid path' });
    }

    try {
        const existing = await fs.lstat(file_path);

        if (existing.isDirectory()) {
            return res
                .status(409)
                .send({ error: 'path is a directory' });
        }
    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }

    await write_upload(req, rel_path);

    const listed = await stat_path(rel_path);

    return res
        .status(200)
        .send({
            path: rel_path,
            size: listed.file_stat.size,
            mtime: listed.file_stat.mtime.toISOString(),
        });
});

app.get('/api/files/*filepath', async (req, res) => {
    const rel_path = normalize_rel_path(join_wildcard(req.params.filepath));

    if (!rel_path || is_reserved_path(rel_path)) {
        return res
            .status(400)
            .send({ error: 'invalid path' });
    }

    return serve_file(req, res, rel_path, false);
});

app.delete('/api/files/*filepath', async (req, res) => {
    const rel_path = normalize_rel_path(join_wildcard(req.params.filepath));

    if (!rel_path || is_reserved_path(rel_path)) {
        return res
            .status(400)
            .send({ error: 'invalid path' });
    }

    const deleted = await delete_file(rel_path);

    if (!deleted) {
        return res
            .status(404)
            .send({ error: 'not found' });
    }

    return res
        .status(200)
        .send();
});

app.get('/public/*filepath', async (req, res) => {
    const rest = normalize_rel_path(join_wildcard(req.params.filepath));

    if (!rest) {
        return res
            .status(400)
            .send({ error: 'invalid path' });
    }

    const rel_path = `public/${rest}`;

    return serve_file(req, res, rel_path, true);
});

app.get('/*filepath', async (req, res) => {
    const rel_path = normalize_rel_path(join_wildcard(req.params.filepath));
    const is_public_path = rel_path === 'public' || rel_path.startsWith('public/');

    if (!rel_path || is_reserved_path(rel_path) || is_public_path) {
        return res
            .status(400)
            .send({ error: 'invalid path' });
    }

    // verify the decoded path, matching how signed urls are minted
    if (!verify_signature(`/${rel_path}`, req.query.signature, req.query.expires)) {
        return res
            .status(401)
            .send({ error: 'unauthorized' });
    }

    return serve_file(req, res, rel_path, false);
});

app.use((error, req, res, next) => {
    console.error(error);

    const status = error.status || 500;
    const message = status === 500 ? 'internal error' : error.message;

    return res
        .status(status)
        .send({ error: message });
});

export default app;
