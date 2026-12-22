import camera from './camera.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
const response = await camera.fetch(new Request('https://localhost/camera/'), {})
const html = (await response.text()).replace("fetch('/camera/',", "fetch('/api/camera',")
await mkdir('dist/camera', { recursive: true })
await writeFile('dist/camera/index.html',html)
