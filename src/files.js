import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import mime from 'mime-types';
import config from './config.js';
import { path_inside_root, resolve_under_root } from './paths.js';

const upload_suffix = '.cerb-upload';

export const stat_path = async (rel_path) => {
    const file_path = resolve_under_root(rel_path);

    if (!file_path) {
        return null;
    }

    try {
        const link_stat = await fs.lstat(file_path);
        const inside = await path_inside_root(file_path);

        if (!inside) {
            return null;
        }

        const file_stat = link_stat.isSymbolicLink()
            ? await fs.stat(file_path)
            : link_stat;

        return {
            file_path,
            file_stat,
        };
    } catch (error) {
        if (error.code === 'ENOENT') {
            return null;
        }

        throw error;
    }
};

export const list_files = async (rel_path) => {
    const entries = [];
    await collect_files(rel_path, entries);
    entries.sort((a, b) => a.path.localeCompare(b.path));
    return entries;
};

const collect_files = async (rel_path, entries) => {
    const listed = await stat_path(rel_path);

    if (!listed) {
        return;
    }

    if (listed.file_stat.isFile()) {
        if (rel_path.endsWith(upload_suffix)) {
            return;
        }

        entries.push({
            name: path.basename(rel_path),
            path: rel_path,
            size: listed.file_stat.size,
            mtime: listed.file_stat.mtime.toISOString(),
            mime: mime.lookup(rel_path) || 'application/octet-stream',
        });
        return;
    }

    if (!listed.file_stat.isDirectory()) {
        return;
    }

    const names = await fs.readdir(listed.file_path);

    for (const name of names) {
        const entry_rel = rel_path ? `${rel_path}/${name}` : name;
        await collect_files(entry_rel, entries);
    }
};

export const write_upload = async (req, rel_path) => {
    const file_path = resolve_under_root(rel_path);
    const dir_path = path.dirname(file_path);
    const tmp_name = `${path.basename(file_path)}.${crypto.randomBytes(8).toString('hex')}${upload_suffix}`;
    const tmp_path = path.join(dir_path, tmp_name);
    const inside = await path_inside_root(file_path);

    if (!inside) {
        const error = new Error('path escapes file root');
        error.status = 400;
        throw error;
    }

    await fs.mkdir(dir_path, { recursive: true });

    const inside_after_mkdir = await path_inside_root(file_path);

    if (!inside_after_mkdir) {
        const error = new Error('path escapes file root');
        error.status = 400;
        throw error;
    }

    const write_stream = fss.createWriteStream(tmp_path);

    try {
        await pipeline(req, write_stream);
        await fs.rename(tmp_path, file_path);
    } catch (error) {
        await fs.rm(tmp_path, { force: true });
        throw error;
    }
};

export const delete_file = async (rel_path) => {
    const file_path = resolve_under_root(rel_path);

    if (!file_path) {
        return false;
    }

    try {
        const link_stat = await fs.lstat(file_path);
        const inside = await path_inside_root(path.dirname(file_path));

        if (!inside) {
            return false;
        }

        if (link_stat.isDirectory()) {
            return false;
        }

        await fs.unlink(file_path);
        await remove_empty_parents(path.dirname(file_path));

        return true;
    } catch (error) {
        if (error.code === 'ENOENT') {
            return false;
        }

        throw error;
    }
};

const remove_empty_parents = async (dir_path) => {
    let current = dir_path;

    const root_prefix = config.file_root.endsWith(path.sep)
        ? config.file_root
        : config.file_root + path.sep;

    while (current !== config.file_root && current.startsWith(root_prefix)) {
        const names = await fs.readdir(current);
        const visible = names.filter((name) => !name.endsWith(upload_suffix));

        if (visible.length) {
            return;
        }

        await fs.rmdir(current);
        current = path.dirname(current);
    }
};
