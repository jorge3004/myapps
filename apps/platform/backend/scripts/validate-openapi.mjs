import { fileURLToPath } from 'node:url'
import SwaggerParser from '@apidevtools/swagger-parser'

const contract = fileURLToPath(new URL('../api/openapi.draft.json', import.meta.url))
await SwaggerParser.validate(contract)
console.log('Draft OpenAPI document is valid.')
