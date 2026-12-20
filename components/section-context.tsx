"use client"
import { createContext, useContext } from "react"
import { sectionDefaults } from "@/lib/section-catalog"
export const SectionContext = createContext(sectionDefaults)
export function useSections() {
    return useContext(SectionContext)
}
