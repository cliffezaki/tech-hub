import { authorized } from "@/lib/accounts"
import { notFound } from "next/navigation"
import { EditorialControls } from "@/components/admin/editorial-controls"
import { overview } from "@/lib/automation"
import { readSections } from "@/lib/sections"

export default async function EditorialPage() {
    if (!(await authorized("settings.manage"))) notFound()
    const [jobs, doc] = await Promise.all([overview(), readSections()])
    return <EditorialControls initial={jobs} document={doc} />
}
