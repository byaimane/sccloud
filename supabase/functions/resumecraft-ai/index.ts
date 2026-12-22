import {handle} from "./handler.mjs"
Deno.serve((request:Request)=>handle(request,(key:string)=>Deno.env.get(key)))
