if (!process.env.CERB_API_KEY) {
    throw new Error('missing required env CERB_API_KEY');
}

if (!process.env.CERB_SIGNING_SECRET) {
    throw new Error('missing required env CERB_SIGNING_SECRET');
}

if (!process.env.CERB_BASE_URL) {
    throw new Error('missing required env CERB_BASE_URL');
}

const config = {
    port: 7171,
    file_root: '/data',
    cache_root: '/tmp/cerb-cache',
    api_key: process.env.CERB_API_KEY,
    signing_secret: process.env.CERB_SIGNING_SECRET,
    base_url: process.env.CERB_BASE_URL.replace(/\/$/, ''),
};

export default config;
