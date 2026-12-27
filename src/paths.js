import fs from 'node:fs/promises';
import path from 'node:path';
import config from './config.js';

// turn a request path into a safe relative path under the file root
export const normalize_rel_path = (input) => {
    if (input === undefined || input === null) {
        return '';
    }

    let rel_path = String(input).trim();

    if (rel_path.startsWith('/')) {
        rel_path = rel_path.slice(1);
    }

    if (rel_path.endsWith('/')) {
        rel_path = rel_path.slice(0, -1);
    }

    if (!rel_path) {
        return '';
    }

    const parts = rel_path.split('/');

    for (const part of parts) {
        if (!part || part === '.' || part === '..') {
            return null;
        }
    }

    return parts.join('/');
};

export const is_reserved_path = (rel_path) => {
    return rel_path === 'api' || rel_path.startsWith('api/');
};

export const resolve_under_root = (rel_path) => {
    const file_path = path.resolve(config.file_root, rel_path || '.');
    const root_prefix = config.file_root.endsWith(path.sep)
        ? config.file_root
        : config.file_root + path.sep;

    if (file_path !== config.file_root && !file_path.startsWith(root_prefix)) {
        return null;
    }

    return file_path;
};

// walk up until an existing parent can be realpath'd, then keep it inside the mount
export const path_inside_root = async (file_path) => {
    const real_root = await fs.realpath(config.file_root);
    const root_prefix = real_root.endsWith(path.sep)
        ? real_root
        : real_root + path.sep;
    let current = file_path;

    while (true) {
        try {
            const real_path = await fs.realpath(current);

            if (real_path !== real_root && !real_path.startsWith(root_prefix)) {
                return false;
            }

            return true;
        } catch (error) {
            if (error.code !== 'ENOENT') {
                throw error;
            }

            const parent = path.dirname(current);

            if (parent === current) {
                return false;
            }

            current = parent;
        }
    }
};

export const to_url_path = (rel_path) => {
    if (!rel_path) {
        return '/';
    }

    const encoded = rel_path
        .split('/')
        .map((part) => encodeURIComponent(part))
        .join('/');

    return `/${encoded}`;
};

export const join_wildcard = (segments) => {
    if (!segments) {
        return '';
    }

    if (Array.isArray(segments)) {
        return segments.join('/');
    }

    return String(segments);
};
