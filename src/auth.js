import crypto from 'node:crypto';
import config from './config.js';
import { to_url_path } from './paths.js';

const hash_value = (value) => {
    return crypto
        .createHash('sha256')
        .update(value)
        .digest();
};

export const require_api_key = (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const token_hash = hash_value(token);
    const key_hash = hash_value(config.api_key);
    const matched = crypto.timingSafeEqual(token_hash, key_hash);

    if (!matched) {
        return res
            .status(401)
            .send({ error: 'unauthorized' });
    }

    next();
};

export const sign_path = (url_path, expires) => {
    return crypto
        .createHmac('sha256', config.signing_secret)
        .update(`${expires}${url_path}`)
        .digest('hex');
};

export const verify_signature = (url_path, signature, expires) => {
    expires = Number(expires) || 0;

    if (!signature || !expires || expires < Math.floor(Date.now() / 1000)) {
        return false;
    }

    const computed = sign_path(url_path, expires);
    const computed_buffer = Buffer.from(computed);
    const signature_buffer = Buffer.from(String(signature));

    if (computed_buffer.length !== signature_buffer.length) {
        return false;
    }

    return crypto.timingSafeEqual(computed_buffer, signature_buffer);
};

export const mint_signed_url = (rel_path, expires_hours) => {
    const hours = Number(expires_hours);
    const lifetime_hours = hours > 0 ? hours : 1;
    const expires = Math.floor(Date.now() / 1000) + Math.floor(lifetime_hours * 3600);
    const url_path = '/' + rel_path;
    const signature = sign_path(url_path, expires);

    return (
        `${config.public_base_url}${to_url_path(rel_path)}` +
        `?signature=${signature}` +
        `&expires=${expires}`
    );
};
