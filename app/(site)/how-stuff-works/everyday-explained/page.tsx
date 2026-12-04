import Link from "next/link"
import {desk,editionPath} from "@/lib/everyday"
import {formatDate} from "@/lib/format"
export const dynamic="force-dynamic"
export const metadata={title:"Everyday Explained archive"}
export default async function Page(){const state=await desk();return <main className="site-container py-10"><h1 className="font-serif text-4xl font-bold">Everyday Explained</h1><ul className="mt-6 divide-y">{state.editions.map(e=><li className="py-4" key={e.slug}><Link className="font-serif text-2xl" href={editionPath(e.slug)}>{e.title}</Link><p>{formatDate(e.published)}</p></li>)}</ul></main>}
