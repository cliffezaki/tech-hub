import "server-only"
import { randomUUID } from "node:crypto"
import sample from "@/sample.json"
import { claim, getRecord, platformReady, replaceRecord, saveRecord } from "@/lib/platform-store"

export type Story = Omit<typeof sample,"imageSource"> & {imageSource?:string}
type Edition = {minutes?:string; description?:string;slug:string; title:string; revision:string; published:string; updated:string}
export type Desk = {recordVersion:number; paused:boolean; pinUntil:string; active:string; lastDay:string; editions:Edition[]}
export const editionPath = (slug:string) => "/how-stuff-works/everyday-explained/"+slug
export const readingTime = (s:Story) => Math.ceil(s.paragraphs.join(" ").split(/\s+/).length/200)+" min read"
export const today = () => new Date().toLocaleDateString("en-CA",{timeZone:"Africa/Nairobi"})
const seedDate="2026-12-01T04:00:00.000Z"
const seed:Desk={recordVersion:0,paused:false,pinUntil:"",active:sample.slug,lastDay:"2026-12-01",editions:[{slug:sample.slug,title:sample.title,revision:"seed",minutes:readingTime(sample),description:sample.description,published:seedDate,updated:seedDate}]}
export async function desk():Promise<Desk> {
    return platformReady() ? await getRecord<Desk>("everyday","desk") || seed : seed
}
export async function change(previous:Desk,next:Desk) {
    await claim("everyday","desk",seed)
    return replaceRecord("everyday","desk",previous,next)
}
export async function readStory(entry:Edition) {
    if(entry.revision==="seed") return sample
    const story=await getRecord<Story>("everyday",entry.revision)
    if(!story) throw Error("Missing article revision")
    return story
}
export function validate(s:Story) {
    const https=(url:string)=>typeof url==="string" && /^https:\/\//i.test(url)
    if(!s || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug) || !s.title?.trim() || !s.description?.trim() || !https(s.imageUrl) || !s.imageAlt?.trim() || !s.imageCredit?.trim() || !Array.isArray(s.paragraphs) || s.paragraphs.length<3 || s.paragraphs.some(p=>typeof p!=="string" || !p.trim()) || !Array.isArray(s.sources) || s.sources.length<2 || s.sources.some(r=>!r.name || !r.title || !https(r.url))) throw Error("Complete the article, image credit and sources.")
    const words=s.paragraphs.join(" ").trim().split(/\s+/).length
    if(words<500 || words>700) throw Error("Articles must contain 500–700 words.")
}
export async function publish(previous:Desk,s:Story,edit=false) {
    validate(s)
    const old=previous.editions.find(e=>e.slug===s.slug)
    if(Boolean(old)!==edit) throw Error("Choose a unique permanent slug for each new article.")
    const revision=randomUUID(),now=new Date().toISOString()
    await saveRecord("everyday",revision,s,true)
    const entry={minutes:readingTime(s),description:s.description,slug:s.slug,title:s.title,revision,published:old?.published || now,updated:now}
    const editions=edit ? previous.editions.map(e=>e.slug===s.slug?entry:e) : [entry,...previous.editions]
    return change(previous,{...previous,editions,...(edit?{}:{active:s.slug,lastDay:today(),pinUntil:""})})
}

export async function readerEditions():Promise<import("@/lib/types").ArticleSummary[]> {
    return (await desk()).editions.map(e=>({id:"everyday-"+e.slug,title:e.title,slug:e.slug,excerpt:e.description||"",section:"how-stuff-works",category:"Everyday Explained",author:"Tech Hub",featured:false,publishedAt:e.published,readTime:e.minutes||"",href:editionPath(e.slug)}))
}
