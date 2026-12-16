import {mkdirSync,writeFileSync} from 'node:fs'
import {createApp} from '../apps/api/src/app.ts'
import SwaggerParser from '@apidevtools/swagger-parser'
const app=createApp(':memory:')
try{
 await app.ready()
 const spec=app.swagger()
 await SwaggerParser.validate(structuredClone(spec))
 mkdirSync('dist',{recursive:true})
 writeFileSync('dist/openapi.json',JSON.stringify(spec,null,2)+'\n')
 console.log('OpenAPI',Object.keys(spec.paths).length,'путей')
}finally{await app.close()}
