"use client"
import {useEffect,useState} from "react"
import type {Desk,Story} from "@/lib/everyday"
const api="/api/everyday-explained"
type View={state:Desk;draft:Story|null;status:{message:string;at:string}|null}
export default function Page(){
    const [view,setView]=useState<View>(),[copy,setCopy]=useState(""),[selected,setSelected]=useState(""),[until,setUntil]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false)
    async function load(){const r=await fetch(api,{cache:"no-store"});if(!r.ok)throw Error("Editorial desk unavailable or access denied.");setView(await r.json())}
    useEffect(()=>{load().catch(e=>setNotice(e.message))},[])
    async function act(action:string,extra:Record<string,unknown>={}){
        if(!view)return
        const consequential=["edit","publish","pin","remove"].includes(action)
        if(consequential && !window.confirm("Confirm "+action+" for this edition? This changes the published site."))return
        setBusy(true)
        try{const r=await fetch(api,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action,version:view.state.recordVersion,confirm:consequential,...extra})});const data=await r.json();if(!r.ok)throw Error(data.error);await load();setNotice(action==="generate"?"Generation requested. Refresh status to retrieve the draft.":"Saved.")}
        catch(e){setNotice(String(e))}finally{setBusy(false)}
    }
    async function select(slug:string){try{const r=await fetch(api+"?slug="+encodeURIComponent(slug));if(!r.ok)throw Error("Article unavailable");setCopy(JSON.stringify(await r.json(),null,2));setSelected(slug)}catch(e){setNotice(String(e))}}
    function submit(action:string){try{const story=JSON.parse(copy);if(action==="edit" && story.slug!==selected)throw Error("The permanent slug cannot change.");void act(action,{story})}catch(e){setNotice(String(e))}}
    return <section className="space-y-5"><h1 className="text-3xl font-bold">Everyday Explained</h1><p role="status">{notice}</p>{view && <fieldset disabled={busy} className="space-y-4 [&_button]:rounded [&_button]:border [&_button]:px-3 [&_button]:py-2"><p>Daily publication · 07:00 Nairobi · {view.state.paused?"Paused":"Automatic"} {view.state.pinUntil && "· Pinned through "+view.state.pinUntil}</p><p>{view.status?.message} {view.status?.at}</p><div className="flex flex-wrap gap-2"><button onClick={()=>act("pause")}>{view.state.paused?"Resume":"Pause"} automatic updates</button><button onClick={()=>act("generate")}>Generate draft</button><button onClick={()=>load().catch(e=>setNotice(String(e)))}>Refresh status</button></div>
    <ul>{view.state.editions.map(e=><li key={e.slug}><button onClick={()=>select(e.slug)}>{e.slug===view.state.active?"Active · ":"Archived · "}{e.title}</button></li>)}</ul>
    <button onClick={()=>{setSelected("");setCopy(JSON.stringify(view.draft||{slug:"",title:"",description:"",paragraphs:["","",""],sources:[],imageUrl:"",imageAlt:"",imageCredit:""},null,2))}}>Open working draft</button>
    {copy && <><label className="block">Article and sources (JSON)<textarea className="mt-2 block min-h-96 w-full border bg-background p-3 font-mono text-sm" value={copy} onChange={e=>setCopy(e.target.value)}/></label><div className="flex flex-wrap gap-2"><button onClick={()=>submit("draft")}>Save working draft</button><button onClick={()=>submit(selected?"edit":"publish")}>{selected?"Save published edits":"Publish and feature"}</button>{selected && <><input aria-label="Pin through date" type="date" value={until} onChange={e=>setUntil(e.target.value)}/><button onClick={()=>act("pin",{slug:selected,until})}>Pin through date</button><button onClick={()=>act("remove",{slug:selected})}>Remove edition</button></>}</div></>}
    </fieldset>}</section>
}
