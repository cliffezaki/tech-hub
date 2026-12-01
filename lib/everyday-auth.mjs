import { createHmac, timingSafeEqual } from "node:crypto"
export function headers(secret,body,now=Date.now()){
    const timestamp=String(now)
    const mac=createHmac("sha256",secret).update("everyday-v1\n"+timestamp+"\n"+body).digest("hex")
    return {"content-type":"application/json","x-edition-time":timestamp,"x-edition-mac":mac}
}
export function valid(secret,request,body){
    const time=request.headers.get("x-edition-time"),mac=request.headers.get("x-edition-mac")||""
    if(!secret || !/^\d{13}$/.test(time||"") || Math.abs(Date.now()-Number(time))>120000 || !/^[a-f0-9]{64}$/.test(mac))return false
    return timingSafeEqual(Buffer.from(mac),Buffer.from(headers(secret,body,Number(time))["x-edition-mac"]))
}
