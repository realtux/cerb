import fs from 'node:fs/promises';
import path from 'node:path';
import package_json from '../package.json' with { type: 'json' };
import app from './app.js';
import config from './config.js';

const cache_max_age_ms = 24 * 60 * 60 * 1000;

const cleanup_cache = async () => {
    const names = await fs.readdir(config.cache_root);
    const now = Date.now();

    for (const name of names) {
        const cache_path = path.join(config.cache_root, name);
        const cache_stat = await fs.stat(cache_path);

        if (now - cache_stat.mtimeMs > cache_max_age_ms) {
            await fs.rm(cache_path, { force: true });
        }
    }
};

await fs.mkdir(config.file_root, { recursive: true });
await fs.mkdir(config.cache_root, { recursive: true });
await cleanup_cache();

setInterval(() => {
    cleanup_cache().catch((error) => {
        console.error(error);
    });
}, 60 * 60 * 1000);

app.listen(config.port, () => {
    console.log(`cerb ${package_json.version} listening on ${config.port}`);
});
