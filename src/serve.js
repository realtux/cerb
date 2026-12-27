import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import mime from 'mime-types';
import sharp from 'sharp';
import config from './config.js';
import { stat_path } from './files.js';

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

const parse_dimension = (value) => {
    const parsed = parseInt(value, 10);

    if (!parsed || parsed < 1) {
        return null;
    }

    return parsed;
};

const cache_control_for = (is_public) => {
    if (is_public) {
        return 'public, max-age=0, must-revalidate';
    }

    return 'private, max-age=0, must-revalidate';
};

const would_enlarge = (metadata, width, height) => {
    const src_width = metadata.width;
    const src_height = metadata.pageHeight || metadata.height;

    if (width && height) {
        const scale = Math.max(width / src_width, height / src_height);
        return scale > 1;
    }

    if (width) {
        return width > src_width;
    }

    return height > src_height;
};

const send_original = (res, file_path, file_stat, is_public) => {
    const extension = path.extname(file_path);
    const content_type = mime.contentType(extension) || 'application/octet-stream';

    res.set('Cache-Control', cache_control_for(is_public));
    res.set('Accept-Ranges', 'bytes');
    res.set('Content-Type', content_type);
    res.set('Last-Modified', file_stat.mtime.toUTCString());
    res.set('ETag', `"${file_stat.mtimeMs}-${file_stat.size}"`);

    return res.sendFile(file_path, { dotfiles: 'allow' });
};

const cache_key_for = (rel_path, file_stat, width, height, extension) => {
    const raw = `${rel_path}:${file_stat.mtimeMs}:${file_stat.size}:${width || ''}:${height || ''}`;
    const hash = crypto
        .createHash('sha256')
        .update(raw)
        .digest('hex');

    return `${hash}${extension}`;
};

const transform_image = async (file_path, cache_path, width, height) => {
    let image = sharp(file_path, { animated: true });

    if (width && height) {
        image = image.resize(width, height, {
            fit: 'cover',
            position: 'centre',
        });
    } else {
        image = image.resize(width, height);
    }

    const tmp_path = `${cache_path}.${crypto.randomBytes(8).toString('hex')}.tmp`;

    await image.toFile(tmp_path);
    await fs.rename(tmp_path, cache_path);
};

export const serve_file = async (req, res, rel_path, is_public) => {
    const listed = await stat_path(rel_path);

    if (!listed || !listed.file_stat.isFile()) {
        return res
            .status(404)
            .send({ error: 'not found' });
    }

    const { file_path, file_stat } = listed;
    const extension = path.extname(file_path).toLowerCase();
    const width = parse_dimension(req.query.width);
    const height = parse_dimension(req.query.height);
    const wants_transform = IMAGE_EXTENSIONS.includes(extension) && (width || height);

    if (!wants_transform) {
        return send_original(res, file_path, file_stat, is_public);
    }

    let metadata;

    try {
        metadata = await sharp(file_path, { animated: true }).metadata();
    } catch (error) {
        return send_original(res, file_path, file_stat, is_public);
    }

    if (would_enlarge(metadata, width, height)) {
        return send_original(res, file_path, file_stat, is_public);
    }

    const cache_name = cache_key_for(rel_path, file_stat, width, height, extension);
    const cache_path = path.join(config.cache_root, cache_name);

    try {
        await fs.access(cache_path);
    } catch (error) {
        await fs.mkdir(config.cache_root, { recursive: true });
        await transform_image(file_path, cache_path, width, height);
    }

    const cache_stat = await fs.stat(cache_path);

    res.set('Cache-Control', cache_control_for(is_public));
    res.set('Content-Type', `image/${metadata.format}`);
    res.set('Last-Modified', cache_stat.mtime.toUTCString());
    res.set('ETag', `"${cache_name}"`);

    return res.sendFile(cache_path, { dotfiles: 'allow' });
};
