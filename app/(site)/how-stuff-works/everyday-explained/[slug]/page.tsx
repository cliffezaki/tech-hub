import { cache } from "react"
import { notFound } from "next/navigation"
import { ArticleDetailPage } from "@/components/article-detail-page"
import { desk, editionPath, readStory, readingTime } from "@/lib/everyday"
export const dynamic="force-dynamic"
const load=cache(async(slug:string)=>{
    const entry=(await desk()).editions.find(e=>e.slug===slug)
    if(!entry) notFound()
    return {entry,story:await readStory(entry)}
})
type Props={params:Promise<{slug:string}>}
export async function generateMetadata({params}:Props) {
    const {story,entry}=await load((await params).slug)
    return {title:story.title,description:story.description,alternates:{canonical:editionPath(story.slug)},openGraph:{type:"article",title:story.title,description:story.description,images:[story.imageUrl],publishedTime:entry.published,modifiedTime:entry.updated}}
}
export default async function Page({params}:Props) {
    const {story,entry}=await load((await params).slug)
    return <ArticleDetailPage section="how-stuff-works" slug={story.slug} sources={story.sources} updated={entry.updated} edition={{id:"everyday-"+story.slug,title:story.title,slug:story.slug,section:"how-stuff-works",category:"Everyday Explained",author:"Tech Hub",featured:false,excerpt:story.description,publishedAt:entry.published,readTime:readingTime(story),href:editionPath(story.slug),imageUrl:story.imageUrl,imageAlt:story.imageAlt,imageCredit:story.imageCredit,content:story.richContent || story.paragraphs.join("\n\n")}}/>
}
