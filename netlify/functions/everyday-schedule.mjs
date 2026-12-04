import { headers } from "../../lib/everyday-auth.mjs"
export default async (_request,context)=>{
    const body=JSON.stringify({mode:"daily"})
    const response=await fetch(new URL("/.netlify/functions/everyday-background",context.site.url),{method:"POST",redirect:"error",headers:headers(Netlify.env.get("ADMIN_SESSION_SECRET"),body),body})
    if(!response.ok)throw Error("Everyday Explained job was not accepted")
}
export const config={schedule:"0 4 * * *"}
