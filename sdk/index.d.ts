/// <reference types="node" />

export type cerb_options = {
    base_url: string
    api_key?: string
    signing_secret?: string
    public_base_url?: string
}

export type cerb_list_entry = {
    name: string
    path: string
    size: number
    mtime: string
    mime: string
}

export type cerb_list_result = {
    prefix: string
    entries: cerb_list_entry[]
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
    public_base_url: string

    constructor(options: cerb_options)

    list(prefix?: string): Promise<cerb_list_result>

    upload(rel_path: string, buffer: Buffer | Uint8Array): Promise<cerb_upload_result>

    read(rel_path: string): Promise<Buffer>

    delete(rel_path: string): Promise<void>

    sign(paths: string, expires?: number): string
    sign(paths: string[], expires?: number): string[]

    remote_sign(paths: string, expires?: number): Promise<string>
    remote_sign(paths: string[], expires?: number): Promise<string[]>
}
