import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cerb from '../sdk/index.js';

const base_url = process.env.CERB_BASE_URL || 'http://localhost:7171';
const api_key = process.env.CERB_API_KEY;
const test_dir = path.dirname(fileURLToPath(import.meta.url));
const local_file = path.join(test_dir, 'hello.txt');
const file_path = '/texts/hello world.txt';
const file_body = await fs.readFile(local_file);

const store = new cerb({
    base_url,
    api_key,
    signing_secret: process.env.CERB_SIGNING_SECRET,
});

const uploaded = await store.upload(file_path, file_body);
console.log('\nupload');
console.log(uploaded);

const listed = await store.list('/texts');
console.log('\nlist');
console.log(listed);

const signed = store.sign(file_path, 1);
console.log('\nsign');
console.log(signed);

const read_file = await store.read(file_path);
console.log('\nread');
console.log({
    name: read_file.name,
    path: read_file.path,
    size: read_file.size,
    mtime: read_file.mtime,
    mime: read_file.mime,
    buffer: read_file.buffer,
});

const read_response = await fetch(signed);
const read_body = await read_response.text();
console.log('\nsigned_read');
console.log(`status: ${read_response.status}`);
console.log(read_body);

const remote_signed = await store.remote_sign(file_path, 1);
console.log('\nremote_sign');
console.log(remote_signed);

const remote_read_response = await fetch(remote_signed);
const remote_read_body = await remote_read_response.text();
console.log('\nremote_read');
console.log(`status: ${remote_read_response.status}`);
console.log(remote_read_body);

await store.delete(file_path);
console.log('\ndelete');
console.log('ok');
