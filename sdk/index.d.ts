/// <reference types="node" />

export type cerb_options = {
    base_url: string
    api_key?: string
    signing_secret?: string
}

export type cerb_file = {
    name: string
    path: string
    size: number
    mtime: string
    mime: string
}

export type cerb_read_result = cerb_file & {
    buffer: Buffer
}

export type cerb_upload_result = {
    path: string
    size: number
    mtime: string
}

export default class cerb {
    base_url: string
    api_key: string | undefined
    signing_secret: string | undefined

    constructor(options: cerb_options)

    list(prefix?: string): Promise<cerb_file[]>

    upload(rel_path: string, buffer: Buffer | Uint8Array): Promise<cerb_upload_result>

    stream_upload(rel_path: string, stream: NodeJS.ReadableStream): Promise<cerb_upload_result>

    read(rel_path: string): Promise<cerb_read_result>

    delete(rel_path: string): Promise<void>

    sign(paths: string, expires?: number): string
    sign(paths: string[], expires?: number): string[]

    remote_sign(paths: string, expires?: number): Promise<string>
    remote_sign(paths: string[], expires?: number): Promise<string[]>
}
